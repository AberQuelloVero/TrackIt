import type { ParsedRecord, SyncKind } from '@trackit/core';

export interface StoredRecord {
  kind: SyncKind;
  id: string;
  rev: number;
  updatedAt: string;
  deletedAt: string | null;
  data: unknown;
}

export interface UpsertOutcome {
  kind: SyncKind;
  id: string;
  rev: number;
  /** `false` when the store already held this revision or a newer one. */
  applied: boolean;
}

export interface StoreStats {
  movements: number;
  recurring: number;
  lastReceivedAt: string | null;
}

/**
 * Server-side persistence contract. The SQLite driver is the default; a different database
 * only has to implement this interface. Methods are async so remote drivers fit naturally.
 */
export interface RecordStore {
  /** Atomically stores a batch; a record is applied only when its revision is newer than the stored one. */
  upsertMany(records: readonly ParsedRecord[], clientId: string): Promise<UpsertOutcome[]>;
  list(kind: SyncKind, options?: { includeDeleted?: boolean }): Promise<StoredRecord[]>;
  stats(): Promise<StoreStats>;
  close(): Promise<void>;
}
