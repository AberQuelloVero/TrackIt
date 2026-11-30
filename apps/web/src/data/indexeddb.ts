import {
  type Ack,
  type Movement,
  type RecurringRule,
  type Repository,
  type Settings,
  type SettingsRepository,
  type SyncableRecord,
  type TrackItStorage,
} from '@trackit/core';
import { openDB, type IDBPDatabase } from 'idb';

type StoreName = 'movements' | 'recurring';

const DB_VERSION = 1;

async function open(name: string): Promise<IDBPDatabase> {
  return openDB(name, DB_VERSION, {
    upgrade(db) {
      for (const store of ['movements', 'recurring'] as const) {
        const objects = db.createObjectStore(store, { keyPath: 'id' });
        objects.createIndex('syncState', 'syncState');
      }
      db.createObjectStore('settings');
    },
  });
}

class IdbRepository<T extends SyncableRecord> implements Repository<T> {
  constructor(
    private readonly db: Promise<IDBPDatabase>,
    private readonly store: StoreName,
  ) {}

  async get(id: string): Promise<T | undefined> {
    return (await this.db).get(this.store, id) as Promise<T | undefined>;
  }

  async getAll(options: { includeDeleted?: boolean } = {}): Promise<T[]> {
    const all = (await (await this.db).getAll(this.store)) as T[];
    return options.includeDeleted ? all : all.filter((record) => !record.deletedAt);
  }

  async put(record: T): Promise<void> {
    await (await this.db).put(this.store, record);
  }

  async putMany(records: readonly T[]): Promise<void> {
    const tx = (await this.db).transaction(this.store, 'readwrite');
    await Promise.all([...records.map((record) => tx.store.put(record)), tx.done]);
  }

  async listPending(): Promise<T[]> {
    return (await (await this.db).getAllFromIndex(this.store, 'syncState', 'pending')) as T[];
  }

  /** Read-check-write inside one transaction, so an edit racing the push is never marked synced. */
  async markSynced(acks: readonly Ack[]): Promise<void> {
    if (acks.length === 0) return;
    const tx = (await this.db).transaction(this.store, 'readwrite');
    await Promise.all([
      ...acks.map(async ({ id, rev }) => {
        const current = (await tx.store.get(id)) as T | undefined;
        if (current && current.rev === rev && current.syncState !== 'synced') await tx.store.put({ ...current, syncState: 'synced' });
      }),
      tx.done,
    ]);
  }
}

class IdbSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Promise<IDBPDatabase>) {}

  async get(): Promise<Settings | undefined> {
    return (await this.db).get('settings', 'app') as Promise<Settings | undefined>;
  }

  async set(settings: Settings): Promise<void> {
    await (await this.db).put('settings', settings, 'app');
  }
}

/** IndexedDB driver: the default, fully offline persistence of the app. */
export function createIndexedDbStorage(name = 'trackit'): TrackItStorage {
  const db = open(name);
  return {
    movements: new IdbRepository<Movement>(db, 'movements'),
    recurring: new IdbRepository<RecurringRule>(db, 'recurring'),
    settings: new IdbSettingsRepository(db),
  };
}
