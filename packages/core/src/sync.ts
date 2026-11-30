import { z } from 'zod';
import {
  MovementDataSchema,
  RecurringRuleDataSchema,
  toMovementData,
  toRecurringRuleData,
  type MovementData,
  type RecurringRuleData,
} from './model';
import type { Ack, TrackItStorage } from './storage';

/**
 * One-way (local -> cloud) synchronisation.
 *
 * Every record carries a monotonic `rev` and a `syncState`. The engine pushes whatever is
 * `pending`, and the server acknowledges `{ id, rev }` pairs. A record becomes `synced` only if
 * it is still at the acknowledged revision, so an edit made while a push is in flight simply
 * stays pending and goes out in the next run. This revision model is also what a future
 * bidirectional sync would build on.
 */

export const SyncKindSchema = z.enum(['movement', 'recurring']);
export type SyncKind = z.infer<typeof SyncKindSchema>;

/** Wire format: `data` is validated per record so that one bad record cannot fail a whole batch. */
export const PushRequestSchema = z.object({
  clientId: z.string().min(1).max(120),
  records: z
    .array(
      z.object({
        kind: SyncKindSchema,
        id: z.string().min(1).max(120),
        rev: z.number().int().min(1),
        data: z.unknown(),
      }),
    )
    .max(500),
});
export type PushRequest = z.infer<typeof PushRequestSchema>;

const AckSchema = z.object({ kind: SyncKindSchema, id: z.string(), rev: z.number().int() });
export const PushResponseSchema = z.object({
  acked: z.array(AckSchema),
  rejected: z.array(z.object({ kind: SyncKindSchema, id: z.string(), reason: z.string() })),
});
export type PushResponse = z.infer<typeof PushResponseSchema>;

export type ParsedRecord =
  | { kind: 'movement'; id: string; rev: number; data: MovementData }
  | { kind: 'recurring'; id: string; rev: number; data: RecurringRuleData };

export type ParseResult = { ok: true; record: ParsedRecord } | { ok: false; reason: string };

/** Validates one pushed record against the shared model (used by the server). */
export function parsePushRecord(raw: PushRequest['records'][number]): ParseResult {
  const result =
    raw.kind === 'movement' ? MovementDataSchema.safeParse(raw.data) : RecurringRuleDataSchema.safeParse(raw.data);
  if (!result.success) {
    const issue = result.error.issues[0];
    return { ok: false, reason: issue ? `${issue.path.join('.') || 'data'}: ${issue.message}` : 'invalid data' };
  }
  if (result.data.id !== raw.id || result.data.rev !== raw.rev) {
    return { ok: false, reason: 'id/rev do not match the record data' };
  }
  return { ok: true, record: { kind: raw.kind, id: raw.id, rev: raw.rev, data: result.data } as ParsedRecord };
}

/** The remote side of the sync, hidden behind an interface so any cloud driver can be plugged in. */
export interface SyncRemote {
  push(request: PushRequest): Promise<PushResponse>;
}

export interface SyncResult {
  attempted: number;
  acked: number;
  rejected: PushResponse['rejected'];
  /** Records still pending after this run. */
  remaining: number;
  error?: string;
}

export interface SyncEngineOptions {
  clientId: string;
  batchSize?: number;
}

export class SyncEngine {
  private running: Promise<SyncResult> | undefined;

  constructor(
    private readonly storage: TrackItStorage,
    private readonly remote: SyncRemote,
    private readonly options: SyncEngineOptions,
  ) {}

  async pendingCount(): Promise<number> {
    const [movements, rules] = await Promise.all([this.storage.movements.listPending(), this.storage.recurring.listPending()]);
    return movements.length + rules.length;
  }

  /** Concurrent calls share the run that is already in progress. */
  run(): Promise<SyncResult> {
    this.running ??= this.execute().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async execute(): Promise<SyncResult> {
    const [movements, rules] = await Promise.all([this.storage.movements.listPending(), this.storage.recurring.listPending()]);
    const items: PushRequest['records'] = [
      ...rules.map((r) => ({ kind: 'recurring' as const, id: r.id, rev: r.rev, data: toRecurringRuleData(r) })),
      ...movements.map((m) => ({ kind: 'movement' as const, id: m.id, rev: m.rev, data: toMovementData(m) })),
    ];

    const result: SyncResult = { attempted: items.length, acked: 0, rejected: [], remaining: items.length };
    const size = Math.max(1, this.options.batchSize ?? 100);

    for (let i = 0; i < items.length; i += size) {
      const batch = items.slice(i, i + size);
      let response: PushResponse;
      try {
        response = PushResponseSchema.parse(await this.remote.push({ clientId: this.options.clientId, records: batch }));
      } catch (error) {
        result.error = error instanceof Error ? error.message : String(error);
        break;
      }

      const sent = new Set(batch.map((r) => `${r.kind}:${r.id}:${r.rev}`));
      const valid = response.acked.filter((a) => sent.has(`${a.kind}:${a.id}:${a.rev}`));
      const pick = (kind: SyncKind): Ack[] => valid.filter((a) => a.kind === kind).map(({ id, rev }) => ({ id, rev }));
      await Promise.all([this.storage.movements.markSynced(pick('movement')), this.storage.recurring.markSynced(pick('recurring'))]);

      result.acked += valid.length;
      result.rejected.push(...response.rejected);
    }

    result.remaining = await this.pendingCount();
    return result;
  }
}
