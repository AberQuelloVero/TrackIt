# Configuration

[Italiano](../it/configuration.md) · [Documentation index](../../README.md#documentation)

## Server environment variables

Read by `apps/server/src/config.ts`.

| Variable | Default | Description |
| --- | --- | --- |
| `TRACKIT_HOST` | `127.0.0.1` | Interface to bind. Use `0.0.0.0` in a container. |
| `TRACKIT_PORT` | `8787` | TCP port (0–65535). |
| `TRACKIT_DB_PATH` | `data/trackit.db` | SQLite file (created if missing), or `:memory:`. `apps/server/data/` is git-ignored. |
| `TRACKIT_AUTH_TOKEN` | *(unset)* | When set, every `/api/v1` route except `/health` requires `Authorization: Bearer <token>`. Strongly recommended off-localhost. |
| `TRACKIT_CORS_ORIGINS` | `*` | Comma-separated allowed browser origins, or `*`. Restrict it in production. |
| `TRACKIT_LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |

Example:

```bash
TRACKIT_HOST=0.0.0.0 TRACKIT_AUTH_TOKEN='a-long-random-secret' \
TRACKIT_CORS_ORIGINS=https://app.example.org node apps/server/dist/main.js
```

## App settings (in the UI)

| Setting | Values | Notes |
| --- | --- | --- |
| Language | Italiano / English | Detected from the browser on first run. |
| Currency | ISO code (default `EUR`) | Statistics and forecasts use this currency. |
| Theme | System / Light / Dark | |
| Back up to the cloud | on / off (default **off**) | Enables sync. |
| Server address | e.g. `https://trackit.example.org` | Saved when you leave the field. |
| Access token | optional | Sent as a bearer token. Stored on the device. |

## Build flag: `build.config.json`

```json
{ "buildExecutable": false }
```

| Key | Default | Description |
| --- | --- | --- |
| `buildExecutable` | `false` | The CI workflow reads this on every run. `true` → after the checks, the Android APK is built and uploaded as an artifact. `false` → only the standard checks and build run. It must be a JSON boolean; any other value fails the workflow. |

See [ci-cd.md](ci-cd.md).

## Build-time configuration

- `apps/web/vite.config.ts`: PWA manifest (name, colours, icons) and service-worker options.
- `apps/web/index.html`: meta tags and theme colour.
- `tsconfig.base.json`, `eslint.config.js`, `vitest.config.ts`: shared tooling at the repo root.
