# Synchronisation

[Italiano](../it/sync.md) · [Documentation index](../../README.md#documentation)

## Principles

- **Local first.** Local storage is the source of truth in v1; the app never needs the server.
- **Optional.** Sync is off by default. Enable *Back up to the cloud* in Settings and give a server address (and token).
- **One-way in v1.** Records flow local → cloud. The data model already has what bidirectional sync needs.
- **Decoupled.** The sync engine talks to a `SyncRemote` interface, not to HTTP. The server stores through a `RecordStore` interface, not directly to SQLite.

## Record state

| Field | Meaning |
| --- | --- |
| `rev` | Monotonic revision. Starts at 1, +1 for every change, including deletion. |
| `syncState` | `pending` (latest `rev` not acknowledged yet) or `synced`. Local only, never sent. |
| `deletedAt` | Tombstone, so that deletions reach the server too. |

## Push protocol

1. The engine reads every `pending` record (movements and recurring rules, tombstones included).
2. It sends them in batches (default 100, server max 500) to `POST /api/v1/sync/push`:

   ```json
   { "clientId": "…", "records": [ { "kind": "movement", "id": "…", "rev": 3, "data": { … } } ] }
   ```
3. The server validates **each record** with the shared Zod schemas. Invalid ones are listed in `rejected` with a reason and do not fail the batch. Valid ones are upserted **only if `rev` is greater than what it stores** (older or duplicate pushes are harmless) and returned in `acked`.
4. For each acknowledged `{ kind, id, rev }` the client sets `syncState = 'synced'` **only if the record is still at that `rev`**. A record edited while the push was in flight stays `pending` and goes out in the next run.

Properties: **idempotent** (retrying is always safe), **resumable** (a failure keeps the remaining records pending) and **ordered per record** (by `rev`).

## When sync runs

- Manually with **Sync now**.
- Automatically ~1.5 s after a change when cloud is enabled (debounced), and again when the browser fires `online`.
- Concurrent triggers share a single in-flight run.

Settings shows pending records, the last successful sync and the last error. Records the server rejects stay `pending` and are reported in the result (fix the data, then sync again).

## Server

`apps/server` stores records in SQLite (one `records` table keyed by `kind + id`, with the validated JSON in `data`). See [configuration.md](configuration.md) for options. Optional bearer-token authentication protects every route except `/health`.

> **HTTPS.** Browsers (and the Android WebView, which uses the `https` scheme) block calls from a secure page to a plain `http://` server (mixed content), except `http://localhost`. Put the server behind HTTPS (reverse proxy) for real use.

## Towards bidirectional sync

What is already in place: per-record `rev`, tombstones and `GET /movements`, `GET /recurring`. What would be added: a `pull` call returning records changed since a cursor, a conflict policy (e.g. highest `rev` wins, then `updatedAt`), and a remote `Repository` driver — all behind the existing interfaces.
