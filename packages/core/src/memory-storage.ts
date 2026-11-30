import type { Movement, RecurringRule, Settings } from './model';
import type { Ack, Repository, SettingsRepository, SyncableRecord, TrackItStorage } from './storage';

const copy = <T>(value: T): T => structuredClone(value);

export class InMemoryRepository<T extends SyncableRecord> implements Repository<T> {
  private readonly records = new Map<string, T>();

  async get(id: string): Promise<T | undefined> {
    const record = this.records.get(id);
    return record ? copy(record) : undefined;
  }

  async getAll(options: { includeDeleted?: boolean } = {}): Promise<T[]> {
    return [...this.records.values()].filter((r) => options.includeDeleted || !r.deletedAt).map(copy);
  }

  async put(record: T): Promise<void> {
    this.records.set(record.id, copy(record));
  }

  async putMany(records: readonly T[]): Promise<void> {
    for (const record of records) this.records.set(record.id, copy(record));
  }

  async listPending(): Promise<T[]> {
    return [...this.records.values()].filter((r) => r.syncState === 'pending').map(copy);
  }

  async markSynced(acks: readonly Ack[]): Promise<void> {
    for (const { id, rev } of acks) {
      const record = this.records.get(id);
      if (record && record.rev === rev) record.syncState = 'synced';
    }
  }
}

export class InMemorySettingsRepository implements SettingsRepository {
  private value: Settings | undefined;

  async get(): Promise<Settings | undefined> {
    return this.value ? copy(this.value) : undefined;
  }

  async set(settings: Settings): Promise<void> {
    this.value = copy(settings);
  }
}

/** Reference driver, also used by tests and by the UI test-suite. */
export function createInMemoryStorage(): TrackItStorage {
  return {
    movements: new InMemoryRepository<Movement>(),
    recurring: new InMemoryRepository<RecurringRule>(),
    settings: new InMemorySettingsRepository(),
  };
}
