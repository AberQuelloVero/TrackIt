import { describe, expect, it } from 'vitest';
import { forecast } from './forecast';
import { movement, rule } from './test-utils';

const today = '2026-03-15';

describe('forecast', () => {
  const rent = rule({ id: 'rent', title: 'Rent', amountMinor: 70000, startDate: '2026-01-01', mode: 'auto' });
  const history = [
    movement({ occurredOn: '2025-12-10', amountMinor: 30000 }),
    movement({ occurredOn: '2026-01-10', amountMinor: 40000 }),
    movement({ occurredOn: '2026-02-10', amountMinor: 50000 }),
    movement({ id: 'rec:rent:2026-01-01', occurredOn: '2026-01-01', amountMinor: 70000, source: 'recurring', recurringId: 'rent' }),
    movement({ id: 'rec:rent:2026-02-01', occurredOn: '2026-02-01', amountMinor: 70000, source: 'recurring', recurringId: 'rent' }),
    movement({ id: 'rec:rent:2026-03-01', occurredOn: '2026-03-01', amountMinor: 70000, source: 'recurring', recurringId: 'rent' }),
  ];

  it('adds scheduled recurring spend to the historical baseline of non-recurring spend', () => {
    const result = forecast(history, [rent], { today, horizonMonths: 2 });
    expect(result.assumptions).toMatchObject({ method: 'history', monthsUsed: 3 });
    expect(result.assumptions.expense.mean).toBe(40000); // recurring rent is not part of the baseline

    const april = result.months[1]!;
    expect(april).toMatchObject({ month: '2026-04', isCurrent: false, recurringExpense: 70000 });
    expect(april.expense.expected).toBe(110000);
    expect(april.expense.low).toBeLessThan(april.expense.expected);
    expect(april.expense.high).toBeGreaterThan(april.expense.expected);
    expect(april.net.expected).toBe(-110000);
  });

  it('projects the current month from what is registered plus the rest of the month', () => {
    const result = forecast(history, [rent], { today });
    const march = result.months[0]!;
    expect(march).toMatchObject({ month: '2026-03', isCurrent: true, actualExpense: 70000, recurringExpense: 70000 });
    // 16 of 31 days are still ahead
    expect(march.expense.expected).toBe(70000 + Math.round((40000 * 16) / 31));
    expect(result.months).toHaveLength(7);
  });

  it('counts unconfirmed occurrences of confirm rules, but not skipped or deleted ones', () => {
    const pending = rule({ id: 'gym', amountMinor: 1000, startDate: '2026-03-05', mode: 'confirm' });
    const open = forecast([], [pending], { today, horizonMonths: 0 });
    expect(open.months[0]!.recurringExpense).toBe(1000);

    const skipped = { ...pending, skippedDates: ['2026-03-05'] };
    expect(forecast([], [skipped], { today, horizonMonths: 0 }).months[0]!.recurringExpense).toBe(0);

    const deleted = movement({ id: 'rec:gym:2026-03-05', occurredOn: '2026-03-05', amountMinor: 1000, source: 'recurring', deletedAt: '2026-03-06T00:00:00.000Z' });
    expect(forecast([deleted], [pending], { today, horizonMonths: 0 }).months[0]!.recurringExpense).toBe(0);
  });

  it('extrapolates the current pace when there is no completed month yet', () => {
    const result = forecast([movement({ occurredOn: '2026-03-10', amountMinor: 3000 })], [], { today });
    expect(result.assumptions.method).toBe('current-month-pace');
    expect(result.assumptions.expense.mean).toBe((3000 / 6) * 31);
    expect(result.months[1]!.expense.expected).toBe(15500);
  });

  it('is all zeros without data and ignores ended or inactive rules', () => {
    const ended = rule({ amountMinor: 500, startDate: '2025-01-01', endDate: '2025-06-01' });
    const paused = rule({ amountMinor: 700, startDate: '2026-01-01', active: false });
    const result = forecast([], [ended, paused], { today, horizonMonths: 1 });
    expect(result.assumptions.method).toBe('none');
    expect(result.months.map((m) => m.expense.expected)).toEqual([0, 0]);
  });

  it('keeps recurring income separate and computes the net band', () => {
    const salary = rule({ amountMinor: 200000, startDate: '2026-01-27', type: 'income' });
    const result = forecast(history, [rent, salary], { today, horizonMonths: 1 });
    const april = result.months[1]!;
    expect(april.recurringIncome).toBe(200000);
    expect(april.net.expected).toBe(200000 - 110000);
    expect(april.net.low).toBeLessThan(april.net.expected);
    expect(april.net.high).toBeGreaterThan(april.net.expected);
  });
});
