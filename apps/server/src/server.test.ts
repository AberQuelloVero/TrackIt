import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MovementService,
  createInMemoryStorage,
  toMovementData,
  type Movement,
  type PushRequest,
  type PushResponse,
} from '@trackit/core';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import { SqliteRecordStore } from './store/sqlite-store';

const apps: ReturnType<typeof buildApp>[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function start(options: { authToken?: string; path?: string } = {}) {
  const app = buildApp({ store: new SqliteRecordStore(options.path ?? ':memory:'), authToken: options.authToken });
  apps.push(app);
  return app;
}

async function sampleMovement(overrides: Partial<Movement> = {}): Promise<Movement> {
  const service = new MovementService(createInMemoryStorage());
  const created = await service.create({ type: 'expense', amountMinor: 1250, currency: 'EUR', category: 'Food', tags: ['lunch'] });
  return { ...created, ...overrides };
}

const record = (m: Movement): PushRequest['records'][number] => ({ kind: 'movement', id: m.id, rev: m.rev, data: toMovementData(m) });
const push = (app: ReturnType<typeof buildApp>, records: PushRequest['records'], headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/api/v1/sync/push', headers, payload: { clientId: 'device-1', records } });

describe('sync push', () => {
  it('stores pushed movements and acknowledges their revision', async () => {
    const app = start();
    const m = await sampleMovement();

    const res = await push(app, [record(m)]);
    expect(res.statusCode).toBe(200);
    expect(res.json<PushResponse>()).toEqual({ acked: [{ kind: 'movement', id: m.id, rev: 1 }], rejected: [] });

    const list = await app.inject({ method: 'GET', url: '/api/v1/movements' });
    expect(list.json().records).toHaveLength(1);
    expect(list.json().records[0]).toMatchObject({ id: m.id, rev: 1, data: { amountMinor: 1250, category: 'Food', tags: ['lunch'] } });
    expect((await app.inject({ method: 'GET', url: '/api/v1/sync/status' })).json()).toMatchObject({ movements: 1, recurring: 0 });
  });

  it('is idempotent and never lets an older revision overwrite a newer one', async () => {
    const app = start();
    const v1 = await sampleMovement();
    const v2 = { ...v1, rev: 2, amountMinor: 9999, updatedAt: '2026-03-16T10:00:00.000Z' };

    await push(app, [record(v1)]);
    await push(app, [record(v1)]);
    await push(app, [record(v2)]);
    const stale = await push(app, [record(v1)]);
    expect(stale.json<PushResponse>().acked).toEqual([{ kind: 'movement', id: v1.id, rev: 1 }]);

    const records = (await app.inject({ method: 'GET', url: '/api/v1/movements' })).json().records;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ rev: 2, data: { amountMinor: 9999 } });
  });

  it('stores deletions as tombstones that are hidden unless requested', async () => {
    const app = start();
    const m = await sampleMovement();
    await push(app, [record(m)]);
    await push(app, [record({ ...m, rev: 2, deletedAt: '2026-03-16T10:00:00.000Z', updatedAt: '2026-03-16T10:00:00.000Z' })]);

    expect((await app.inject({ method: 'GET', url: '/api/v1/movements' })).json().records).toHaveLength(0);
    const all = (await app.inject({ method: 'GET', url: '/api/v1/movements?includeDeleted=true' })).json().records;
    expect(all).toHaveLength(1);
    expect(all[0].deletedAt).toBe('2026-03-16T10:00:00.000Z');
  });

  it('rejects invalid records individually without failing the batch', async () => {
    const app = start();
    const good = await sampleMovement();
    const bad = await sampleMovement();
    const res = await push(app, [record(good), { ...record(bad), data: { ...toMovementData(bad), amountMinor: -5 } }]);

    const body = res.json<PushResponse>();
    expect(body.acked.map((a) => a.id)).toEqual([good.id]);
    expect(body.rejected).toHaveLength(1);
    expect(body.rejected[0]).toMatchObject({ id: bad.id });
  });

  it('answers 400 to a malformed request', async () => {
    const app = start();
    const res = await app.inject({ method: 'POST', url: '/api/v1/sync/push', payload: { records: 'nope' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('keeps data across restarts when backed by a file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trackit-'));
    dirs.push(dir);
    const path = join(dir, 'nested', 'db.sqlite');
    const m = await sampleMovement();

    const first = start({ path });
    await push(first, [record(m)]);
    await first.close();
    apps.length = 0;

    const second = start({ path });
    expect((await second.inject({ method: 'GET', url: '/api/v1/movements' })).json().records).toHaveLength(1);
  });
});

describe('authentication and CORS', () => {
  it('requires the bearer token on the API but not on health', async () => {
    const app = start({ authToken: 's3cret' });
    const m = await sampleMovement();

    expect((await app.inject({ method: 'GET', url: '/api/v1/health' })).json()).toMatchObject({ status: 'ok', authRequired: true });
    expect((await push(app, [record(m)])).statusCode).toBe(401);
    expect((await push(app, [record(m)], { authorization: 'Bearer wrong' })).statusCode).toBe(401);
    expect((await push(app, [record(m)], { authorization: 'Bearer s3cret' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/movements' })).statusCode).toBe(401);
  });

  it('answers CORS preflight requests for the browser client', async () => {
    const app = start({ authToken: 'x' });
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/sync/push',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBeDefined();
  });
});

describe('loadConfig', () => {
  it('applies defaults and parses overrides', () => {
    expect(loadConfig({})).toMatchObject({ host: '127.0.0.1', port: 8787, authToken: undefined, corsOrigins: ['*'], logLevel: 'info' });
    expect(loadConfig({ TRACKIT_PORT: '9000', TRACKIT_AUTH_TOKEN: ' tok ', TRACKIT_CORS_ORIGINS: 'http://a.test, http://b.test', TRACKIT_DB_PATH: ':memory:' })).toMatchObject({
      port: 9000,
      authToken: 'tok',
      corsOrigins: ['http://a.test', 'http://b.test'],
      dbPath: ':memory:',
    });
  });

  it('rejects invalid values', () => {
    expect(() => loadConfig({ TRACKIT_PORT: 'abc' })).toThrow(/TRACKIT_PORT/);
    expect(() => loadConfig({ TRACKIT_LOG_LEVEL: 'loud' })).toThrow(/TRACKIT_LOG_LEVEL/);
  });
});
