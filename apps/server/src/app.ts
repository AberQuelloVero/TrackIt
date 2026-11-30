import { timingSafeEqual } from 'node:crypto';
import cors from '@fastify/cors';
import { PushRequestSchema, parsePushRecord, type ParsedRecord, type PushResponse } from '@trackit/core';
import Fastify, { type FastifyInstance } from 'fastify';
import type { RecordStore } from './store/record-store';

export interface AppOptions {
  store: RecordStore;
  authToken?: string | undefined;
  corsOrigins?: string[];
  logger?: boolean | { level: string };
}

function tokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildApp(options: AppOptions): FastifyInstance {
  const { store, authToken, corsOrigins = ['*'] } = options;
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 2 * 1024 * 1024 });

  void app.register(cors, {
    origin: corsOrigins.includes('*') ? true : corsOrigins,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  // Health stays public so that clients can tell "server reachable" from "token wrong".
  app.get('/api/v1/health', async () => ({ status: 'ok', service: 'trackit-server', apiVersion: 1, authRequired: Boolean(authToken) }));

  void app.register(
    async (api) => {
      if (authToken) {
        api.addHook('onRequest', async (request, reply) => {
          const header = request.headers.authorization ?? '';
          const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
          if (!tokenMatches(provided, authToken)) {
            return reply.code(401).send({ error: 'unauthorized', message: 'Missing or invalid bearer token' });
          }
        });
      }

      api.get('/sync/status', async () => store.stats());

      api.post('/sync/push', async (request, reply) => {
        const parsed = PushRequestSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'Invalid request' });
        }

        const response: PushResponse = { acked: [], rejected: [] };
        const valid: ParsedRecord[] = [];
        for (const raw of parsed.data.records) {
          const result = parsePushRecord(raw);
          if (result.ok) valid.push(result.record);
          else response.rejected.push({ kind: raw.kind, id: raw.id, reason: result.reason });
        }

        // Pushing a revision the server already has (or a superseded one) is still a success for the client.
        const outcomes = await store.upsertMany(valid, parsed.data.clientId);
        response.acked = outcomes.map(({ kind, id, rev }) => ({ kind, id, rev }));
        return response;
      });

      api.get('/movements', async (request) => {
        const { includeDeleted } = request.query as { includeDeleted?: string };
        return { records: await store.list('movement', { includeDeleted: includeDeleted === 'true' }) };
      });

      api.get('/recurring', async (request) => {
        const { includeDeleted } = request.query as { includeDeleted?: string };
        return { records: await store.list('recurring', { includeDeleted: includeDeleted === 'true' }) };
      });
    },
    { prefix: '/api/v1' },
  );

  app.addHook('onClose', async () => {
    await store.close();
  });

  return app;
}
