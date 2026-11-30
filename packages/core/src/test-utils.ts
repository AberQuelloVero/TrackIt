import type { Movement, RecurringRule } from './model';
import type { ServiceContext } from './services';

/** Deterministic clock and ids for tests. `at` is a local date-time. */
export function testContext(at: [number, number, number, number?] = [2026, 3, 15, 10]): ServiceContext & { setNow(d: Date): void } {
  let now = new Date(at[0], at[1] - 1, at[2], at[3] ?? 10);
  let counter = 0;
  return {
    now: () => now,
    newId: () => `id-${++counter}`,
    setNow: (d) => {
      now = d;
    },
  };
}

let sequence = 0;

export function movement(partial: Partial<Movement> & Pick<Movement, 'occurredOn' | 'amountMinor'>): Movement {
  sequence++;
  return {
    id: `m-${sequence}`,
    type: 'expense',
    currency: 'EUR',
    tags: [],
    attributes: {},
    source: 'realtime',
    rev: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    syncState: 'pending',
    ...partial,
  };
}

export function rule(partial: Partial<RecurringRule> & Pick<RecurringRule, 'amountMinor' | 'startDate'>): RecurringRule {
  sequence++;
  return {
    id: `r-${sequence}`,
    title: 'Rule',
    type: 'expense',
    currency: 'EUR',
    tags: [],
    attributes: {},
    frequency: 'monthly',
    interval: 1,
    mode: 'auto',
    active: true,
    skippedDates: [],
    rev: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    syncState: 'pending',
    ...partial,
  };
}
