import { z } from 'zod';
import { isValidISODate } from './date';

/**
 * Soft-schema data model.
 *
 * A movement only *requires* a type, an amount and a date. Category, tags, note, payment
 * method and free-form `attributes` are optional and never validated against a predefined
 * taxonomy: the user decides what exists simply by typing it.
 */

export const ISODateSchema = z.string().refine(isValidISODate, { message: 'Invalid date, expected YYYY-MM-DD' });
export const TimestampSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: 'Invalid timestamp' });
export const CurrencySchema = z.string().regex(/^[A-Z]{3}$/, { message: 'Expected an ISO-4217 code' });

const FreeText = z.string().trim().min(1).max(200);
const TagSchema = z.string().trim().min(1).max(60);

export const MovementTypeSchema = z.enum(['expense', 'income']);
export const MovementSourceSchema = z.enum(['realtime', 'deferred', 'recurring']);
export const SyncStateSchema = z.enum(['pending', 'synced']);
export const FrequencySchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']);
export const RecurrenceModeSchema = z.enum(['auto', 'confirm']);

export const AttributesSchema = z.record(
  z.string().min(1).max(60),
  z.union([z.string().max(500), z.number(), z.boolean()]),
);

/** Fields shared by every entity that can be synchronised. */
const syncMetaShape = {
  id: z.string().min(1).max(120),
  /** Monotonic local revision, incremented on every change (deletions included). */
  rev: z.number().int().min(1),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Tombstone: deleted records are kept so that deletions can be synchronised. */
  deletedAt: TimestampSchema.optional(),
};

const descriptiveShape = {
  type: MovementTypeSchema,
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  currency: CurrencySchema,
  category: FreeText.optional(),
  tags: z.array(TagSchema).max(30).default([]),
  note: z.string().trim().max(1000).optional(),
  paymentMethod: FreeText.optional(),
  attributes: AttributesSchema.default({}),
};

/** The shape that travels to the cloud (no local-only fields). */
export const MovementDataSchema = z.object({
  ...syncMetaShape,
  ...descriptiveShape,
  occurredOn: ISODateSchema,
  source: MovementSourceSchema,
  recurringId: z.string().min(1).max(120).optional(),
});

export const MovementSchema = MovementDataSchema.extend({ syncState: SyncStateSchema });

/** What a user (or the UI) supplies to create or edit a movement. */
export const MovementInputSchema = z.object({
  ...descriptiveShape,
  occurredOn: ISODateSchema.optional(),
});

export const RecurringRuleDataSchema = z.object({
  ...syncMetaShape,
  ...descriptiveShape,
  title: FreeText,
  frequency: FrequencySchema,
  interval: z.number().int().min(1).max(366),
  startDate: ISODateSchema,
  endDate: ISODateSchema.optional(),
  /** `auto` creates movements by itself, `confirm` queues them for the user. */
  mode: RecurrenceModeSchema,
  active: z.boolean(),
  /** Occurrence dates the user explicitly skipped in `confirm` mode. */
  skippedDates: z.array(ISODateSchema).default([]),
});

export const RecurringRuleSchema = RecurringRuleDataSchema.extend({ syncState: SyncStateSchema });

export const RecurringRuleInputSchema = z.object({
  ...descriptiveShape,
  title: FreeText,
  frequency: FrequencySchema,
  interval: z.number().int().min(1).max(366).default(1),
  startDate: ISODateSchema,
  endDate: ISODateSchema.optional(),
  mode: RecurrenceModeSchema.default('confirm'),
  active: z.boolean().default(true),
});

export const LanguageSchema = z.enum(['it', 'en']);
export const ThemeSchema = z.enum(['system', 'light', 'dark']);

export const SettingsSchema = z.object({
  language: LanguageSchema,
  currency: CurrencySchema,
  theme: ThemeSchema,
  cloud: z.object({
    enabled: z.boolean(),
    serverUrl: z.string(),
    token: z.string(),
  }),
  lastSyncAt: TimestampSchema.optional(),
  lastSyncError: z.string().optional(),
});

export type MovementType = z.infer<typeof MovementTypeSchema>;
export type MovementSource = z.infer<typeof MovementSourceSchema>;
export type SyncState = z.infer<typeof SyncStateSchema>;
export type Frequency = z.infer<typeof FrequencySchema>;
export type RecurrenceMode = z.infer<typeof RecurrenceModeSchema>;
export type Attributes = z.infer<typeof AttributesSchema>;
export type Movement = z.infer<typeof MovementSchema>;
export type MovementData = z.infer<typeof MovementDataSchema>;
export type MovementInput = z.input<typeof MovementInputSchema>;
export type RecurringRule = z.infer<typeof RecurringRuleSchema>;
export type RecurringRuleData = z.infer<typeof RecurringRuleDataSchema>;
export type RecurringRuleInput = z.input<typeof RecurringRuleInputSchema>;
export type Language = z.infer<typeof LanguageSchema>;
export type Settings = z.infer<typeof SettingsSchema>;

export function defaultSettings(language: Language = 'en'): Settings {
  return {
    language,
    currency: 'EUR',
    theme: 'system',
    cloud: { enabled: false, serverUrl: '', token: '' },
  };
}

/** Case-insensitive de-duplication that keeps the first spelling the user typed. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result;
}

/** Strips local-only fields before sending a record to the cloud. */
export function toMovementData(movement: Movement): MovementData {
  const { syncState: _syncState, ...data } = movement;
  return data;
}

export function toRecurringRuleData(rule: RecurringRule): RecurringRuleData {
  const { syncState: _syncState, ...data } = rule;
  return data;
}
