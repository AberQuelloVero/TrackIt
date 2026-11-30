import type { Movement, RecurringRule, Settings, SyncState } from './model';

/**
 * Storage abstraction.
 *
 * The rest of the app only ever talks to these interfaces, so a persistence driver
 * (IndexedDB today, anything else tomorrow) can be swapped or combined without touching
 * domain logic, UI or the sync engine.
 */

export interface SyncableRecord {
  id: string;
  rev: number;
  syncState: SyncState;
  deletedAt?: string | undefined;
}

export interface Ack {
  id: string;
  rev: number;
}

export interface Repository<T extends SyncableRecord> {
  get(id: string): Promise<T | undefined>;
  /** Live records only, unless `includeDeleted` is set (tombstones are kept for sync). */
  getAll(options?: { includeDeleted?: boolean }): Promise<T[]>;
  put(record: T): Promise<void>;
  putMany(records: readonly T[]): Promise<void>;
  /** Records whose latest revision the cloud has not acknowledged yet (tombstones included). */
  listPending(): Promise<T[]>;
  /**
   * Flags records as synced, but only those still at the acknowledged revision:
   * a record edited while the push was in flight stays pending.
   */
  markSynced(acks: readonly Ack[]): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<Settings | undefined>;
  set(settings: Settings): Promise<void>;
}

export interface TrackItStorage {
  movements: Repository<Movement>;
  recurring: Repository<RecurringRule>;
  settings: SettingsRepository;
}
