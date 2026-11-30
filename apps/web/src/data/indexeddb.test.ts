import { describe, expect, it } from 'vitest';
import { MovementService, defaultSettings, type ServiceContext } from '@trackit/core';
import { createIndexedDbStorage } from './indexeddb';

let counter = 0;
const ctx: ServiceContext = { now: () => new Date(2026, 2, 15, 10), newId: () => `id-${++counter}` };
const freshStorage = () => createIndexedDbStorage(`trackit-test-${++counter}`);

describe('IndexedDB driver', () => {
  it('stores movements and hides tombstones unless asked', async () => {
    const storage = freshStorage();
    const service = new MovementService(storage, ctx);
    const kept = await service.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    const removed = await service.create({ type: 'expense', amountMinor: 200, currency: 'EUR' });
    await service.remove(removed.id);

    expect((await storage.movements.getAll()).map((m) => m.id)).toEqual([kept.id]);
    expect(await storage.movements.getAll({ includeDeleted: true })).toHaveLength(2);
    expect(await storage.movements.listPending()).toHaveLength(2);
  });

  it('only marks a record as synced if it is still at the acknowledged revision', async () => {
    const storage = freshStorage();
    const service = new MovementService(storage, ctx);
    const movement = await service.create({ type: 'expense', amountMinor: 100, currency: 'EUR' });
    await service.update(movement.id, { amountMinor: 150 }); // edited while a push of rev 1 was in flight

    await storage.movements.markSynced([{ id: movement.id, rev: 1 }]);
    expect((await storage.movements.get(movement.id))?.syncState).toBe('pending');

    await storage.movements.markSynced([{ id: movement.id, rev: 2 }]);
    expect((await storage.movements.get(movement.id))?.syncState).toBe('synced');
    expect(await storage.movements.listPending()).toHaveLength(0);
  });

  it('persists settings', async () => {
    const storage = freshStorage();
    expect(await storage.settings.get()).toBeUndefined();
    await storage.settings.set({ ...defaultSettings('it'), currency: 'USD' });
    expect(await storage.settings.get()).toMatchObject({ language: 'it', currency: 'USD' });
  });
});
