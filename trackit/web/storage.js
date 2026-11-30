const KEY = 'trackit.v1';

export class LocalStore {
  constructor(storage = localStorage) { this.storage = storage; }
  load() {
    const raw = this.storage.getItem(KEY);
    if (!raw) return { transactions: [], rules: [], deleted: [], syncUrl: '' };
    const data = JSON.parse(raw);
    return { transactions: [], rules: [], deleted: [], syncUrl: '', ...data };
  }
  save(data) { this.storage.setItem(KEY, JSON.stringify(data)); }
}

export function markChanged(record) {
  return { ...record, updatedAt: new Date().toISOString(), revision: crypto.randomUUID(), syncState: 'pending' };
}

// Remote adapters receive a snapshot of pending records and acknowledge it only on success.
export class HttpSyncAdapter {
  constructor(url, fetcher = fetch) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname))) {
      throw new Error('Il server di sincronizzazione deve usare HTTPS (o localhost).');
    }
    this.url = parsed.href;
    this.fetcher = fetcher;
  }
  async push(payload) {
    const response = await this.fetcher(this.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(`Sincronizzazione non riuscita (${response.status}).`);
  }
}

export async function syncPending(store, adapter) {
  const snapshot = store.load();
  const pending = {
    transactions: snapshot.transactions.filter(t => t.syncState === 'pending'),
    rules: snapshot.rules.filter(r => r.syncState === 'pending'),
    deleted: snapshot.deleted
  };
  if (!pending.transactions.length && !pending.rules.length && !pending.deleted.length) return 0;
  await adapter.push(pending);
  const current = store.load();
  for (const key of ['transactions', 'rules']) {
    current[key] = current[key].map(record => {
      const sent = pending[key].find(item => item.id === record.id && item.revision === record.revision);
      return sent ? { ...record, syncState: 'synced' } : record;
    });
  }
  current.deleted = current.deleted.filter(item => !pending.deleted.some(sent => sent.id === item.id && sent.revision === item.revision));
  store.save(current);
  return pending.transactions.length + pending.rules.length + pending.deleted.length;
}
