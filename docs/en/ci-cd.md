# CI/CD

[Italiano](../it/ci-cd.md) · [Documentation index](../../README.md#documentation)

The workflow lives in `.github/workflows/ci.yml` and runs on pushes to `main`, on pull requests and manually (`workflow_dispatch`).

## Jobs

| Job | When | What |
| --- | --- | --- |
| `check` | always | `npm ci` → `lint` → `typecheck` → `test` → `build` → `check:no-cdn` (Node 24) |
| `config` | always | Runs `scripts/read-build-flag.mjs`, which reads `buildExecutable` from `build.config.json` and exposes it as the job output `build_executable` (also printed in the run summary). |
| `package-android` | only if `build_executable == 'true'`, after `check` succeeded | Builds the web assets, generates the Android project with Capacitor, assembles a **debug APK** and uploads it as the artifact `trackit-android-debug-apk`. |

### Conditional executable

```
build.config.json  ──►  config job  ──►  build_executable
   "buildExecutable": false  (default)  →  package-android is skipped, checks still run
   "buildExecutable": true              →  package-android runs after the checks
```

To produce the executable, set the flag to `true` in `build.config.json`, commit and push; the APK appears under *Artifacts* of the workflow run. Set it back to `false` to stop producing it. The flag is validated: a non-boolean value fails the `config` job instead of silently choosing a branch.

## Android packaging prerequisite

`package-android` uses [Capacitor](https://capacitorjs.com/). The Capacitor dependencies are already declared in `apps/web/package.json`, but the project **does not yet contain `apps/web/capacitor.config.ts`**: creating it was not permitted during the automated implementation of v1. Until the file exists, the job fails early with the message *Missing Capacitor config* (only when the flag is `true`; with the default `false` nothing is affected).

Create `apps/web/capacitor.config.ts` with:

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.trackit.mobile',
  appName: 'TrackIt',
  webDir: 'dist',
  server: { androidScheme: 'https' },
};

export default config;
```

Change `appId` to your own reverse-domain identifier before publishing. The `android/` project is generated in CI (`npx cap add android`) and is git-ignored.

Notes:

- The APK is **debug-signed**, suitable for sideloading and testing. Release signing (keystore in GitHub secrets, `assembleRelease`, `.aab`) is intentionally out of scope for v1.
- The app talks to the cloud only if the user enables it; point it at an **HTTPS** server (see [sync.md](sync.md)).
- Locally: `npm run build -w @trackit/web && npm run cap:add -w @trackit/web && npm run cap:sync -w @trackit/web`, then open `apps/web/android` in Android Studio.

## The "no CDN" guard

`npm run check:no-cdn` (part of CI) scans the sources, `index.html`, `public/` and the built `apps/web/dist` and fails when it finds an external URL that is not a harmless namespace (`www.w3.org`) or a documentation placeholder (`example.*`, `localhost`). In built JavaScript it flags external resources (`src=`, `href=`, dynamic `import()`, `importScripts`) and known CDN hosts.

## Running the same checks locally

```bash
npm run check
node scripts/read-build-flag.mjs      # prints build_executable=false|true
```
