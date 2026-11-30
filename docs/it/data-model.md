# Modello dati (soft schema)

[English](../en/data-model.md) · [Indice della documentazione](../../README.md#documentazione)

Idea guida: **nulla impedisce all'utente di salvare un movimento.** Solo tre cose sono obbligatorie; tutto il resto è libero e opzionale.

## Movimento

| Campo | Obbligatorio | Note |
| --- | --- | --- |
| `type` | ✔ | `expense` (spesa) o `income` (entrata) |
| `amountMinor` | ✔ | Intero positivo in unità minori (`1250` = 12,50). Il segno deriva da `type`. |
| `currency` | ✔ | Codice ISO-4217, 3 lettere maiuscole (predefinito `EUR`) |
| `occurredOn` | – | `YYYY-MM-DD`; se assente, oggi. Una data passata rende l'inserimento *differito*. |
| `category` | – | Testo libero, fino a 200 caratteri. Le categorie esistono solo perché qualcuno le ha digitate. |
| `tags` | – | Elenco di testi liberi, deduplicati senza distinguere maiuscole/minuscole |
| `note` | – | Testo libero |
| `paymentMethod` | – | Testo libero |
| `attributes` | – | Mappa aperta `{ chiave: string \| number \| boolean }` per qualunque altro dato |
| `source` | auto | `realtime` (oggi), `deferred` (retroattivo) o `recurring` |
| `recurringId` | auto | Regola che ha generato il movimento |

Campi di servizio: `id`, `rev` (revisione monotona), `createdAt`, `updatedAt`, `deletedAt` (tombstone) e lo `syncState` solo locale (`pending` / `synced`).

La UI costruisce suggerimenti di categoria, tag e metodo di pagamento dai dati già presenti, ma accetta qualunque testo. Il filtro (`applyFilter`) è dinamico: qualsiasi combinazione di periodo, tipo, categoria (o "senza categoria"), tag, metodo di pagamento, origine e testo libero.

### Inserimento in tempo reale, differito e offline

- **Tempo reale**: `occurredOn` è oggi → `source: realtime`.
- **Differito**: qualunque altra data → `source: deferred`. L'importo finisce nel giorno/mese/anno corretto nelle viste.
- **Offline**: ogni scrittura è locale; la sync avviene quando un server è raggiungibile. Non serve nulla di speciale.

## Regola ricorrente

`title`, `type`, `amountMinor`, `currency` più i campi descrittivi opzionali di sopra, e:

| Campo | Significato |
| --- | --- |
| `frequency` | `daily`, `weekly`, `monthly`, `yearly` |
| `interval` | Ogni N unità (1–366) |
| `startDate`, `endDate?` | Le occorrenze restano entro queste date |
| `mode` | `auto`: i movimenti vengono creati da soli. `confirm`: le occorrenze attendono in coda finché non sono confermate o saltate. |
| `active` | Mette in pausa la regola senza eliminarla |
| `skippedDates` | Occorrenze scartate dall'utente |

Le regole mensili e annuali restano **ancorate al giorno di inizio** e si adattano ai mesi corti (31 gen → 28/29 feb → 31 mar). Il movimento generato ha id `rec:<ruleId>:<data>`, quindi la generazione è idempotente; le occorrenze eliminate non vengono ricreate.

## Impostazioni

`language` (`it`/`en`), `currency`, `theme` (`system`/`light`/`dark`), `cloud` (`enabled`, `serverUrl`, `token`), `lastSyncAt`, `lastSyncError`. Le impostazioni sono solo locali e non vengono sincronizzate.

## Eliminazione

Eliminare imposta `deletedAt` (tombstone) e incrementa `rev`, così anche la cancellazione può essere sincronizzata. Gli elenchi nascondono i tombstone; la UI offre *Annulla*.

## Stato di sync

Ogni modifica incrementa `rev` e imposta `syncState = 'pending'`. Vedi [sync.md](sync.md).

## Struttura di IndexedDB (database `trackit`)

| Object store | Chiave | Indici |
| --- | --- | --- |
| `movements` | `id` | `syncState` |
| `recurring` | `id` | `syncState` |
| `settings` | `app` | – |
