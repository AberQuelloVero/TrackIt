import { describe, expect, it } from 'vitest';
import {
  byCategory,
  comparePeriods,
  dailySeries,
  monthlySeries,
  periodAverages,
  periodOf,
  recurringSplit,
  shiftPeriod,
  totals,
  yearlySeries,
} from './stats';
import { movement } from './test-utils';

const data = [
  movement({ occurredOn: '2026-01-10', amountMinor: 10000, category: 'Food' }),
  movement({ occurredOn: '2026-01-20', amountMinor: 5000, category: 'food', source: 'recurring' }),
  movement({ occurredOn: '2026-02-05', amountMinor: 3000 }),
  movement({ occurredOn: '2026-02-14', amountMinor: 20000, category: 'Rent', source: 'recurring' }),
  movement({ occurredOn: '2026-03-02', amountMinor: 9000, category: 'Food' }),
  movement({ occurredOn: '2026-02-25', amountMinor: 150000, type: 'income', category: 'Salary' }),
  movement({ occurredOn: '2026-02-26', amountMinor: 99999, deletedAt: '2026-02-27T00:00:00.000Z' }),
];

describe('totals and periods', () => {
  it('ignores deleted movements and splits by type', () => {
    expect(totals(data)).toEqual({ expense: 47000, income: 150000, net: 103000, expenseCount: 5, incomeCount: 1 });
    expect(totals(data, { from: '2026-02-01', to: '2026-02-28' }).expense).toBe(23000);
  });

  it('builds and shifts periods', () => {
    expect(periodOf('month', '2026-02-10')).toEqual({ kind: 'month', from: '2026-02-01', to: '2026-02-28' });
    expect(shiftPeriod(periodOf('month', '2026-01-31'), -1)).toMatchObject({ from: '2025-12-01', to: '2025-12-31' });
    expect(shiftPeriod(periodOf('year', '2026-05-05'), 1)).toMatchObject({ from: '2027-01-01', to: '2027-12-31' });
    expect(shiftPeriod(periodOf('day', '2026-03-01'), -1)).toMatchObject({ from: '2026-02-28', to: '2026-02-28' });
  });
});

describe('byCategory', () => {
  it('merges categories case-insensitively, keeps uncategorised and sorts by total', () => {
    const stats = byCategory(data, { from: '2026-01-01', to: '2026-03-31' });
    expect(stats.map((s) => [s.category, s.total, s.count])).toEqual([
      ['Food', 24000, 3],
      ['Rent', 20000, 1],
      [null, 3000, 1],
    ]);
    const food = stats.find((s) => s.category === 'Food');
    expect(food).toMatchObject({ averagePerMovement: 8000, averagePerMonth: 8000 });
    expect(stats.reduce((acc, s) => acc + s.share, 0)).toBeCloseTo(1);
  });
});

describe('recurringSplit', () => {
  it('separates recurring from one-off expenses', () => {
    expect(recurringSplit(data)).toEqual({ recurring: 25000, oneOff: 22000, recurringShare: 25000 / 47000 });
    expect(recurringSplit([])).toEqual({ recurring: 0, oneOff: 0, recurringShare: 0 });
  });
});

describe('periodAverages', () => {
  it('averages completed periods, counting empty ones as zero', () => {
    const result = periodAverages(data, '2026-03-15');
    // Jan 10 .. Mar 15 = 65 days, March is in progress so it is left out of the month average.
    expect(result.periods.months).toBe(2);
    expect(result.perMonth).toBe((15000 + 23000) / 2);
    expect(result.periods.years).toBe(1);
    expect(result.perYear).toBe(47000);
    expect(result.perDay).toBe(Math.round(47000 / 64));
  });

  it('falls back to the current period when it is the only one', () => {
    const only = [movement({ occurredOn: '2026-03-15', amountMinor: 1000 })];
    expect(periodAverages(only, '2026-03-15')).toMatchObject({ perDay: 1000, perMonth: 1000, perYear: 1000 });
    expect(periodAverages([], '2026-03-15')).toMatchObject({ perDay: 0, perMonth: 0 });
  });

  it('can include the period in progress and supports income', () => {
    expect(periodAverages(data, '2026-03-15', { includeCurrentPeriod: true }).perMonth).toBe(Math.round(47000 / 3));
    expect(periodAverages(data, '2026-03-15', { type: 'income' }).perMonth).toBe(150000);
  });
});

describe('comparePeriods', () => {
  it('reports deltas and tolerates an empty previous period', () => {
    const feb = { from: '2026-02-01', to: '2026-02-28' };
    const jan = { from: '2026-01-01', to: '2026-01-31' };
    const result = comparePeriods(data, feb, jan);
    expect(result.expenseDelta).toBe(8000);
    expect(result.expenseDeltaPct).toBeCloseTo(8000 / 15000);
    expect(comparePeriods(data, jan, { from: '2025-01-01', to: '2025-01-31' }).expenseDeltaPct).toBeNull();
  });
});

describe('series', () => {
  it('builds monthly, daily and yearly buckets', () => {
    const monthly = monthlySeries(data, 2026);
    expect(monthly).toHaveLength(12);
    expect(monthly[1]).toEqual({ key: '2026-02', expense: 23000, income: 150000 });
    const daily = dailySeries(data, 2026, 2);
    expect(daily).toHaveLength(28);
    expect(daily[13]).toEqual({ key: '2026-02-14', expense: 20000, income: 0 });
    expect(yearlySeries(data, '2027-06-01').map((p) => p.key)).toEqual(['2026', '2027']);
  });
});
