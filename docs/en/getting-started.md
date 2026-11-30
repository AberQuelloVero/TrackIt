# Getting started

[Italiano](../it/getting-started.md) · [Documentation index](../../README.md#documentation)

## Requirements

- **Node.js 24 or newer** and npm 10+ (the server uses the built-in `node:sqlite`; Capacitor 9 also needs Node 24).
- A modern browser (Chrome, Edge, Firefox, Safari).

## Install

```bash
npm install
```

## Run the app (local-only)

```bash
npm run dev:web
```

Open <http://localhost:5173>. Data is stored in your browser (IndexedDB); no server is needed. On a phone on the same network use the "Network" URL printed by Vite.

## Run the optional cloud server

```bash
npm run dev:server
```

The API listens on `http://127.0.0.1:8787` by default. To try it:

1. Open **Settings** in the app, enable **Back up to the cloud**.
2. Enter `http://127.0.0.1:8787` as the server address (and the token, if you set `TRACKIT_AUTH_TOKEN`).
3. Press **Sync now**.

Check the server with `curl http://127.0.0.1:8787/api/v1/health`.

For a production-style run:

```bash
npm run build
node apps/server/dist/main.js          # API
npm run preview -w @trackit/web        # static preview of the PWA
```

All server options are listed in [configuration.md](configuration.md).

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint over the whole repo |
| `npm run typecheck` | TypeScript checks for every workspace |
| `npm test` | Vitest (core, server and web projects) |
| `npm run build` | Builds the server bundle and the PWA |
| `npm run check:no-cdn` | Fails if any source or built file references an external CDN |
| `npm run check` | All of the above, as CI does |
| `npm run icons` | Regenerates the PNG icons in `apps/web/public/icons` |

## Install as an app

The web app is a PWA: after `npm run build` and serving `apps/web/dist` over HTTPS, use *Install app* / *Add to Home Screen* in the browser. It works offline thanks to the service worker. An Android APK can be built by the CI workflow, see [ci-cd.md](ci-cd.md).
