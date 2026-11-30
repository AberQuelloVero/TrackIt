# Per iniziare

[English](../en/getting-started.md) · [Indice della documentazione](../../README.md#documentazione)

## Requisiti

- **Node.js 24 o superiore** e npm 10+ (il server usa il modulo integrato `node:sqlite`; anche Capacitor 9 richiede Node 24).
- Un browser moderno (Chrome, Edge, Firefox, Safari).

## Installazione

```bash
npm install
```

## Avviare l'app (solo locale)

```bash
npm run dev:web
```

Apri <http://localhost:5173>. I dati sono salvati nel browser (IndexedDB); non serve alcun server. Da telefono, sulla stessa rete, usa l'URL "Network" mostrato da Vite.

## Avviare il server cloud opzionale

```bash
npm run dev:server
```

Le API ascoltano di default su `http://127.0.0.1:8787`. Per provarle:

1. Apri **Impostazioni** nell'app e attiva **Salva anche nel cloud**.
2. Inserisci `http://127.0.0.1:8787` come indirizzo del server (e il token, se hai impostato `TRACKIT_AUTH_TOKEN`).
3. Premi **Sincronizza ora**.

Verifica il server con `curl http://127.0.0.1:8787/api/v1/health`.

Per un avvio in stile produzione:

```bash
npm run build
node apps/server/dist/main.js          # API
npm run preview -w @trackit/web        # anteprima statica della PWA
```

Tutte le opzioni del server sono in [configuration.md](configuration.md).

## Comandi quotidiani

| Comando | Cosa fa |
| --- | --- |
| `npm run lint` | ESLint su tutto il repository |
| `npm run typecheck` | Controlli TypeScript per ogni workspace |
| `npm test` | Vitest (progetti core, server e web) |
| `npm run build` | Compila il bundle del server e la PWA |
| `npm run check:no-cdn` | Fallisce se un sorgente o un file compilato referenzia una CDN esterna |
| `npm run check` | Tutto quanto sopra, come fa la CI |
| `npm run icons` | Rigenera le icone PNG in `apps/web/public/icons` |

## Installare come app

L'app web è una PWA: dopo `npm run build` e servendo `apps/web/dist` via HTTPS, usa *Installa app* / *Aggiungi a schermata Home* dal browser. Funziona offline grazie al service worker. Un APK Android può essere generato dal workflow di CI, vedi [ci-cd.md](ci-cd.md).
