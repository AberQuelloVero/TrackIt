# TrackIt

**Mobile-first, local-first personal finance and expense tracker.** · *Tracker di spese e finanze personali, mobile-first e local-first.*

- **Fast entry** — real-time, back-dated or recurring movements (automatic or confirm-first). / *Inserimento rapido, retroattivo o ricorrente.*
- **Soft schema** — only type, amount and date are required; categories, tags, notes, payment methods and custom attributes are free. / *Solo tipo, importo e data sono obbligatori: il resto è libero.*
- **Year → Month → Day** navigation with dynamic filters. / *Navigazione Anno → Mese → Giorno con filtri dinamici.*
- **Statistics and forecasts** computed on your own history and planned recurring items. / *Statistiche e previsioni sul tuo storico e sulle ricorrenze.*
- **Local by default, optional cloud** — data lives in the browser (IndexedDB); a one-way sync to your own server can be switched on. / *Dati locali di default, cloud opzionale.*
- **Zero CDN** — own SVG icons, no external assets; bilingual UI (IT/EN) with light/dark themes. / *Nessuna CDN, interfaccia IT/EN.*

## Quick start

Requires Node.js 24+.

```bash
npm install
npm run dev:web        # app on http://localhost:5173 (no server needed)
npm run dev:server     # optional cloud API on http://127.0.0.1:8787
npm run check          # lint + typecheck + tests + build + no-CDN guard
```

## Repository

| Path | Content |
| --- | --- |
| `packages/core` | Domain logic: model, recurrence, statistics, forecast, storage interfaces, sync engine |
| `apps/web` | React + Vite PWA, IndexedDB storage |
| `apps/server` | Fastify + SQLite API for the optional cloud sync |
| `build.config.json` | `buildExecutable` flag read by CI (default `false`) |
| `.github/workflows/ci.yml` | Checks on every run; Android APK only when the flag is `true` |

## Documentation

1. [Architecture](docs/en/architecture.md)
2. [Getting started](docs/en/getting-started.md)
3. [Modules](docs/en/modules.md)
4. [Data model (soft schema)](docs/en/data-model.md)
5. [Statistics and forecast](docs/en/statistics-forecast.md)
6. [Synchronisation](docs/en/sync.md)
7. [Configuration](docs/en/configuration.md)
8. [CI/CD](docs/en/ci-cd.md)

## Documentazione

1. [Architettura](docs/it/architecture.md)
2. [Per iniziare](docs/it/getting-started.md)
3. [Moduli](docs/it/modules.md)
4. [Modello dati (soft schema)](docs/it/data-model.md)
5. [Statistiche e previsioni](docs/it/statistics-forecast.md)
6. [Sincronizzazione](docs/it/sync.md)
7. [Configurazione](docs/it/configuration.md)
8. [CI/CD](docs/it/ci-cd.md)
