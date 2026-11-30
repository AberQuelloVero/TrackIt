import {
  addDays,
  daysInMonth,
  diffDays,
  endOfMonth,
  monthKey,
  parseISODate,
  shiftMonth,
  startOfMonth,
  type ISODate,
} from './date';
import type { Movement, MovementType, RecurringRule } from './model';
import { isActive } from './query';
import { dueOccurrences, isRuleLive, occurrences } from './recurrence';

/**
 * Forecast = what is already scheduled (recurring rules) + what the history says you usually
 * spend on top of it (trailing average of non-recurring movements, with a +/- one standard
 * deviation band). The numbers are deliberately explainable, not a black box.
 *
 * Callers pass movements and rules of a single currency.
 */

export interface Band {
  expected: number;
  low: number;
  high: number;
}

export interface ForecastMonth {
  /** `YYYY-MM` */
  month: string;
  isCurrent: boolean;
  recurringExpense: number;
  recurringIncome: number;
  variableExpense: Band;
  variableIncome: Band;
  expense: Band;
  income: Band;
  net: Band;
  /** Already registered up to today (current month only, otherwise 0). */
  actualExpense: number;
  actualIncome: number;
}

export type ForecastMethod = 'history' | 'current-month-pace' | 'none';

export interface Baseline {
  mean: number;
  stdDev: number;
}

export interface Forecast {
  months: ForecastMonth[];
  assumptions: {
    method: ForecastMethod;
    /** Completed months averaged to estimate the variable part. */
    monthsUsed: number;
    expense: Baseline;
    income: Baseline;
  };
}

export interface ForecastOptions {
  today: ISODate;
  /** Future months after the current one. */
  horizonMonths?: number;
  /** Completed months looked back to estimate the variable part. */
  lookbackMonths?: number;
}

const mean = (values: number[]): number => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - avg) ** 2)));
}

const sum = (items: Movement[]): number => items.reduce((acc, m) => acc + m.amountMinor, 0);
const isVariable = (m: Movement): boolean => m.source !== 'recurring';

interface Baselines {
  method: ForecastMethod;
  monthsUsed: number;
  expense: Baseline;
  income: Baseline;
}

function estimateBaselines(movements: Movement[], today: ISODate, lookback: number): Baselines {
  const zero: Baseline = { mean: 0, stdDev: 0 };
  if (movements.length === 0) return { method: 'none', monthsUsed: 0, expense: zero, income: zero };

  const firstDate = movements.reduce((min, m) => (m.occurredOn < min ? m.occurredOn : min), movements[0]!.occurredOn);
  const months: string[] = [];
  for (let i = 1; i <= lookback; i++) {
    const key = monthKey(shiftMonth(today, -i));
    if (key < monthKey(firstDate)) break;
    months.push(key);
  }

  if (months.length > 0) {
    const perType = (type: MovementType): Baseline => {
      const totals = new Map(months.map((key) => [key, 0]));
      for (const m of movements) {
        const key = monthKey(m.occurredOn);
        if (m.type === type && isVariable(m) && totals.has(key)) totals.set(key, (totals.get(key) ?? 0) + m.amountMinor);
      }
      const values = [...totals.values()];
      return { mean: mean(values), stdDev: stdDev(values) };
    };
    return { method: 'history', monthsUsed: months.length, expense: perType('expense'), income: perType('income') };
  }

  // No completed month with data yet: extrapolate the pace of the current one.
  const monthStart = startOfMonth(today);
  const from = firstDate > monthStart ? firstDate : monthStart;
  const elapsed = Math.max(1, diffDays(from, today) + 1);
  const { year, month } = parseISODate(today);
  const length = daysInMonth(year, month);
  const pace = (type: MovementType): Baseline => {
    const spent = sum(
      movements.filter((m) => m.type === type && isVariable(m) && monthKey(m.occurredOn) === monthKey(today) && m.occurredOn <= today),
    );
    return { mean: (spent / elapsed) * length, stdDev: 0 };
  };
  return { method: 'current-month-pace', monthsUsed: 0, expense: pace('expense'), income: pace('income') };
}

/** `fixed` is already-known money; `fraction` is how much of the baseline month is still ahead. */
function variableBand(fixed: number, baseline: Baseline, fraction: number): Band {
  const expected = Math.round(fixed + baseline.mean * fraction);
  const low = Math.round(fixed + Math.max(0, baseline.mean - baseline.stdDev) * fraction);
  const high = Math.round(fixed + (baseline.mean + baseline.stdDev) * fraction);
  return { expected, low: Math.min(low, expected), high: Math.max(high, expected) };
}

const shift = (band: Band, amount: number): Band => ({
  expected: band.expected + amount,
  low: band.low + amount,
  high: band.high + amount,
});

function scheduled(rules: RecurringRule[], from: ISODate, to: ISODate): Record<MovementType, number> {
  const result: Record<MovementType, number> = { expense: 0, income: 0 };
  for (const rule of rules) {
    const skipped = new Set(rule.skippedDates);
    const count = occurrences(rule, { from, to }).filter((date) => !skipped.has(date)).length;
    result[rule.type] += count * rule.amountMinor;
  }
  return result;
}

export function forecast(allMovements: readonly Movement[], rules: readonly RecurringRule[], options: ForecastOptions): Forecast {
  const { today } = options;
  const horizon = options.horizonMonths ?? 6;
  const lookback = options.lookbackMonths ?? 6;

  const movements = allMovements.filter(isActive);
  const liveRules = rules.filter(isRuleLive);
  const baselines = estimateBaselines(movements, today, lookback);
  const knownIds = new Set(allMovements.map((m) => m.id)); // tombstones included: deleted occurrences stay deleted

  const months: ForecastMonth[] = [];
  for (let i = 0; i <= horizon; i++) {
    const anchor = shiftMonth(today, i);
    const isCurrent = i === 0;
    const key = monthKey(anchor);

    let recurring: Record<MovementType, number>;
    let actual: Record<MovementType, number> = { expense: 0, income: 0 };
    let actualVariable: Record<MovementType, number> = { expense: 0, income: 0 };
    let fraction = 1;

    if (isCurrent) {
      const soFar = movements.filter((m) => monthKey(m.occurredOn) === key && m.occurredOn <= today);
      const total = (type: MovementType, variable?: boolean) =>
        sum(soFar.filter((m) => m.type === type && (variable === undefined || isVariable(m) === variable)));
      actual = { expense: total('expense'), income: total('income') };
      actualVariable = { expense: total('expense', true), income: total('income', true) };

      const unconfirmed: Record<MovementType, number> = { expense: 0, income: 0 };
      for (const rule of liveRules) {
        const due = dueOccurrences(rule, today, knownIds).filter((date) => monthKey(date) === key);
        unconfirmed[rule.type] += due.length * rule.amountMinor;
      }
      const ahead = scheduled(liveRules, addDays(today, 1), endOfMonth(today));
      recurring = {
        expense: total('expense', false) + unconfirmed.expense + ahead.expense,
        income: total('income', false) + unconfirmed.income + ahead.income,
      };
      const { year, month } = parseISODate(today);
      fraction = diffDays(today, endOfMonth(today)) / daysInMonth(year, month);
    } else {
      recurring = scheduled(liveRules, startOfMonth(anchor), endOfMonth(anchor));
    }

    const variableExpense = variableBand(actualVariable.expense, baselines.expense, fraction);
    const variableIncome = variableBand(actualVariable.income, baselines.income, fraction);
    const expense = shift(variableExpense, recurring.expense);
    const income = shift(variableIncome, recurring.income);

    months.push({
      month: key,
      isCurrent,
      recurringExpense: recurring.expense,
      recurringIncome: recurring.income,
      variableExpense,
      variableIncome,
      expense,
      income,
      net: {
        expected: income.expected - expense.expected,
        low: income.low - expense.high,
        high: income.high - expense.low,
      },
      actualExpense: actual.expense,
      actualIncome: actual.income,
    });
  }

  return {
    months,
    assumptions: {
      method: baselines.method,
      monthsUsed: baselines.monthsUsed,
      expense: baselines.expense,
      income: baselines.income,
    },
  };
}
