import crypto from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import {
  ClientMetricIngestRequestSchema,
  DemoSessionRequestSchema,
  type UserRole,
} from '@bell2bite/contracts';

import { loadConfig, type AppConfig } from './config.js';
import { createDb, type DbHandle } from './db.js';
import { createCache, type CacheHandle } from './cache.js';
import { createTelemetry, type TelemetryRegistry } from './telemetry.js';
import { attachTraceHeaders, exportSpanAsync } from './otel.js';
import { createAuthMiddleware, signJwt } from './auth.js';
import { forbiddenError, handleFastifyError, notFoundError } from './errors.js';
import { registerUserRoutes } from './domains/users/routes.js';
import { registerRealAuthRoutes } from './domains/auth/routes.js';
import { registerTimetableRoutes } from './domains/timetable/routes.js';
import { registerOpenTableRoutes } from './domains/open-tables/routes.js';
import { registerCraveGraphRoutes } from './domains/cravegraph/routes.js';
import { registerVendorRoutes } from './domains/vendor/routes.js';
import { registerPlacesRoutes } from './domains/places/routes.js';
import { registerNotificationRoutes } from './domains/notifications/routes.js';
import { liveSyncBus } from './domains/notifications/bus.js';
import { registerSwiggyMcpRoutes } from './domains/swiggy-mcp/routes.js';
import {
  createDownstreamClient,
  type BoundedDownstreamClient,
} from './domains/discovery/client.js';
import { registerDiscoveryRoutes } from './domains/discovery/routes.js';

export interface BuildAppOptions {
  config?: AppConfig;
  db?: DbHandle;
  cache?: CacheHandle;
  telemetry?: TelemetryRegistry;
  downstream?: BoundedDownstreamClient;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<{
  app: FastifyInstance;
  config: AppConfig;
  db: DbHandle;
  cache: CacheHandle;
  telemetry: TelemetryRegistry;
}> {
  const config = options.config ?? loadConfig();
  const telemetry = options.telemetry ?? createTelemetry();
  const db = options.db ?? createDb(config);
  const cache = options.cache ?? createCache(config, telemetry);
  const downstream = options.downstream ?? createDownstreamClient(config, telemetry);
  const ownsDb = !options.db;
  const ownsCache = !options.cache;

  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-forwarded-authorization"]',
          '*.password',
          '*.token',
          '*.access_token',
          '*.refresh_token',
          '*.access_token_enc',
          '*.refresh_token_enc',
          '*.code_verifier',
          '*.otp',
          '*.preview_otp',
          '*.client_secret',
          '*.auth_subject',
        ],
        censor: '[REDACTED]',
      },
    },
    genReqId(req) {
      const incoming = req.headers['x-request-id'];
      return typeof incoming === 'string' && incoming.trim().length > 0
        ? incoming.trim().slice(0, 64)
        : `req_${crypto.randomUUID()}`;
    },
  });

  app.setErrorHandler(handleFastifyError);

  const allowedOrigins = config.CORS_ALLOWED_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  await app.register(cors, {
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
    redis: cache.rawClient ?? undefined,
    skipOnError: true,
    keyGenerator: (req) => req.authUser?.id ?? req.ip,
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'BELL2BITE Core API',
        version: '1.0.0',
        description:
          'Person 1 Platform API for BELL2BITE, AFTERCLASS, and CRAVEGRAPH.',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  // Expose x-request-id, W3C traceparent (OpenTelemetry) and measure internal API latency
  app.addHook('onRequest', async (request, reply) => {
    (request as any).__startHr = process.hrtime.bigint();
    attachTraceHeaders(request, reply);
    reply.header('x-request-id', String(request.id));
  });

  app.addHook('onResponse', async (request, reply) => {
    const startHr: bigint | undefined = (request as any).__startHr;
    const route = request.routeOptions?.url || request.url.split('?')[0];
    if (startHr) {
      const ms = Number(process.hrtime.bigint() - startHr) / 1_000_000;
      telemetry.httpRequestDurationMs.observe(
        {
          method: request.method,
          route,
          status_code: String(reply.statusCode),
        },
        ms
      );
    }

    if (reply.statusCode === 429) {
      telemetry.rateLimitedTotal.inc({ route });
    }

    if (
      route === '/v1/auth/login' ||
      route === '/v1/auth/register' ||
      route === '/v1/auth/verify-email' ||
      route === '/v1/auth/reset-password'
    ) {
      telemetry.authEventsTotal.inc({
        action: route.split('/').pop() || 'auth',
        outcome: reply.statusCode < 400 ? 'success' : 'failure',
      });
    } else if (route === '/v1/me' && request.method === 'DELETE') {
      telemetry.authEventsTotal.inc({
        action: 'account_delete',
        outcome: reply.statusCode < 400 ? 'success' : 'failure',
      });
    }

    const span = (request as any).__traceSpan;
    if (span) {
      exportSpanAsync(config, {
        span,
        name: `${request.method} ${route}`,
        method: request.method,
        route,
        statusCode: reply.statusCode,
      });
    }

    // Update DB pool gauges
    telemetry.dbPoolConnections.set({ state: 'total' }, db.pool.totalCount);
    telemetry.dbPoolConnections.set({ state: 'idle' }, db.pool.idleCount);
    telemetry.dbPoolConnections.set({ state: 'waiting' }, db.pool.waitingCount);
  });

  // Operational endpoints (no secrets exposed)
  const healthPayload = () => ({
    status: 'ok',
    service: 'core-api',
    version: '1.0.0',
    uptime_seconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });

  app.get('/health', { schema: { tags: ['Operations'] } }, async () => healthPayload());
  app.get('/healthz', { schema: { tags: ['Operations'] } }, async () => healthPayload());

  app.get('/ready', { schema: { tags: ['Operations'] } }, async (_request, reply) => {
    let pgOk = false;
    const redisEnabled = cache.enabled !== false;
    let redisOk = !redisEnabled;
    try {
      pgOk = await db.ping();
    } catch {
      pgOk = false;
    }
    if (redisEnabled) {
      try {
        redisOk = await cache.ping();
      } catch {
        redisOk = false;
      }
    }

    const ready = pgOk && redisOk;
    return reply.status(ready ? 200 : 503).send({
      status: ready ? 'ready' : 'degraded',
      checks: {
        postgres: pgOk ? 'ok' : 'unavailable',
        redis: !redisEnabled ? 'disabled' : redisOk ? 'ok' : 'unavailable',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/metrics', { schema: { hide: true } }, async (_request, reply) => {
    reply.header('Content-Type', telemetry.registry.contentType);
    return telemetry.registry.metrics();
  });

  app.post(
    '/v1/telemetry/web-vitals',
    {
      schema: {
        tags: ['Operations'],
        summary: 'Ingest anonymized Web Vitals and Mobile boot latency metrics (strictly non-PII)',
      },
    },
    async (request, reply) => {
      const body = ClientMetricIngestRequestSchema.parse(request.body);
      telemetry.clientWebVitalsMs.observe(
        { surface: body.surface, metric: body.metric, route: body.route },
        body.value_ms
      );
      return reply.status(202).send({ accepted: true });
    }
  );

  app.get('/openapi.json', { schema: { hide: true } }, async () => {
    return app.swagger();
  });

  // Demo session issuance (strictly gated by ALLOW_DEMO_AUTH)
  app.post(
    '/v1/auth/demo-session',
    { schema: { tags: ['Auth'], summary: 'Issue signed JWT for seeded demo account' } },
    async (request) => {
      if (!config.ALLOW_DEMO_AUTH || config.AUTH_MODE !== 'demo_enabled') {
        throw forbiddenError('Demo authentication is disabled in this environment.');
      }
      const { account } = DemoSessionRequestSchema.parse(request.body);
      const userRes = await db.query<{
        id: string;
        display_name: string;
        campus_zone_id: string | null;
        role: UserRole;
        status: 'active' | 'suspended' | 'deleted';
        created_at: Date;
      }>(
        `SELECT id, display_name, campus_zone_id, role, status, created_at
         FROM users
         WHERE auth_subject = $1`,
        [`demo:${account}`]
      );
      const user = userRes.rows[0];
      if (!user) {
        throw notFoundError(`Seeded demo account "${account}" not found. Run npm run db:seed.`);
      }

      const ttl = 86400;
      const accessToken = signJwt({ sub: user.id, role: user.role }, config, ttl);

      return {
        access_token: accessToken,
        token_type: 'Bearer' as const,
        expires_in_seconds: ttl,
        user: {
          id: user.id,
          display_name: user.display_name,
          campus_zone_id: user.campus_zone_id,
          role: user.role,
          status: user.status,
          created_at: user.created_at.toISOString(),
        },
      };
    }
  );

  const authenticate = createAuthMiddleware(config, db, cache);

  registerRealAuthRoutes(app, { config, db, cache, authenticate });
  registerUserRoutes(app, { config, db, cache, authenticate });
  registerTimetableRoutes(app, { config, db, cache, telemetry, authenticate });
  registerOpenTableRoutes(app, { config, db, cache, authenticate });
  registerCraveGraphRoutes(app, { config, db, cache, authenticate });
  registerVendorRoutes(app, { config, db, cache, telemetry, authenticate });
  registerPlacesRoutes(app, { config, db, authenticate });
  liveSyncBus.setNotificationMetricObserver((category) => {
    telemetry.notificationsSentTotal.inc({ category });
  });

  registerNotificationRoutes(app, { config, db, telemetry, authenticate });
  registerSwiggyMcpRoutes(app, { config, db, telemetry, authenticate });
  registerDiscoveryRoutes(app, {
    config,
    db,
    cache,
    telemetry,
    downstream,
    authenticate,
  });

  app.addHook('onClose', async () => {
    if (ownsCache) await cache.close();
    if (ownsDb) await db.close();
  });

  return { app, config, db, cache, telemetry };
}
