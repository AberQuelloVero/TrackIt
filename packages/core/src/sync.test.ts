import { describe, expect, it } from 'vitest';
import { createInMemoryStorage } from './memory-storage';
import { MovementService, RecurringService } from './services';
import { PushRequestSchema, SyncEngine, parsePushRecord, type PushRequest, type PushResponse, type SyncRemote } from './sync';
import { testContext, movement } from './test-utils';

function setup() {
  const storage = createInMemoryStorage();
  const ctx = testContext();
  return { storage, ctx, movements: new MovementService(storage, ctx), recurring: new RecurringService(storage, ctx) };
}

class FakeRemote implements SyncRemote {
  requests: PushRequest[] = [];
  rejectIds = new Set<string>();
  failWith: Error | undefined;
  beforeAck: (() => Promise<void>) | undefined;

  async push(request: PushRequest): Promise<PushResponse> {
    this.requests.push(request);
    if (this.failWith) throw this.failWith;
    await this.beforeAck?.();
    return {
      acked: request.records.filter((r) => !this.rejectIds.has(r.id)).map(({ kind, id, rev }) => ({ kind, id, rev })),
      rejected: request.records.filter((r) => this.rejectIds.has(r.id)).map(({ kind, id }) => ({ kind, id, reason: 'nope' })),
    };
  }
}

const engineFor = (storage: ReturnType<typeof setup>['storage'], remote: SyncRemote, batchSize?: number) =>
  new SyncEngine(storage, remote, { clientId: 'device-1', ...(batchSize ? { batchSize } : {}) });

describe('SyncEngine', () => {
  it('pushes pending records, marks them synced and does nothing on the next run', async () => {
    const { storage, movements, recurring } = setup();
    await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    await recurring.create({ title: 'Gym', type: 'expense', amountMinor: 3000, currency: 'EUR', frequency: 'monthly', startDate: '2026-01-01' });
    const remote = new FakeRemote();
    const engine = engineFor(storage, remote);

    expect(await engine.pendingCount()).toBe(2);
    expect(await engine.run()).toMatchObject({ attempted: 2, acked: 2, remaining: 0 });
    expect((await storage.movements.getAll())[0]!.syncState).toBe('synced');
    expect(remote.requests[0]!.records.map((r) => r.kind).sort()).toEqual(['movement', 'recurring']);
    expect(JSON.stringify(remote.requests[0])).not.toContain('syncState');

    expect(await engine.run()).toMatchObject({ attempted: 0, acked: 0, remaining: 0 });
    expect(remote.requests).toHaveLength(1);
  });

  it('keeps a record pending when it is edited while the push is in flight', async () => {
    const { storage, movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const remote = new FakeRemote();
    remote.beforeAck = async () => {
      await movements.update(m.id, { amountMinor: 250 });
    };

    const result = await engineFor(storage, remote).run();
    expect(result).toMatchObject({ acked: 1, remaining: 1 });
    expect(await storage.movements.get(m.id)).toMatchObject({ rev: 2, syncState: 'pending' });

    remote.beforeAck = undefined;
    expect(await engineFor(storage, remote).run()).toMatchObject({ acked: 1, remaining: 0 });
    expect(remote.requests[1]!.records[0]!.rev).toBe(2);
  });

  it('synchronises deletions as tombstones', async () => {
    const { storage, movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const remote = new FakeRemote();
    await engineFor(storage, remote).run();
    await movements.remove(m.id);

    const result = await engineFor(storage, remote).run();
    expect(result.acked).toBe(1);
    expect((remote.requests[1]!.records[0]!.data as { deletedAt?: string }).deletedAt).toBeDefined();
  });

  it('reports rejected records and leaves them pending', async () => {
    const { storage, movements } = setup();
    const bad = await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    await movements.create({ type: 'expense', amountMinor: 200, currency: 'EUR' });
    const remote = new FakeRemote();
    remote.rejectIds.add(bad.id);

    const result = await engineFor(storage, remote).run();
    expect(result).toMatchObject({ acked: 1, remaining: 1 });
    expect(result.rejected).toEqual([{ kind: 'movement', id: bad.id, reason: 'nope' }]);
  });

  it('survives a network failure with everything still pending', async () => {
    const { storage, movements } = setup();
    await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const remote = new FakeRemote();
    remote.failWith = new Error('offline');

    expect(await engineFor(storage, remote).run()).toMatchObject({ acked: 0, remaining: 1, error: 'offline' });
    remote.failWith = undefined;
    expect(await engineFor(storage, remote).run()).toMatchObject({ acked: 1, remaining: 0 });
  });

  it('splits work in batches and keeps the acknowledged ones when a later batch fails', async () => {
    const { storage, movements } = setup();
    for (let i = 1; i <= 5; i++) await movements.create({ type: 'expense', amountMinor: i, currency: 'EUR' });
    const remote = new FakeRemote();
    const original = remote.push.bind(remote);
    remote.push = async (request) => {
      if (remote.requests.length === 1) throw new Error('boom');
      return original(request);
    };

    const result = await engineFor(storage, remote, 2).run();
    expect(result).toMatchObject({ attempted: 5, acked: 2, remaining: 3, error: 'boom' });
  });

  it('shares one run between concurrent callers and ignores acks it never asked for', async () => {
    const { storage, movements } = setup();
    await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const remote = new FakeRemote();
    const engine = engineFor(storage, remote);
    const [a, b] = await Promise.all([engine.run(), engine.run()]);
    expect(a).toBe(b);
    expect(remote.requests).toHaveLength(1);

    const stranger = movement({ id: 'stranger', occurredOn: '2026-03-01', amountMinor: 5 });
    await storage.movements.put(stranger);
    const liar: SyncRemote = { push: async () => ({ acked: [{ kind: 'movement', id: 'stranger', rev: 99 }], rejected: [] }) };
    const result = await engineFor(storage, liar).run();
    expect(result).toMatchObject({ acked: 0, remaining: 1 });
  });
});

describe('push contract', () => {
  it('validates each record against the shared model', async () => {
    const { movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const { syncState: _s, ...data } = m;

    expect(parsePushRecord({ kind: 'movement', id: m.id, rev: 1, data })).toMatchObject({ ok: true });
    expect(parsePushRecord({ kind: 'movement', id: m.id, rev: 1, data: { ...data, amountMinor: -1 } })).toMatchObject({ ok: false });
    expect(parsePushRecord({ kind: 'movement', id: 'other', rev: 1, data })).toMatchObject({ ok: false });
    expect(parsePushRecord({ kind: 'recurring', id: m.id, rev: 1, data })).toMatchObject({ ok: false });
    expect(PushRequestSchema.safeParse({ clientId: '', records: [] }).success).toBe(false);
  });
});
