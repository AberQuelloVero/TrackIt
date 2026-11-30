import { describe, expect, it } from 'vitest';
import { nextOccurrence, nthOccurrence, occurrences, type RecurrenceSpec } from './recurrence';

const spec = (partial: Partial<RecurrenceSpec> & Pick<RecurrenceSpec, 'frequency' | 'startDate'>): RecurrenceSpec => ({
  interval: 1,
  ...partial,
});

describe('occurrences', () => {
  it('keeps monthly rules anchored to the start day and clamps short months', () => {
    const rule = spec({ frequency: 'monthly', startDate: '2025-01-31' });
    expect(occurrences(rule, { from: '2025-01-01', to: '2025-05-31' })).toEqual([
      '2025-01-31',
      '2025-02-28',
      '2025-03-31',
      '2025-04-30',
      '2025-05-31',
    ]);
  });

  it('handles leap years for monthly and yearly rules', () => {
    expect(occurrences(spec({ frequency: 'monthly', startDate: '2024-01-31' }), { from: '2024-02-01', to: '2024-02-29' })).toEqual([
      '2024-02-29',
    ]);
    expect(occurrences(spec({ frequency: 'yearly', startDate: '2024-02-29' }), { from: '2024-01-01', to: '2028-12-31' })).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('supports intervals (every 2 weeks, every 3 months)', () => {
    expect(occurrences(spec({ frequency: 'weekly', interval: 2, startDate: '2025-01-06' }), { from: '2025-01-01', to: '2025-02-10' })).toEqual([
      '2025-01-06',
      '2025-01-20',
      '2025-02-03',
    ]);
    expect(occurrences(spec({ frequency: 'monthly', interval: 3, startDate: '2025-01-15' }), { from: '2025-01-01', to: '2025-12-31' })).toEqual([
      '2025-01-15',
      '2025-04-15',
      '2025-07-15',
      '2025-10-15',
    ]);
  });

  it('stops at the rule end date and never goes before the start', () => {
    const rule = spec({ frequency: 'daily', startDate: '2025-03-10', endDate: '2025-03-12' });
    expect(occurrences(rule, { from: '2025-03-01', to: '2025-03-31' })).toEqual(['2025-03-10', '2025-03-11', '2025-03-12']);
    expect(occurrences(rule, { from: '2025-04-01', to: '2025-04-30' })).toEqual([]);
  });

  it('jumps straight to the requested window and agrees with a brute-force walk', () => {
    const cases: RecurrenceSpec[] = [
      spec({ frequency: 'daily', interval: 3, startDate: '2020-02-29' }),
      spec({ frequency: 'weekly', interval: 5, startDate: '2019-12-31' }),
      spec({ frequency: 'monthly', interval: 7, startDate: '2018-08-31' }),
      spec({ frequency: 'yearly', interval: 2, startDate: '2016-02-29' }),
    ];
    const window = { from: '2024-05-17', to: '2027-03-02' };
    for (const rule of cases) {
      const brute: string[] = [];
      for (let n = 0; nthOccurrence(rule, n) <= window.to; n++) {
        const date = nthOccurrence(rule, n);
        if (date >= window.from) brute.push(date);
      }
      expect(occurrences(rule, window), rule.frequency).toEqual(brute);
    }
  });

  it('is empty when the window is inverted', () => {
    expect(occurrences(spec({ frequency: 'daily', startDate: '2025-01-10' }), { from: '2025-01-05', to: '2025-01-01' })).toEqual([]);
  });

  it('finds the next occurrence, including far-off ones, until the rule ends', () => {
    expect(nextOccurrence(spec({ frequency: 'monthly', startDate: '2025-01-31' }), '2025-03-01')).toBe('2025-03-31');
    expect(nextOccurrence(spec({ frequency: 'yearly', interval: 5, startDate: '2020-06-01' }), '2026-01-01')).toBe('2030-06-01');
    expect(nextOccurrence(spec({ frequency: 'daily', startDate: '2026-01-10' }), '2026-01-01')).toBe('2026-01-10');
    expect(nextOccurrence(spec({ frequency: 'weekly', startDate: '2026-01-05', endDate: '2026-01-20' }), '2026-01-21')).toBeUndefined();
  });

  it('caps runaway rules', () => {
    expect(occurrences(spec({ frequency: 'daily', startDate: '1990-01-01' }), { from: '1990-01-01', to: '2025-01-01' }, 10)).toHaveLength(10);
  });
});
