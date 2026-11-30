# CI/CD

[English](../en/ci-cd.md) · [Indice della documentazione](../../README.md#documentazione)

Il workflow è in `.github/workflows/ci.yml` e parte a ogni push su `main`, a ogni pull request e manualmente (`workflow_dispatch`).

## Job

| Job | Quando | Cosa fa |
| --- | --- | --- |
| `check` | sempre | `npm ci` → `lint` → `typecheck` → `test` → `build` → `check:no-cdn` (Node 24) |
| `config` | sempre | Esegue `scripts/read-build-flag.mjs`, che legge `buildExecutable` da `build.config.json` e lo espone come output `build_executable` (stampato anche nel riepilogo dell'esecuzione). |
| `package-android` | solo se `build_executable == 'true'`, dopo il successo di `check` | Compila gli asset web, genera il progetto Android con Capacitor, assembla un **APK debug** e lo carica come artefatto `trackit-android-debug-apk`. |

### Eseguibile condizionale

```
build.config.json  ──►  job config  ──►  build_executable
   "buildExecutable": false  (predefinito)  →  package-android è saltato, i controlli girano comunque
   "buildExecutable": true                  →  package-android parte dopo i controlli
```

Per produrre l'eseguibile imposta il flag a `true` in `build.config.json`, fai commit e push; l'APK compare negli *Artifacts* dell'esecuzione. Rimettilo a `false` per smettere di produrlo. Il flag è validato: un valore non booleano fa fallire il job `config` invece di scegliere un ramo in silenzio.

## Prerequisito per la pacchettizzazione Android

`package-android` usa [Capacitor](https://capacitorjs.com/). Le dipendenze Capacitor sono già dichiarate in `apps/web/package.json`, ma il progetto **non contiene ancora `apps/web/capacitor.config.ts`**: la sua creazione non è stata consentita durante l'implementazione automatica della v1. Finché il file non esiste, il job fallisce subito con il messaggio *Missing Capacitor config* (solo quando il flag è `true`; con il valore predefinito `false` non cambia nulla).

Crea `apps/web/capacitor.config.ts` con:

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

Sostituisci `appId` con il tuo identificativo in dominio inverso prima di pubblicare. Il progetto `android/` è generato dalla CI (`npx cap add android`) ed è ignorato da git.

Note:

- L'APK è firmato in **debug**, adatto a installazione manuale e test. La firma di release (keystore nei secret di GitHub, `assembleRelease`, `.aab`) è volutamente fuori ambito nella v1.
- L'app comunica col cloud solo se l'utente lo attiva; punta a un server **HTTPS** (vedi [sync.md](sync.md)).
- In locale: `npm run build -w @trackit/web && npm run cap:add -w @trackit/web && npm run cap:sync -w @trackit/web`, poi apri `apps/web/android` in Android Studio.

## Il controllo "no CDN"

`npm run check:no-cdn` (parte della CI) analizza i sorgenti, `index.html`, `public/` e la build in `apps/web/dist` e fallisce se trova un URL esterno che non sia un namespace innocuo (`www.w3.org`) o un segnaposto di esempio (`example.*`, `localhost`). Nel JavaScript compilato segnala le risorse esterne (`src=`, `href=`, `import()` dinamico, `importScripts`) e gli host CDN noti.

## Eseguire gli stessi controlli in locale

```bash
npm run check
node scripts/read-build-flag.mjs      # stampa build_executable=false|true
```
