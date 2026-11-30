# Data model (soft schema)

[Italiano](../it/data-model.md) · [Documentation index](../../README.md#documentation)

The guiding idea: **nothing blocks the user from saving a movement.** Only three things are required; everything else is free-form and optional.

## Movement

| Field | Required | Notes |
| --- | --- | --- |
| `type` | ✔ | `expense` or `income` |
| `amountMinor` | ✔ | Positive integer in minor units (`1250` = 12.50). Direction comes from `type`. |
| `currency` | ✔ | ISO-4217 code, 3 capital letters (default `EUR`) |
| `occurredOn` | – | `YYYY-MM-DD`; defaults to today. A past date makes it a *deferred* entry. |
| `category` | – | Free text, up to 200 chars. Categories exist simply because someone typed them. |
| `tags` | – | Free text list, case-insensitive de-duplication |
| `note` | – | Free text |
| `paymentMethod` | – | Free text |
| `attributes` | – | Open `{ key: string \| number \| boolean }` map for anything else |
| `source` | auto | `realtime` (today), `deferred` (back-dated) or `recurring` |
| `recurringId` | auto | Rule that generated the movement |

Bookkeeping fields: `id`, `rev` (monotonic revision), `createdAt`, `updatedAt`, `deletedAt` (tombstone) and the local-only `syncState` (`pending` / `synced`).

The UI builds category, tag and payment-method suggestions from the data that already exists, but accepts any text. Filtering (`applyFilter`) is dynamic: any combination of period, type, category (or "no category"), tag, payment method, source and free text.

### Real-time, deferred and offline entries

- **Real-time**: `occurredOn` is today → `source: realtime`.
- **Deferred**: any other date → `source: deferred`. The amount lands in the right day/month/year views.
- **Offline**: all writes are local; sync happens when a server is reachable. Nothing special is needed.

## Recurring rule

`title`, `type`, `amountMinor`, `currency` plus the optional descriptive fields above, and:

| Field | Meaning |
| --- | --- |
| `frequency` | `daily`, `weekly`, `monthly`, `yearly` |
| `interval` | Every N units (1–366) |
| `startDate`, `endDate?` | Occurrences stay within these dates |
| `mode` | `auto`: movements are created by themselves. `confirm`: occurrences wait in a queue until confirmed or skipped. |
| `active` | Pause a rule without deleting it |
| `skippedDates` | Occurrences the user dismissed |

Monthly and yearly rules stay **anchored to the start day** and clamp on short months (31 Jan → 28/29 Feb → 31 Mar). A generated movement has the id `rec:<ruleId>:<date>`, which makes generation idempotent; deleted occurrences are never recreated.

## Settings

`language` (`it`/`en`), `currency`, `theme` (`system`/`light`/`dark`), `cloud` (`enabled`, `serverUrl`, `token`), `lastSyncAt`, `lastSyncError`. Settings are stored locally only and are not synchronised.

## Deletion

Deleting sets `deletedAt` (a tombstone) and bumps `rev`, so that the deletion itself can be synchronised. Lists hide tombstones; the UI offers *Undo*.

## Sync state

Every change increments `rev` and sets `syncState = 'pending'`. See [sync.md](sync.md).

## Storage layout (IndexedDB database `trackit`)

| Object store | Key | Indexes |
| --- | --- | --- |
| `movements` | `id` | `syncState` |
| `recurring` | `id` | `syncState` |
| `settings` | `app` | – |
