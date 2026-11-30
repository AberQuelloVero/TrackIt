# Architecture

[Italiano](../it/architecture.md) · [Documentation index](../../README.md#documentation)

TrackIt is a **local-first** personal finance tracker. The app works entirely on the device; the cloud is an optional extra that mirrors the local data.

## Repository layout

```
packages/core   @trackit/core    Domain logic shared by client and server (no I/O)
apps/web        @trackit/web     Mobile-first PWA (React + Vite), IndexedDB storage
apps/server     @trackit/server  Optional cloud API (Fastify + SQLite)
scripts/                         Icon generator, "no CDN" guard, CI flag reader
build.config.json                CI flag (buildExecutable)
.github/workflows/ci.yml         Checks and conditional APK packaging
```

## Layers

```
┌────────────────────────────── apps/web ──────────────────────────────┐
│  features (journal · editor · recurring · stats · forecast · settings) │
│  AppProvider  ── orchestrates services, sync and UI state              │
│  data/indexeddb.ts (storage driver)   data/http-remote.ts (sync remote)│
└───────────────┬───────────────────────────────────┬────────────────────┘
                │ uses                              │ implements
┌───────────────▼──────────── packages/core ────────▼────────────────────┐
│ model · query · recurrence · stats · forecast · services · sync        │
│ storage (interfaces: Repository, TrackItStorage, SyncRemote)           │
└───────────────▲─────────────────────────────────────────────────────────┘
                │ validates pushed records with the same schemas
┌───────────────┴──────────── apps/server ───────────────────────────────┐
│ Fastify routes /api/v1 · optional bearer auth · SQLite store            │
└─────────────────────────────────────────────────────────────────────────┘
```

Rules that keep the structure maintainable:

- **`@trackit/core` does no I/O.** Time and ids come from an injected `ServiceContext` (`now()`, `newId()`), so every rule is deterministic and unit-testable.
- **The UI never talks to a database directly.** It uses services, which use the `TrackItStorage` interfaces. IndexedDB is one driver; the in-memory driver used by tests is another.
- **One schema, both sides.** The Zod schemas in `model.ts` validate user input, stored data and records pushed to the server.
- **Money is an integer in minor units** (cents). Dates are `YYYY-MM-DD` strings, so there are no time-zone surprises.

## Data flows

**Adding a movement** (real-time or deferred): editor → `MovementService.create` → validation → `storage.movements.put` with `rev = 1`, `syncState = 'pending'` → UI refresh. If cloud is enabled, a debounced sync is scheduled.

**Recurring rules**: at start-up (and whenever a rule is saved) `RecurringService.generateDue()` creates movements for `auto` rules and lists `confirm` rules in a queue. Generated movements have the deterministic id `rec:<ruleId>:<date>`, so running the generator twice never duplicates anything.

**Statistics and forecast**: pure functions over the movements of the selected currency; they run in the browser and need no network.

## Local/cloud strategy

| Mode | Behaviour |
| --- | --- |
| Local (default) | Everything is stored in IndexedDB. No network call is ever made. |
| Cloud (optional) | The user enables *Back up to the cloud* in Settings and provides a server address (and token). Pending records are pushed to the server. |

See [sync.md](sync.md) for the protocol. v1 is **one-way (local → cloud)**; each record already carries a revision and a sync state, so bidirectional sync can be added without a data migration.

## Extending

- **New metric** → add a pure function in `packages/core/src/stats.ts` and render it in `features/stats`.
- **New storage driver** → implement `TrackItStorage` (and optionally `SyncRemote`) and pass it to `AppProvider` in `main.tsx`.
- **New cloud backend** → implement `SyncRemote`; the sync engine does not know about HTTP.

## Deviation from the original idea

The web app has one storage driver (IndexedDB). A remote *repository* driver (reading from the server) was not implemented because v1 only pushes; `HttpSyncRemote` implements the `SyncRemote` interface instead. The `Repository` interface is ready for such a driver when pull sync is introduced.
