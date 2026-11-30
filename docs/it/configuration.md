# Configurazione

[English](../en/configuration.md) · [Indice della documentazione](../../README.md#documentazione)

## Variabili d'ambiente del server

Lette da `apps/server/src/config.ts`.

| Variabile | Predefinito | Descrizione |
| --- | --- | --- |
| `TRACKIT_HOST` | `127.0.0.1` | Interfaccia su cui ascoltare. Usa `0.0.0.0` in un container. |
| `TRACKIT_PORT` | `8787` | Porta TCP (0–65535). |
| `TRACKIT_DB_PATH` | `data/trackit.db` | File SQLite (creato se manca) oppure `:memory:`. `apps/server/data/` è ignorata da git. |
| `TRACKIT_AUTH_TOKEN` | *(non impostato)* | Se impostato, ogni rotta `/api/v1` tranne `/health` richiede `Authorization: Bearer <token>`. Fortemente consigliato fuori da localhost. |
| `TRACKIT_CORS_ORIGINS` | `*` | Origini browser consentite separate da virgola, oppure `*`. Restringile in produzione. |
| `TRACKIT_LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |

Esempio:

```bash
TRACKIT_HOST=0.0.0.0 TRACKIT_AUTH_TOKEN='un-segreto-lungo-e-casuale' \
TRACKIT_CORS_ORIGINS=https://app.example.org node apps/server/dist/main.js
```

## Impostazioni dell'app (nella UI)

| Impostazione | Valori | Note |
| --- | --- | --- |
| Lingua | Italiano / English | Rilevata dal browser al primo avvio. |
| Valuta | Codice ISO (predefinito `EUR`) | Statistiche e previsioni usano questa valuta. |
| Tema | Sistema / Chiaro / Scuro | |
| Salva anche nel cloud | sì / no (predefinito **no**) | Attiva la sync. |
| Indirizzo del server | es. `https://trackit.example.org` | Salvato quando esci dal campo. |
| Token di accesso | facoltativo | Inviato come token bearer. Conservato sul dispositivo. |

## Flag di build: `build.config.json`

```json
{ "buildExecutable": false }
```

| Chiave | Predefinito | Descrizione |
| --- | --- | --- |
| `buildExecutable` | `false` | Il workflow di CI lo legge a ogni esecuzione. `true` → dopo i controlli viene compilato l'APK Android e caricato come artefatto. `false` → girano solo i controlli e la build standard. Deve essere un booleano JSON; qualunque altro valore fa fallire il workflow. |

Vedi [ci-cd.md](ci-cd.md).

## Configurazione di build

- `apps/web/vite.config.ts`: manifest della PWA (nome, colori, icone) e opzioni del service worker.
- `apps/web/index.html`: meta tag e colore del tema.
- `tsconfig.base.json`, `eslint.config.js`, `vitest.config.ts`: strumenti condivisi nella radice del repository.
