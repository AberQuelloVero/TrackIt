import { resolve } from 'node:path';

export interface ServerConfig {
  host: string;
  port: number;
  /** Path of the SQLite file, or `:memory:`. */
  dbPath: string;
  /** When set, every `/api/v1` call except `health` must carry `Authorization: Bearer <token>`. */
  authToken: string | undefined;
  /** Allowed browser origins; `*` allows any. */
  corsOrigins: string[];
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Reads configuration from environment variables (see docs/en/configuration.md). */
export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const port = Number(env.TRACKIT_PORT ?? 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid TRACKIT_PORT: ${env.TRACKIT_PORT}`);

  const level = env.TRACKIT_LOG_LEVEL ?? 'info';
  if (!(LOG_LEVELS as readonly string[]).includes(level)) throw new Error(`Invalid TRACKIT_LOG_LEVEL: ${level}`);

  const dbPath = env.TRACKIT_DB_PATH ?? 'data/trackit.db';
  return {
    host: env.TRACKIT_HOST ?? '127.0.0.1',
    port,
    dbPath: dbPath === ':memory:' ? dbPath : resolve(dbPath),
    authToken: env.TRACKIT_AUTH_TOKEN?.trim() || undefined,
    corsOrigins: (env.TRACKIT_CORS_ORIGINS ?? '*')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    logLevel: level as ServerConfig['logLevel'],
  };
}
