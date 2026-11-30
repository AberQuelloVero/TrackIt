# Moduli

[English](../en/modules.md) · [Indice della documentazione](../../README.md#documentazione)

## `@trackit/core` (`packages/core/src`)

| Modulo | Responsabilità |
| --- | --- |
| `model.ts` | Schemi Zod e tipi: movimenti, regole ricorrenti, impostazioni. Qui vivono le regole dello soft-schema. |
| `date.ts` | Utilità per date `YYYY-MM-DD` (somma giorni/mesi con aggiustamento a fine mese, intervalli, validazione). |
| `money.ts` | Unità minori intere ⇄ testo decimale (`parseAmountToMinor`, `formatAmountInput`) e `formatMoney`. |
| `query.ts` | `applyFilter`, `sortMovements`, raggruppamento per giorno. Tutti i filtri sono opzionali e dinamici. |
| `recurrence.ts` | Generazione delle occorrenze (`occurrences`, `nextOccurrence`, `dueOccurrences`), id deterministici. |
| `stats.ts` | Totali, statistiche per categoria, ricorrenti vs estemporanee, medie per periodo, confronti, serie per i grafici. |
| `forecast.ts` | Proiezione mese per mese con fascia di incertezza. |
| `storage.ts` | Interfacce: `Repository<T>`, `SettingsRepository`, `TrackItStorage`. |
| `memory-storage.ts` | Implementazione in memoria usata dai test. |
| `services.ts` | `MovementService`, `RecurringService`, helper per le impostazioni, `ServiceContext`. |
| `sync.ts` | `SyncEngine`, schemi di trasporto (`PushRequest`/`PushResponse`), interfaccia `SyncRemote`. |

L'API pubblica è riesportata da `src/index.ts`. Il pacchetto è consumato come sorgente TypeScript, senza uno step di build separato.

### I servizi in breve

```ts
const movements = new MovementService(storage, ctx);
await movements.create({ type: 'expense', amountMinor: 1250, currency: 'EUR', category: 'Spesa' });
await movements.update(id, { note: 'con coupon' });
await movements.remove(id);   // tombstone, annullabile con restore(id)

const recurring = new RecurringService(storage, ctx);
await recurring.create({ title: 'Affitto', type: 'expense', amountMinor: 70000, currency: 'EUR',
  frequency: 'monthly', startDate: '2026-01-01', mode: 'confirm' });
await recurring.generateDue();            // regole auto → movimenti
const queue = await recurring.pendingConfirmations();
await recurring.confirm(ruleId, date);    // oppure recurring.skip(ruleId, date)
```

## `@trackit/web` (`apps/web/src`)

| Percorso | Responsabilità |
| --- | --- |
| `app/` | `AppProvider` (stato, servizi, orchestrazione sync), router hash, guscio applicativo. |
| `data/indexeddb.ts` | Driver IndexedDB basato su `idb`; indice su `syncState`. |
| `data/http-remote.ts` | `HttpSyncRemote` — l'implementazione di `SyncRemote` via `fetch`. |
| `features/journal` | Navigazione Anno → Mese → Giorno, filtri, righe dei movimenti. |
| `features/editor` | Scheda di inserimento rapido (in tempo reale e retroattivo). |
| `features/recurring` | Regole, coda di conferma, editor delle regole. |
| `features/stats` | Schermata statistiche. |
| `features/forecast` | Schermata previsioni. |
| `features/settings` | Lingua, valuta, tema, cloud e sync. |
| `i18n/` | Dizionari tipizzati italiano e inglese; lingua rilevata automaticamente, modificabile nelle Impostazioni. |
| `ui/` | Set di icone SVG proprio, bottom sheet, controlli segmentati, grafici CSS/HTML. **Nessun asset esterno.** |

La navigazione usa un router hash (`#/`, `#/stats`, `#/forecast`, `#/recurring`, `#/settings`), che funziona da hosting statico e dentro una WebView Capacitor. Il layout passa dalla barra inferiore (telefoni) a una barra laterale (≥ 900 px).

## `@trackit/server` (`apps/server/src`)

| Percorso | Responsabilità |
| --- | --- |
| `config.ts` | Configurazione da variabili d'ambiente. |
| `app.ts` | App Fastify e rotte (vedi sotto). |
| `store/record-store.ts` | Interfaccia di persistenza usata dalle rotte (un altro database può implementarla). |
| `store/sqlite-store.ts` | Implementazione SQLite (`node:sqlite`) con upsert basati sulla revisione. |
| `main.ts` | Punto di ingresso. |

### API HTTP (`/api/v1`)

| Metodo e percorso | Descrizione |
| --- | --- |
| `GET /health` | Pubblica. `{ status, service, apiVersion, authRequired }`. |
| `GET /sync/status` | `{ movements, recurring, lastReceivedAt }`. |
| `POST /sync/push` | Corpo `{ clientId, records: [{ kind, id, rev, data }] }` (max 500). Risponde `{ acked, rejected }`. |
| `GET /movements`, `GET /recurring` | `{ records }`; con `?includeDeleted=true` include i tombstone. |

Se `TRACKIT_AUTH_TOKEN` è impostato, tutto tranne `/health` richiede `Authorization: Bearer <token>`.

## Icone e asset

Tutte le icone sono componenti SVG inline in `apps/web/src/ui/Icon.tsx`. Le icone PNG della PWA sono generate in locale da `scripts/generate-icons.mjs`. `npm run check:no-cdn` protegge da dipendenze esterne nei sorgenti e nell'output di build.
