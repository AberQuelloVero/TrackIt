# Architettura

[English](../en/architecture.md) · [Indice della documentazione](../../README.md#documentazione)

TrackIt è un tracker di finanza personale **local-first**. L'app funziona interamente sul dispositivo; il cloud è un extra opzionale che replica i dati locali.

## Struttura del repository

```
packages/core   @trackit/core    Logica di dominio condivisa tra client e server (nessun I/O)
apps/web        @trackit/web     PWA mobile-first (React + Vite), storage IndexedDB
apps/server     @trackit/server  API cloud opzionale (Fastify + SQLite)
scripts/                         Generatore icone, controllo "no CDN", lettore del flag CI
build.config.json                Flag CI (buildExecutable)
.github/workflows/ci.yml         Controlli e pacchettizzazione APK condizionale
```

## Livelli

```
┌────────────────────────────── apps/web ──────────────────────────────┐
│  feature (registro · editor · ricorrenze · statistiche · previsioni ·  │
│  impostazioni)                                                         │
│  AppProvider  ── coordina servizi, sync e stato della UI               │
│  data/indexeddb.ts (driver di storage)  data/http-remote.ts (remote)   │
└───────────────┬───────────────────────────────────┬────────────────────┘
                │ usa                               │ implementa
┌───────────────▼──────────── packages/core ────────▼────────────────────┐
│ model · query · recurrence · stats · forecast · services · sync        │
│ storage (interfacce: Repository, TrackItStorage, SyncRemote)           │
└───────────────▲─────────────────────────────────────────────────────────┘
                │ valida i record ricevuti con gli stessi schemi
┌───────────────┴──────────── apps/server ───────────────────────────────┐
│ Rotte Fastify /api/v1 · auth bearer opzionale · store SQLite            │
└─────────────────────────────────────────────────────────────────────────┘
```

Regole che mantengono la struttura manutenibile:

- **`@trackit/core` non fa I/O.** Orario e identificativi arrivano da un `ServiceContext` iniettato (`now()`, `newId()`): ogni regola è deterministica e testabile.
- **La UI non parla mai direttamente con un database.** Usa i servizi, che usano le interfacce `TrackItStorage`. IndexedDB è un driver; quello in memoria usato dai test è un altro.
- **Uno schema, due lati.** Gli schemi Zod di `model.ts` validano input utente, dati salvati e record inviati al server.
- **Il denaro è un intero in unità minori** (centesimi). Le date sono stringhe `YYYY-MM-DD`: niente sorprese con i fusi orari.

## Flussi di dati

**Inserimento di un movimento** (in tempo reale o differito): editor → `MovementService.create` → validazione → `storage.movements.put` con `rev = 1`, `syncState = 'pending'` → aggiornamento UI. Se il cloud è attivo viene pianificata una sync (con debounce).

**Regole ricorrenti**: all'avvio (e quando si salva una regola) `RecurringService.generateDue()` crea i movimenti delle regole `auto` ed elenca in una coda quelli delle regole `confirm`. I movimenti generati hanno id deterministico `rec:<ruleId>:<data>`: eseguire due volte il generatore non duplica nulla.

**Statistiche e previsioni**: funzioni pure sui movimenti della valuta selezionata; girano nel browser e non richiedono rete.

## Strategia locale/cloud

| Modalità | Comportamento |
| --- | --- |
| Locale (predefinita) | Tutto è salvato in IndexedDB. Nessuna chiamata di rete. |
| Cloud (opzionale) | L'utente attiva *Salva anche nel cloud* nelle Impostazioni e indica l'indirizzo del server (ed eventualmente il token). I record in attesa vengono inviati al server. |

Il protocollo è in [sync.md](sync.md). La v1 è **a senso unico (locale → cloud)**; ogni record ha già revisione e stato di sync, quindi la sincronizzazione bidirezionale si potrà aggiungere senza migrare i dati.

## Estendere

- **Nuova metrica** → aggiungere una funzione pura in `packages/core/src/stats.ts` e mostrarla in `features/stats`.
- **Nuovo driver di storage** → implementare `TrackItStorage` (e se serve `SyncRemote`) e passarlo ad `AppProvider` in `main.tsx`.
- **Nuovo backend cloud** → implementare `SyncRemote`; il motore di sync non conosce HTTP.

## Scostamento dall'idea iniziale

L'app web ha un solo driver di storage (IndexedDB). Un driver *repository* remoto (lettura dal server) non è stato realizzato perché la v1 effettua solo l'invio; `HttpSyncRemote` implementa invece l'interfaccia `SyncRemote`. L'interfaccia `Repository` è pronta per ospitare un tale driver quando arriverà la sync in lettura.
