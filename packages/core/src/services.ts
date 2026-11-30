import { todayISO, type ISODate } from './date';
import {
  MovementInputSchema,
  MovementSchema,
  RecurringRuleInputSchema,
  RecurringRuleSchema,
  defaultSettings,
  normalizeTags,
  type Language,
  type Movement,
  type MovementInput,
  type MovementSource,
  type RecurringRule,
  type RecurringRuleInput,
  type Settings,
} from './model';
import { applyFilter, sortMovements, type MovementFilter } from './query';
import { dueOccurrences, occurrenceId, occurrences } from './recurrence';
import type { TrackItStorage } from './storage';

export class DomainError extends Error {
  constructor(
    readonly code: 'not_found' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

/** Clock and id source are injected so that every use case is deterministic under test. */
export interface ServiceContext {
  now(): Date;
  newId(): string;
}

interface CryptoLike {
  randomUUID?: () => string;
  getRandomValues<T extends Uint8Array>(array: T): T;
}

/** RFC 4122 v4 id. `getRandomValues` is used when `randomUUID` is unavailable (insecure contexts). */
export function generateId(): string {
  const crypto = (globalThis as { crypto?: CryptoLike }).crypto;
  if (crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (crypto) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const systemContext: ServiceContext = { now: () => new Date(), newId: generateId };

function tidy<T extends { tags?: string[] | undefined }>(value: T): T {
  return value.tags ? { ...value, tags: normalizeTags(value.tags) } : value;
}

/**
 * Applies a patch where `undefined` means "clear this optional field" but can never
 * erase a required one (`required` lists the keys that must keep their previous value).
 */
function applyPatch<T extends object>(existing: T, patch: object, required: readonly string[]): T {
  const entries = Object.entries(patch).filter(([key, value]) => value !== undefined || !required.includes(key));
  return { ...existing, ...Object.fromEntries(entries) };
}

const MOVEMENT_REQUIRED = ['type', 'amountMinor', 'currency', 'occurredOn'] as const;
const RULE_REQUIRED = [...MOVEMENT_REQUIRED, 'title', 'frequency', 'interval', 'startDate', 'mode', 'active'] as const;

export class MovementService {
  constructor(
    private readonly storage: TrackItStorage,
    private readonly ctx: ServiceContext = systemContext,
  ) {}

  /**
   * Registers a movement. Without an explicit date it is a "real time" entry for today.
   * A different date (past or future) makes it a "deferred" entry, kept coherent in time
   * because the date the user means, not the moment of typing, drives every view.
   */
  async create(input: MovementInput, source?: MovementSource): Promise<Movement> {
    const parsed = tidy(MovementInputSchema.parse(input));
    const timestamp = this.ctx.now().toISOString();
    const today = todayISO(this.ctx.now());
    const occurredOn = parsed.occurredOn ?? today;
    const movement = MovementSchema.parse({
      ...parsed,
      id: this.ctx.newId(),
      occurredOn,
      source: source ?? (occurredOn === today ? 'realtime' : 'deferred'),
      rev: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
      syncState: 'pending',
    });
    await this.storage.movements.put(movement);
    return movement;
  }

  async get(id: string): Promise<Movement | undefined> {
    return this.storage.movements.get(id);
  }

  async update(id: string, patch: Partial<MovementInput>): Promise<Movement> {
    const existing = await this.storage.movements.get(id);
    if (!existing || existing.deletedAt) throw new DomainError('not_found', `Movement ${id} not found`);
    const merged = tidy(applyPatch(existing, patch, MOVEMENT_REQUIRED));
    const updated = MovementSchema.parse({
      ...merged,
      id: existing.id,
      source: existing.source,
      rev: existing.rev + 1,
      updatedAt: this.ctx.now().toISOString(),
      syncState: 'pending',
    });
    await this.storage.movements.put(updated);
    return updated;
  }

  /** Soft delete: a tombstone is kept so the deletion can reach the cloud. */
  async remove(id: string): Promise<void> {
    const existing = await this.storage.movements.get(id);
    if (!existing) throw new DomainError('not_found', `Movement ${id} not found`);
    if (existing.deletedAt) return;
    const timestamp = this.ctx.now().toISOString();
    await this.storage.movements.put({
      ...existing,
      deletedAt: timestamp,
      updatedAt: timestamp,
      rev: existing.rev + 1,
      syncState: 'pending',
    });
  }

  async restore(id: string): Promise<Movement> {
    const existing = await this.storage.movements.get(id);
    if (!existing) throw new DomainError('not_found', `Movement ${id} not found`);
    if (!existing.deletedAt) return existing;
    const { deletedAt: _deletedAt, ...rest } = existing;
    const restored: Movement = { ...rest, updatedAt: this.ctx.now().toISOString(), rev: existing.rev + 1, syncState: 'pending' };
    await this.storage.movements.put(restored);
    return restored;
  }

  async list(filter?: MovementFilter): Promise<Movement[]> {
    return sortMovements(applyFilter(await this.storage.movements.getAll(), filter));
  }
}

export interface PendingOccurrence {
  rule: RecurringRule;
  date: ISODate;
  /** Id the movement will get once confirmed. */
  movementId: string;
}

export interface OccurrenceOverrides {
  amountMinor?: number;
  note?: string;
  category?: string;
}

function assertDates(startDate: string, endDate: string | undefined): void {
  if (endDate && endDate < startDate) throw new DomainError('invalid', 'End date is before start date');
}

export class RecurringService {
  constructor(
    private readonly storage: TrackItStorage,
    private readonly ctx: ServiceContext = systemContext,
  ) {}

  async create(input: RecurringRuleInput): Promise<RecurringRule> {
    const parsed = tidy(RecurringRuleInputSchema.parse(input));
    assertDates(parsed.startDate, parsed.endDate);
    const timestamp = this.ctx.now().toISOString();
    const rule = RecurringRuleSchema.parse({
      ...parsed,
      id: this.ctx.newId(),
      skippedDates: [],
      rev: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
      syncState: 'pending',
    });
    await this.storage.recurring.put(rule);
    return rule;
  }

  async update(id: string, patch: Partial<RecurringRuleInput>): Promise<RecurringRule> {
    const existing = await this.storage.recurring.get(id);
    if (!existing || existing.deletedAt) throw new DomainError('not_found', `Recurring rule ${id} not found`);
    const merged = tidy(applyPatch(existing, patch, RULE_REQUIRED));
    assertDates(merged.startDate, merged.endDate);
    const updated = RecurringRuleSchema.parse({
      ...merged,
      id: existing.id,
      skippedDates: existing.skippedDates,
      rev: existing.rev + 1,
      updatedAt: this.ctx.now().toISOString(),
      syncState: 'pending',
    });
    await this.storage.recurring.put(updated);
    return updated;
  }

  /** Movements already generated stay; the rule stops producing new ones. */
  async remove(id: string): Promise<void> {
    const existing = await this.storage.recurring.get(id);
    if (!existing) throw new DomainError('not_found', `Recurring rule ${id} not found`);
    if (existing.deletedAt) return;
    const timestamp = this.ctx.now().toISOString();
    await this.storage.recurring.put({ ...existing, deletedAt: timestamp, updatedAt: timestamp, rev: existing.rev + 1, syncState: 'pending' });
  }

  async list(): Promise<RecurringRule[]> {
    return (await this.storage.recurring.getAll()).sort((a, b) => a.title.localeCompare(b.title));
  }

  /**
   * Catch-up for `auto` rules: creates every missing movement up to today. Safe to call on
   * each app start and as often as needed, because ids are derived from rule + date.
   */
  async generateDue(): Promise<Movement[]> {
    const today = todayISO(this.ctx.now());
    const [rules, movements] = await Promise.all([
      this.storage.recurring.getAll(),
      this.storage.movements.getAll({ includeDeleted: true }),
    ]);
    const known = new Set(movements.map((m) => m.id));
    const created: Movement[] = [];
    for (const rule of rules) {
      if (rule.mode !== 'auto') continue;
      for (const date of dueOccurrences(rule, today, known)) {
        const movement = this.movementFor(rule, date);
        known.add(movement.id);
        created.push(movement);
      }
    }
    if (created.length > 0) await this.storage.movements.putMany(created);
    return created;
  }

  /** The queue of `confirm` rules: occurrences that came due and are waiting for the user. */
  async pendingConfirmations(): Promise<PendingOccurrence[]> {
    const today = todayISO(this.ctx.now());
    const [rules, movements] = await Promise.all([
      this.storage.recurring.getAll(),
      this.storage.movements.getAll({ includeDeleted: true }),
    ]);
    const known = new Set(movements.map((m) => m.id));
    return rules
      .filter((rule) => rule.mode === 'confirm')
      .flatMap((rule) =>
        dueOccurrences(rule, today, known).map((date) => ({ rule, date, movementId: occurrenceId(rule.id, date) })),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.rule.title.localeCompare(b.rule.title));
  }

  async confirm(ruleId: string, date: ISODate, overrides: OccurrenceOverrides = {}): Promise<Movement> {
    const rule = await this.requireOccurrence(ruleId, date);
    const existing = await this.storage.movements.get(occurrenceId(ruleId, date));
    if (existing) return existing; // already confirmed (or deleted afterwards): never duplicate
    const movement = this.movementFor(rule, date, overrides);
    await this.storage.movements.put(movement);
    return movement;
  }

  async skip(ruleId: string, date: ISODate): Promise<void> {
    const rule = await this.requireOccurrence(ruleId, date);
    if (rule.skippedDates.includes(date)) return;
    await this.storage.recurring.put({
      ...rule,
      skippedDates: [...rule.skippedDates, date].sort(),
      rev: rule.rev + 1,
      updatedAt: this.ctx.now().toISOString(),
      syncState: 'pending',
    });
  }

  private async requireOccurrence(ruleId: string, date: ISODate): Promise<RecurringRule> {
    const rule = await this.storage.recurring.get(ruleId);
    if (!rule || rule.deletedAt) throw new DomainError('not_found', `Recurring rule ${ruleId} not found`);
    if (occurrences(rule, { from: date, to: date }).length !== 1) throw new DomainError('invalid', `${date} is not an occurrence of rule ${ruleId}`);
    return rule;
  }

  private movementFor(rule: RecurringRule, date: ISODate, overrides: OccurrenceOverrides = {}): Movement {
    const timestamp = this.ctx.now().toISOString();
    return MovementSchema.parse({
      id: occurrenceId(rule.id, date),
      type: rule.type,
      amountMinor: overrides.amountMinor ?? rule.amountMinor,
      currency: rule.currency,
      category: overrides.category ?? rule.category,
      tags: rule.tags,
      note: overrides.note ?? rule.note ?? rule.title,
      paymentMethod: rule.paymentMethod,
      attributes: rule.attributes,
      occurredOn: date,
      source: 'recurring',
      recurringId: rule.id,
      rev: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
      syncState: 'pending',
    });
  }
}

export async function loadSettings(storage: TrackItStorage, fallbackLanguage: Language = 'en'): Promise<Settings> {
  const stored = await storage.settings.get();
  return stored ?? defaultSettings(fallbackLanguage);
}

export async function updateSettings(storage: TrackItStorage, patch: Partial<Settings>, fallbackLanguage: Language = 'en'): Promise<Settings> {
  const next = { ...(await loadSettings(storage, fallbackLanguage)), ...patch };
  await storage.settings.set(next);
  return next;
}
