import type { DateRange, ISODate } from './date';
import type { Movement, MovementType } from './model';

/**
 * Dynamic, optional filters. Every field is optional and combines with AND;
 * nothing here depends on a predefined list of categories or tags.
 */
export interface MovementFilter {
  range?: DateRange;
  type?: MovementType;
  /** `null` selects movements without a category. */
  category?: string | null;
  tag?: string;
  paymentMethod?: string;
  /** Free text matched against note, category, tags and payment method. */
  text?: string;
  source?: Movement['source'];
}

const lower = (value: string | undefined) => (value ?? '').toLocaleLowerCase();

export function isActive(movement: Pick<Movement, 'deletedAt'>): boolean {
  return !movement.deletedAt;
}

export function applyFilter(movements: readonly Movement[], filter: MovementFilter = {}): Movement[] {
  const text = filter.text?.trim().toLocaleLowerCase();
  const tag = filter.tag?.toLocaleLowerCase();
  const category = filter.category === null ? null : filter.category?.toLocaleLowerCase();
  const method = filter.paymentMethod?.toLocaleLowerCase();

  return movements.filter((m) => {
    if (!isActive(m)) return false;
    if (filter.range && (m.occurredOn < filter.range.from || m.occurredOn > filter.range.to)) return false;
    if (filter.type && m.type !== filter.type) return false;
    if (filter.source && m.source !== filter.source) return false;
    if (category === null && m.category) return false;
    if (typeof category === 'string' && lower(m.category) !== category) return false;
    if (tag && !m.tags.some((t) => t.toLocaleLowerCase() === tag)) return false;
    if (method && lower(m.paymentMethod) !== method) return false;
    if (text) {
      const haystack = [m.note, m.category, m.paymentMethod, ...m.tags].map(lower).join('\n');
      if (!haystack.includes(text)) return false;
    }
    return true;
  });
}

/** Newest first; ties broken by creation time so that the latest entry is on top. */
export function sortMovements(movements: readonly Movement[]): Movement[] {
  return [...movements].sort(
    (a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
}

export interface DayGroup {
  date: ISODate;
  movements: Movement[];
  expense: number;
  income: number;
}

export function groupByDay(movements: readonly Movement[]): DayGroup[] {
  const groups = new Map<ISODate, DayGroup>();
  for (const m of sortMovements(movements.filter(isActive))) {
    let group = groups.get(m.occurredOn);
    if (!group) {
      group = { date: m.occurredOn, movements: [], expense: 0, income: 0 };
      groups.set(m.occurredOn, group);
    }
    group.movements.push(m);
    if (m.type === 'expense') group.expense += m.amountMinor;
    else group.income += m.amountMinor;
  }
  return [...groups.values()];
}

export interface KnownValues {
  categories: string[];
  tags: string[];
  paymentMethods: string[];
}

/** Values the user has already typed, most used first: used to suggest, never to restrict. */
export function knownValues(movements: readonly Movement[]): KnownValues {
  const count = (values: Iterable<string>) => {
    const tally = new Map<string, { label: string; n: number }>();
    for (const value of values) {
      const key = value.toLocaleLowerCase();
      const entry = tally.get(key);
      if (entry) entry.n++;
      else tally.set(key, { label: value, n: 1 });
    }
    return [...tally.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((e) => e.label);
  };
  const active = movements.filter(isActive);
  return {
    categories: count(active.flatMap((m) => (m.category ? [m.category] : []))),
    tags: count(active.flatMap((m) => m.tags)),
    paymentMethods: count(active.flatMap((m) => (m.paymentMethod ? [m.paymentMethod] : []))),
  };
}
