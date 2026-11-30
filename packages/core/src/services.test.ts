import { describe, expect, it } from 'vitest';
import { createInMemoryStorage } from './memory-storage';
import { applyFilter, groupByDay, knownValues } from './query';
import { DomainError, MovementService, RecurringService } from './services';
import { testContext } from './test-utils';

function setup(at?: Parameters<typeof testContext>[0]) {
  const storage = createInMemoryStorage();
  const ctx = testContext(at);
  return { storage, ctx, movements: new MovementService(storage, ctx), recurring: new RecurringService(storage, ctx) };
}

describe('MovementService', () => {
  it('needs only an amount: no category, tag or payment method is imposed', async () => {
    const { movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 450, currency: 'EUR' });
    expect(m).toMatchObject({ occurredOn: '2026-03-15', source: 'realtime', rev: 1, syncState: 'pending', tags: [], attributes: {} });
    expect(m.category).toBeUndefined();
  });

  it('marks entries for another date as deferred and keeps the chosen day', async () => {
    const { movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 1000, currency: 'EUR', occurredOn: '2026-03-01' });
    expect(m).toMatchObject({ occurredOn: '2026-03-01', source: 'deferred' });
  });

  it('accepts free-form categories, tags and attributes, de-duplicating tags', async () => {
    const { movements } = setup();
    const m = await movements.create({
      type: 'expense',
      amountMinor: 1,
      currency: 'EUR',
      category: 'Cat food 🐱',
      tags: ['Gift', 'gift', ' trip '],
      attributes: { shop: 'Corner', rating: 4, shared: true },
    });
    expect(m.category).toBe('Cat food 🐱');
    expect(m.tags).toEqual(['Gift', 'trip']);
    expect(m.attributes).toEqual({ shop: 'Corner', rating: 4, shared: true });
  });

  it('rejects invalid amounts and dates', async () => {
    const { movements } = setup();
    await expect(movements.create({ type: 'expense', amountMinor: 0, currency: 'EUR' })).rejects.toThrow();
    await expect(movements.create({ type: 'expense', amountMinor: 1.5, currency: 'EUR' })).rejects.toThrow();
    await expect(movements.create({ type: 'expense', amountMinor: 5, currency: 'EUR', occurredOn: '2026-02-30' })).rejects.toThrow();
  });

  it('bumps the revision on update, can clear optional fields and never loses required ones', async () => {
    const { movements } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 500, currency: 'EUR', category: 'Food', note: 'lunch' });
    const updated = await movements.update(m.id, { amountMinor: 700, category: undefined, occurredOn: undefined });
    expect(updated).toMatchObject({ rev: 2, amountMinor: 700, occurredOn: '2026-03-15', note: 'lunch', syncState: 'pending' });
    expect(updated.category).toBeUndefined();
  });

  it('deletes with a tombstone that bumps the revision, and restores it', async () => {
    const { movements, storage } = setup();
    const m = await movements.create({ type: 'expense', amountMinor: 500, currency: 'EUR' });
    await storage.movements.markSynced([{ id: m.id, rev: 1 }]);

    await movements.remove(m.id);
    expect(await movements.list()).toHaveLength(0);
    const tomb = await storage.movements.get(m.id);
    expect(tomb).toMatchObject({ rev: 2, syncState: 'pending' });
    expect(tomb?.deletedAt).toBeDefined();

    await movements.restore(m.id);
    expect(await movements.list()).toHaveLength(1);
    await expect(movements.update('missing', { amountMinor: 1 })).rejects.toBeInstanceOf(DomainError);
  });
});

describe('queries', () => {
  it('filters dynamically on any attribute, combined with AND', async () => {
    const { movements } = setup();
    await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR', category: 'Food', tags: ['work'], paymentMethod: 'Card', note: 'Sandwich' });
    await movements.create({ type: 'expense', amountMinor: 200, currency: 'EUR', category: 'food', tags: ['home'] });
    await movements.create({ type: 'income', amountMinor: 900, currency: 'EUR' });
    const all = await movements.list();

    expect(applyFilter(all, { category: 'FOOD' })).toHaveLength(2);
    expect(applyFilter(all, { category: 'food', tag: 'WORK' })).toHaveLength(1);
    expect(applyFilter(all, { category: null })).toHaveLength(1);
    expect(applyFilter(all, { text: 'sandw' })).toHaveLength(1);
    expect(applyFilter(all, { type: 'income' })).toHaveLength(1);
    expect(applyFilter(all, { paymentMethod: 'card' })).toHaveLength(1);
  });

  it('groups by day and suggests already used values without restricting', async () => {
    const { movements } = setup();
    await movements.create({ type: 'expense', amountMinor: 100, currency: 'EUR', category: 'Food', occurredOn: '2026-03-10' });
    await movements.create({ type: 'expense', amountMinor: 300, currency: 'EUR', category: 'Food', occurredOn: '2026-03-10' });
    await movements.create({ type: 'income', amountMinor: 50, currency: 'EUR', category: 'Gifts', occurredOn: '2026-03-11' });
    const all = await movements.list();
    const groups = groupByDay(all);
    expect(groups.map((g) => [g.date, g.expense, g.income])).toEqual([
      ['2026-03-11', 0, 50],
      ['2026-03-10', 400, 0],
    ]);
    expect(knownValues(all).categories).toEqual(['Food', 'Gifts']);
  });
});

describe('RecurringService', () => {
  const rule = {
    title: 'Netflix',
    type: 'expense' as const,
    amountMinor: 1299,
    currency: 'EUR',
    frequency: 'monthly' as const,
    startDate: '2026-01-20',
  };

  it('auto rules catch up on every missed occurrence, idempotently', async () => {
    const { recurring, movements, ctx } = setup([2026, 3, 25]);
    await recurring.create({ ...rule, mode: 'auto' });

    const first = await recurring.generateDue();
    expect(first.map((m) => m.occurredOn)).toEqual(['2026-01-20', '2026-02-20', '2026-03-20']);
    expect(first[0]).toMatchObject({ source: 'recurring', amountMinor: 1299, note: 'Netflix' });
    expect(await recurring.generateDue()).toEqual([]);

    ctx.setNow(new Date(2026, 3, 21, 9));
    expect((await recurring.generateDue()).map((m) => m.occurredOn)).toEqual(['2026-04-20']);
    expect(await movements.list()).toHaveLength(4);
  });

  it('does not resurrect an occurrence whose movement the user deleted', async () => {
    const { recurring, movements } = setup([2026, 3, 25]);
    await recurring.create({ ...rule, mode: 'auto' });
    const [first] = await recurring.generateDue();
    await movements.remove(first!.id);
    expect(await recurring.generateDue()).toEqual([]);
  });

  it('confirm rules queue occurrences and wait for the user', async () => {
    const { recurring, movements } = setup([2026, 3, 25]);
    const created = await recurring.create({ ...rule, mode: 'confirm' });
    expect(await recurring.generateDue()).toEqual([]);

    const queue = await recurring.pendingConfirmations();
    expect(queue.map((q) => q.date)).toEqual(['2026-01-20', '2026-02-20', '2026-03-20']);

    const confirmed = await recurring.confirm(created.id, '2026-03-20', { amountMinor: 1499 });
    expect(confirmed).toMatchObject({ amountMinor: 1499, source: 'recurring', recurringId: created.id });
    expect((await recurring.confirm(created.id, '2026-03-20')).id).toBe(confirmed.id);

    await recurring.skip(created.id, '2026-01-20');
    expect((await recurring.pendingConfirmations()).map((q) => q.date)).toEqual(['2026-02-20']);
    expect(await movements.list()).toHaveLength(1);
  });

  it('rejects dates that are not occurrences and respects end dates and deactivation', async () => {
    const { recurring } = setup([2026, 3, 25]);
    const created = await recurring.create({ ...rule, mode: 'confirm', endDate: '2026-02-28' });
    await expect(recurring.confirm(created.id, '2026-01-21')).rejects.toBeInstanceOf(DomainError);
    expect((await recurring.pendingConfirmations()).map((q) => q.date)).toEqual(['2026-01-20', '2026-02-20']);

    await recurring.update(created.id, { active: false });
    expect(await recurring.pendingConfirmations()).toEqual([]);
    await expect(recurring.create({ ...rule, endDate: '2025-01-01' })).rejects.toBeInstanceOf(DomainError);
  });
});
