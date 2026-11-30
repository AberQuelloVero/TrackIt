import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ParsedRecord, SyncKind } from '@trackit/core';
import type { RecordStore, StoredRecord, StoreStats, UpsertOutcome } from './record-store';

interface Row {
  kind: SyncKind;
  id: string;
  rev: number;
  updated_at: string;
  deleted_at: string | null;
  data: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
  kind        TEXT    NOT NULL,
  id          TEXT    NOT NULL,
  rev         INTEGER NOT NULL,
  updated_at  TEXT    NOT NULL,
  deleted_at  TEXT,
  client_id   TEXT    NOT NULL,
  received_at TEXT    NOT NULL,
  data        TEXT    NOT NULL,
  PRIMARY KEY (kind, id)
) STRICT;
CREATE INDEX IF NOT EXISTS records_kind_updated ON records (kind, updated_at);
`;

/** SQLite driver built on Node's bundled `node:sqlite`, so there is no native add-on to compile. */
export class SqliteRecordStore implements RecordStore {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    if (path !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec(SCHEMA);
  }

  async upsertMany(records: readonly ParsedRecord[], clientId: string): Promise<UpsertOutcome[]> {
    const upsert = this.db.prepare(`
      INSERT INTO records (kind, id, rev, updated_at, deleted_at, client_id, received_at, data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (kind, id) DO UPDATE SET
        rev = excluded.rev,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        client_id = excluded.client_id,
        received_at = excluded.received_at,
        data = excluded.data
      WHERE excluded.rev > records.rev
    `);
    const receivedAt = new Date().toISOString();
    const outcomes: UpsertOutcome[] = [];

    this.db.exec('BEGIN');
    try {
      for (const record of records) {
        const { changes } = upsert.run(
          record.kind,
          record.id,
          record.rev,
          record.data.updatedAt,
          record.data.deletedAt ?? null,
          clientId,
          receivedAt,
          JSON.stringify(record.data),
        );
        outcomes.push({ kind: record.kind, id: record.id, rev: record.rev, applied: Number(changes) > 0 });
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return outcomes;
  }

  async list(kind: SyncKind, options: { includeDeleted?: boolean } = {}): Promise<StoredRecord[]> {
    const sql = `SELECT kind, id, rev, updated_at, deleted_at, data FROM records
      WHERE kind = ? ${options.includeDeleted ? '' : 'AND deleted_at IS NULL'} ORDER BY updated_at, id`;
    const rows = this.db.prepare(sql).all(kind) as unknown as Row[];
    return rows.map((row) => ({
      kind: row.kind,
      id: row.id,
      rev: row.rev,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      data: JSON.parse(row.data) as unknown,
    }));
  }

  async stats(): Promise<StoreStats> {
    const count = (kind: SyncKind) =>
      Number((this.db.prepare('SELECT COUNT(*) AS n FROM records WHERE kind = ? AND deleted_at IS NULL').get(kind) as { n: number }).n);
    const last = this.db.prepare('SELECT MAX(received_at) AS last FROM records').get() as { last: string | null };
    return { movements: count('movement'), recurring: count('recurring'), lastReceivedAt: last.last };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
