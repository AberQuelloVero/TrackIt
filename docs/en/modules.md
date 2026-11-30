# Modules

[Italiano](../it/modules.md) · [Documentation index](../../README.md#documentation)

## `@trackit/core` (`packages/core/src`)

| Module | Responsibility |
| --- | --- |
| `model.ts` | Zod schemas and types: movements, recurring rules, settings. Soft-schema rules live here. |
| `date.ts` | `YYYY-MM-DD` helpers (add days/months with clamping, ranges, validation). No `Date` time-zone pitfalls. |
| `money.ts` | Integer minor units ⇄ decimal text (`parseAmountToMinor`, `formatAmountInput`) and `formatMoney`. |
| `query.ts` | `applyFilter`, `sortMovements`, grouping by day. All filters are optional and dynamic. |
| `recurrence.ts` | Occurrence generation (`occurrences`, `nextOccurrence`, `dueOccurrences`), deterministic ids. |
| `stats.ts` | Totals, per-category stats, recurring vs one-off split, period averages, comparisons, chart series. |
| `forecast.ts` | Month-by-month projection with an uncertainty band. |
| `storage.ts` | Interfaces: `Repository<T>`, `SettingsRepository`, `TrackItStorage`. |
| `memory-storage.ts` | In-memory implementation used by tests. |
| `services.ts` | `MovementService`, `RecurringService`, settings helpers, `ServiceContext`. |
| `sync.ts` | `SyncEngine`, wire schemas (`PushRequest`/`PushResponse`), `SyncRemote` interface. |

Public API is re-exported from `src/index.ts`. The package is consumed as TypeScript source; there is no separate build step.

### Services at a glance

```ts
const movements = new MovementService(storage, ctx);
await movements.create({ type: 'expense', amountMinor: 1250, currency: 'EUR', category: 'Groceries' });
await movements.update(id, { note: 'with coupon' });
await movements.remove(id);   // tombstone, can be undone with restore(id)

const recurring = new RecurringService(storage, ctx);
await recurring.create({ title: 'Rent', type: 'expense', amountMinor: 70000, currency: 'EUR',
  frequency: 'monthly', startDate: '2026-01-01', mode: 'confirm' });
await recurring.generateDue();            // auto rules → movements
const queue = await recurring.pendingConfirmations();
await recurring.confirm(ruleId, date);    // or recurring.skip(ruleId, date)
```

## `@trackit/web` (`apps/web/src`)

| Path | Responsibility |
| --- | --- |
| `app/` | `AppProvider` (state, services, sync orchestration), hash router, application shell. |
| `data/indexeddb.ts` | IndexedDB driver built on `idb`; indexes on `syncState`. |
| `data/http-remote.ts` | `HttpSyncRemote` — the `SyncRemote` implementation over `fetch`. |
| `features/journal` | Year → Month → Day navigation, filters, movement rows. |
| `features/editor` | Quick-entry sheet (real-time and back-dated entries). |
| `features/recurring` | Rules, confirmation queue, rule editor. |
| `features/stats` | Statistics screen. |
| `features/forecast` | Forecast screen. |
| `features/settings` | Language, currency, theme, cloud and sync. |
| `i18n/` | Typed Italian and English dictionaries; language auto-detected, switchable in Settings. |
| `ui/` | Own SVG icon set, bottom sheets, segmented controls, CSS/HTML charts. **No external assets.** |

Navigation is a hash router (`#/`, `#/stats`, `#/forecast`, `#/recurring`, `#/settings`), which works from static hosting and inside a Capacitor WebView. The layout switches from a bottom bar (phones) to a side rail (≥ 900 px).

## `@trackit/server` (`apps/server/src`)

| Path | Responsibility |
| --- | --- |
| `config.ts` | Environment-driven configuration. |
| `app.ts` | Fastify app and routes (see below). |
| `store/record-store.ts` | Persistence interface used by the routes (another database can implement it). |
| `store/sqlite-store.ts` | SQLite implementation (`node:sqlite`) with revision-aware upserts. |
| `main.ts` | Entry point. |

### HTTP API (`/api/v1`)

| Method & path | Description |
| --- | --- |
| `GET /health` | Public. `{ status, service, apiVersion, authRequired }`. |
| `GET /sync/status` | `{ movements, recurring, lastReceivedAt }`. |
| `POST /sync/push` | Body `{ clientId, records: [{ kind, id, rev, data }] }` (max 500). Responds `{ acked, rejected }`. |
| `GET /movements`, `GET /recurring` | `{ records }`; add `?includeDeleted=true` to include tombstones. |

When `TRACKIT_AUTH_TOKEN` is set, everything except `/health` requires `Authorization: Bearer <token>`.

## Icons and assets

All icons are inline SVG components in `apps/web/src/ui/Icon.tsx`. The PWA PNG icons are generated locally by `scripts/generate-icons.mjs`. `npm run check:no-cdn` guards against external dependencies in sources and in the build output.
