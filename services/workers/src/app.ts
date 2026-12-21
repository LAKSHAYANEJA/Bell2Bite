import crypto from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { loadWorkerConfig, type WorkerConfig } from './config.js';
import { createWorkerDb, type WorkerDbHandle } from './db.js';
import { createPubSubPublisher, type PubSubPublisher } from './pubsub.js';
import { getOutboxMetrics, publishPendingOutboxEvents } from './outbox.js';
import { handlePubSubPush, InvalidPubSubPushError } from './consumer.js';
import { runCraveGraphAggregationJob } from './aggregation.js';

export interface BuildWorkerAppOptions {
  config?: WorkerConfig;
  db?: WorkerDbHandle;
  publisher?: PubSubPublisher;
}

const AggregateJobBodySchema = z
  .object({
    period: z.string().regex(/^\d{4}-W\d{2}$/).optional(),
    period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .optional();

function constantTimeMatch(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractWorkerToken(request: FastifyRequest): string | null {
  const auth = request.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const query = request.query as Record<string, unknown> | undefined;
  if (query && typeof query.token === 'string' && query.token.trim().length > 0) {
    return query.token.trim();
  }
  return null;
}

export async function buildWorkerApp(options: BuildWorkerAppOptions = {}): Promise<{
  app: FastifyInstance;
  config: WorkerConfig;
  db: WorkerDbHandle;
  publisher: PubSubPublisher;
}> {
  const config = options.config ?? loadWorkerConfig();
  const db = options.db ?? createWorkerDb(config);
  const publisher = options.publisher ?? createPubSubPublisher(config);
  const ownsDb = !options.db;

  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', '*.token'],
        censor: '[REDACTED]',
      },
    },
  });

  async function requireWorkerAuth(request: FastifyRequest, reply: FastifyReply) {
    const expected = config.WORKER_AUTH_TOKEN.trim();
    if (!expected) return;
    const provided = extractWorkerToken(request);
    if (!provided || !constantTimeMatch(expected, provided)) {
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or invalid worker authorization token.',
        },
      });
    }
  }

  app.get('/health', async () => ({
    status: 'ok',
    service: 'workers',
    version: '1.0.0',
    pubsub_mode: publisher.mode,
    pubsub_topic: config.PUBSUB_TOPIC,
    timestamp: new Date().toISOString(),
  }));

  app.get('/ready', async (_request, reply) => {
    let pgOk = false;
    let outbox = { unpublished_count: 0, failed_count: 0, oldest_unpublished_age_seconds: 0 };
    try {
      pgOk = await db.ping();
      if (pgOk) {
        outbox = await getOutboxMetrics(db);
      }
    } catch {
      pgOk = false;
    }

    return reply.status(pgOk ? 200 : 503).send({
      status: pgOk ? 'ready' : 'degraded',
      checks: {
        postgres: pgOk ? 'ok' : 'unavailable',
      },
      outbox,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/jobs/publish-outbox', { preHandler: requireWorkerAuth }, async (request, reply) => {
    try {
      const result = await publishPendingOutboxEvents(db, publisher, config);
      if (result.failed > 0) {
        request.log.warn({ error: result.error, failed: result.failed }, 'Outbox publish batch failed');
        return reply.status(502).send(result);
      }
      return result;
    } catch (err) {
      request.log.error(err, 'Unexpected /jobs/publish-outbox error');
      return reply.status(500).send({
        error: {
          code: 'OUTBOX_JOB_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected outbox job error',
        },
      });
    }
  });

  app.post('/jobs/aggregate-cravegraph', { preHandler: requireWorkerAuth }, async (request) => {
    const parsed = AggregateJobBodySchema.parse(request.body ?? undefined);
    return runCraveGraphAggregationJob(db, {
      period: parsed?.period,
      periodStart: parsed?.period_start,
      periodEnd: parsed?.period_end,
      minCohortThreshold: config.CRAVEGRAPH_MIN_COHORT_THRESHOLD,
      timezone: config.DEFAULT_TIMEZONE,
    });
  });

  app.post('/pubsub/push', { preHandler: requireWorkerAuth }, async (request, reply) => {
    try {
      const outcome = await handlePubSubPush(db, request.body);
      return outcome;
    } catch (err) {
      if (err instanceof InvalidPubSubPushError) {
        return reply.status(400).send({
          error: {
            code: 'INVALID_PUBSUB_MESSAGE',
            message: err.message,
          },
        });
      }
      throw err;
    }
  });

  app.addHook('onClose', async () => {
    if (ownsDb) await db.close();
  });

  return { app, config, db, publisher };
}
