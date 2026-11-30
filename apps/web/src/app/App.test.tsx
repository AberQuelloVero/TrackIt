import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MovementService,
  RecurringService,
  createInMemoryStorage,
  defaultSettings,
  type ServiceContext,
  type Settings,
  type TrackItStorage,
} from '@trackit/core';
import { App } from './App';
import { AppProvider } from './AppProvider';

function clock(): ServiceContext {
  let counter = 0;
  return { now: () => new Date(2026, 2, 15, 10), newId: () => `id-${++counter}` };
}

interface SetupOptions {
  settings?: Partial<Settings>;
  seed?(storage: TrackItStorage, ctx: ServiceContext): Promise<void>;
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
}

async function setup({ settings, seed, fetchImpl }: SetupOptions = {}) {
  const storage = createInMemoryStorage();
  const ctx = clock();
  await storage.settings.set({ ...defaultSettings('en'), ...settings });
  await seed?.(storage, ctx);
  const user = userEvent.setup();
  render(
    <AppProvider storage={storage} ctx={ctx} {...(fetchImpl ? { fetchImpl } : {})}>
      <App />
    </AppProvider>,
  );
  await screen.findByRole('navigation');
  return { storage, user };
}

afterEach(() => {
  window.location.hash = '';
});

describe('TrackIt app', () => {
  it('shows a friendly empty state first, then a quick-added movement with its totals', async () => {
    const { user } = await setup();
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add movement' }));
    const dialog = await screen.findByRole('dialog', { name: 'New movement' });
    await user.type(within(dialog).getByLabelText(/^Amount/), '12,50');
    await user.type(within(dialog).getByLabelText(/^Category/), 'Groceries');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Groceries')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByText('€12.50').length).toBeGreaterThan(0);
  });

  it('refuses an empty amount but never requires a category', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Add movement' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Enter an amount greater than zero.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/^Amount/), '3');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('No category')).toBeInTheDocument();
  });

  it('drills down from the year to a month and filters by free text', async () => {
    const { user } = await setup({
      seed: async (storage, ctx) => {
        const movements = new MovementService(storage, ctx);
        await movements.create({ type: 'expense', amountMinor: 70000, currency: 'EUR', occurredOn: '2026-02-03', category: 'Rent' });
        await movements.create({ type: 'expense', amountMinor: 450, currency: 'EUR', occurredOn: '2026-02-04', category: 'Coffee' });
      },
    });

    await user.click(screen.getByRole('radio', { name: 'Year' }));
    await user.click(await screen.findByRole('button', { name: /February.*2 movements/ }));
    expect(await screen.findByText('February 2026')).toBeInTheDocument();
    expect(screen.getByText('Rent')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'coff');
    expect(screen.queryByText('Rent')).not.toBeInTheDocument();
    expect(screen.getByText('Coffee')).toBeInTheDocument();
  });

  it('lets the user confirm a recurring occurrence from the queue', async () => {
    const { user, storage } = await setup({
      seed: async (store, ctx) => {
        await new RecurringService(store, ctx).create({
          title: 'Streaming',
          type: 'expense',
          amountMinor: 999,
          currency: 'EUR',
          frequency: 'monthly',
          startDate: '2026-03-01',
          mode: 'confirm',
        });
      },
    });

    window.location.hash = '#/recurring';
    await user.click(await screen.findByRole('button', { name: /^Confirm/ }));
    expect(await screen.findByText('Nothing waiting for confirmation.')).toBeInTheDocument();
    const saved = await storage.movements.getAll();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ source: 'recurring', recurringId: 'id-1', occurredOn: '2026-03-01' });
  });

  it('switches language and remembers it', async () => {
    const { user, storage } = await setup();
    window.location.hash = '#/settings';
    await user.click(await screen.findByRole('radio', { name: 'Italiano' }));
    expect(await screen.findByRole('heading', { name: 'Impostazioni' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('it');
    expect((await storage.settings.get())?.language).toBe('it');
  });

  it('pushes pending records to the cloud when asked and marks them as synced', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const { records } = JSON.parse(String(init?.body)) as { records: { kind: string; id: string; rev: number }[] };
      const acked = records.map(({ kind, id, rev }) => ({ kind, id, rev }));
      return new Response(JSON.stringify({ acked, rejected: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const { user, storage } = await setup({
      fetchImpl,
      seed: async (store, ctx) => {
        await new MovementService(store, ctx).create({ type: 'expense', amountMinor: 500, currency: 'EUR', category: 'Bus' });
      },
    });
    expect(await storage.movements.listPending()).toHaveLength(1);

    window.location.hash = '#/settings';
    await user.click(await screen.findByRole('checkbox', { name: 'Back up to the cloud' }));
    await user.type(screen.getByLabelText('Server address'), 'https://sync.example.org/');
    await user.type(screen.getByLabelText(/^Access token/), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    expect(await screen.findByText('Everything is up to date.')).toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://sync.example.org/api/v1/sync/push',
      expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer secret' }) }),
    );
    expect(await storage.movements.listPending()).toHaveLength(0);
    expect((await storage.settings.get())?.lastSyncAt).toBeDefined();
  });
});
