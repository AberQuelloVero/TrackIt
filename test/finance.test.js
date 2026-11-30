import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, occurrences, dueOccurrences, summarize, forecast } from '../trackit/web/finance.js';
import { LocalStore, HttpSyncAdapter, markChanged, syncPending } from '../trackit/web/storage.js';

test('monthly and yearly recurrences retain their original day where possible', () => {
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  assert.deepEqual(occurrences({ start: '2024-01-31', interval: 1, unit: 'month' }, '2024-02-01', '2024-04-30'),
    ['2024-02-29', '2024-03-31', '2024-04-30']);
  assert.deepEqual(occurrences({ start: '2024-02-29', end: '2026-03-01', interval: 1, unit: 'year' }, '2025-01-01', '2028-01-01'),
    ['2025-02-28', '2026-02-28']);
});

test('due occurrences exclude recorded and deliberately removed entries', () => {
  const rule = { id: 'r', start: '2024-01-01', interval: 1, unit: 'month', skippedDates: ['2024-02-01'] };
  assert.deepEqual(dueOccurrences([rule], [{ recurrenceId: 'r', date: '2024-01-01' }], '2024-03-01').map(x => x.date), ['2024-03-01']);
});

test('statistics accept arbitrary categories and distinguish recurring expenses', () => {
  const result = summarize([
    { type: 'expense', amount: 300, category: '__proto__', recurrenceId: 'r' },
    { type: 'expense', amount: 200 }, { type: 'income', amount: 1000 }
  ]);
  assert.equal(result.categories.__proto__, 300);
  assert.equal(result.categories['Senza categoria'], 200);
  assert.equal(result.recurring, 300);
  assert.equal(result.balance, 500);
});

test('forecast avoids double counting recorded and skipped occurrences', () => {
  const rules = [{ id: 'r', start: '2024-01-15', interval: 1, unit: 'month', type: 'expense', amount: 500, skippedDates: ['2024-03-15'] }];
  const transactions = [{ date: '2024-01-10', type: 'expense', amount: 1000 }, { date: '2024-02-15', type: 'expense', amount: 500, recurrenceId: 'r' }];
  assert.deepEqual(forecast(transactions, rules, '2024-02-01', 2).map(p => p.expense), [1500, 1000]);
});

function memoryStore() {
  let value = null;
  return new LocalStore({ getItem: () => value, setItem: (_, v) => { value = v; } });
}

test('sync keeps pending changes on failure and does not acknowledge concurrent edits', async () => {
  const store = memoryStore();
  const record = markChanged({ id: 'a', amount: 100 });
  store.save({ transactions: [record], rules: [], deleted: [], syncUrl: '' });
  await assert.rejects(syncPending(store, { push: async () => { throw Error('offline'); } }));
  assert.equal(store.load().transactions[0].syncState, 'pending');
  await syncPending(store, { push: async () => {
    const data = store.load();
    data.transactions[0] = markChanged({ ...data.transactions[0], amount: 200 });
    store.save(data);
  } });
  assert.equal(store.load().transactions[0].syncState, 'pending');
});

test('sync acknowledges records and tombstones only after a successful push', async () => {
  const store = memoryStore();
  store.save({ transactions: [markChanged({ id: 'a' })], rules: [], deleted: [markChanged({ id: 'b', collection: 'rules' })] });
  let payload;
  assert.equal(await syncPending(store, { push: async p => { payload = p; } }), 2);
  assert.equal(payload.deleted[0].id, 'b');
  assert.equal(store.load().transactions[0].syncState, 'synced');
  assert.equal(store.load().deleted.length, 0);
  assert.throws(() => new HttpSyncAdapter('http://example.com'), /HTTPS/);
});
