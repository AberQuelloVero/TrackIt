import { buildApp } from './app';
import { loadConfig } from './config';
import { SqliteRecordStore } from './store/sqlite-store';

const config = loadConfig();
const app = buildApp({
  store: new SqliteRecordStore(config.dbPath),
  authToken: config.authToken,
  corsOrigins: config.corsOrigins,
  logger: { level: config.logLevel },
});

if (!config.authToken) {
  app.log.warn('TRACKIT_AUTH_TOKEN is not set: the API accepts unauthenticated requests. Set it before exposing the server.');
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
