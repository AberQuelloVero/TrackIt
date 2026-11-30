import {
  addDays,
  addMonthsClamped,
  diffDays,
  maxDate,
  minDate,
  parseISODate,
  type DateRange,
  type ISODate,
} from './date';
import type { Frequency, RecurringRule } from './model';

export interface RecurrenceSpec {
  frequency: Frequency;
  interval: number;
  startDate: ISODate;
  endDate?: ISODate | undefined;
}

/** Safety net against runaway rules (e.g. a daily rule starting decades ago). */
export const MAX_OCCURRENCES = 5000;

/**
 * Occurrence `n` (0-based) of a rule. Monthly and yearly rules stay anchored to the start
 * day and clamp on short months: a rule starting on 31 Jan yields 28/29 Feb, then 31 Mar.
 */
export function nthOccurrence(spec: RecurrenceSpec, n: number): ISODate {
  const { year, month, day } = parseISODate(spec.startDate);
  const steps = n * spec.interval;
  switch (spec.frequency) {
    case 'daily':
      return addDays(spec.startDate, steps);
    case 'weekly':
      return addDays(spec.startDate, steps * 7);
    case 'monthly':
      return addMonthsClamped(year, month, day, steps);
    case 'yearly':
      return addMonthsClamped(year, month, day, steps * 12);
  }
}

/** Smallest `n` whose occurrence is on or after `from`, without walking from the start. */
function firstIndexOnOrAfter(spec: RecurrenceSpec, from: ISODate): number {
  if (from <= spec.startDate) return 0;
  const start = parseISODate(spec.startDate);
  const target = parseISODate(from);
  let n: number;
  switch (spec.frequency) {
    case 'daily':
      n = Math.ceil(diffDays(spec.startDate, from) / spec.interval);
      break;
    case 'weekly':
      n = Math.ceil(diffDays(spec.startDate, from) / (spec.interval * 7));
      break;
    case 'monthly':
      n = Math.floor(((target.year - start.year) * 12 + (target.month - start.month)) / spec.interval) - 1;
      break;
    case 'yearly':
      n = Math.floor((target.year - start.year) / spec.interval) - 1;
      break;
  }
  n = Math.max(0, n);
  while (nthOccurrence(spec, n) < from) n++;
  return n;
}

/** All occurrence dates inside `range` (inclusive), honouring the rule's own end date. */
export function occurrences(spec: RecurrenceSpec, range: DateRange, limit = MAX_OCCURRENCES): ISODate[] {
  const upper = spec.endDate ? minDate(range.to, spec.endDate) : range.to;
  const lower = maxDate(range.from, spec.startDate);
  if (lower > upper) return [];

  const result: ISODate[] = [];
  for (let n = firstIndexOnOrAfter(spec, lower); result.length < limit; n++) {
    const date = nthOccurrence(spec, n);
    if (date > upper) break;
    result.push(date);
  }
  return result;
}

/** The first occurrence on or after `from`, or `undefined` once the rule has ended. */
export function nextOccurrence(spec: RecurrenceSpec, from: ISODate): ISODate | undefined {
  const date = nthOccurrence(spec, firstIndexOnOrAfter(spec, from));
  return spec.endDate && date > spec.endDate ? undefined : date;
}

/** Deterministic id: re-running the generator can never create a second movement for the same date. */
export function occurrenceId(ruleId: string, date: ISODate): string {
  return `rec:${ruleId}:${date}`;
}

export function isRuleLive(rule: Pick<RecurringRule, 'active' | 'deletedAt'>): boolean {
  return rule.active && !rule.deletedAt;
}

/**
 * Occurrences up to `today` that have no movement yet (not even a deleted one) and were not
 * skipped. For `auto` rules these get created automatically, for `confirm` rules they form
 * the queue the user has to confirm.
 */
export function dueOccurrences(
  rule: RecurringRule,
  today: ISODate,
  existingMovementIds: ReadonlySet<string>,
): ISODate[] {
  if (!isRuleLive(rule)) return [];
  const skipped = new Set(rule.skippedDates);
  return occurrences(rule, { from: rule.startDate, to: today }).filter(
    (date) => !skipped.has(date) && !existingMovementIds.has(occurrenceId(rule.id, date)),
  );
}
