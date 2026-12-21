import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import { verifyJwt } from '../../auth.js';
import { AppError } from '../../errors.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import { getMe } from '../users/service.js';
import { liveSyncBus, type RealtimeEventEnvelope } from './bus.js';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './service.js';

const IdParamSchema = z.object({ id: z.string().uuid() });

export function registerNotificationRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    telemetry?: TelemetryRegistry;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/notifications',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Notifications'], summary: 'List user or partner notifications and unread count' },
    },
    async (request) => listUserNotifications(deps.db, request.authUser!.id)
  );

  app.post(
    '/v1/notifications/:id/read',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Notifications'], summary: 'Mark one notification as read' },
    },
    async (request) => {
      const { id } = IdParamSchema.parse(request.params);
      return markNotificationRead(deps.db, request.authUser!.id, id);
    }
  );

  app.post(
    '/v1/notifications/read-all',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Notifications'], summary: 'Mark all notifications as read' },
    },
    async (request) => markAllNotificationsRead(deps.db, request.authUser!.id)
  );

  app.get(
    '/v1/events/stream',
    {
      schema: {
        tags: ['Notifications'],
        summary: 'Real-time Server-Sent Events stream for orders, AfterClass & campus auto-sync',
      },
    },
    async (request, reply) => {
      const authHeader = request.headers.authorization;
      const queryToken =
        typeof (request.query as Record<string, unknown>)?.token === 'string'
          ? String((request.query as Record<string, unknown>).token)
          : '';
      const rawToken =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : queryToken.trim();

      if (!rawToken) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Missing access token for real-time stream.');
      }

      const verified = verifyJwt(rawToken, deps.config);
      const userId = verified.sub;

      const allowedOrigins = deps.config.CORS_ALLOWED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const reqOrigin = typeof request.headers.origin === 'string' ? request.headers.origin : '';
      const allowOriginHeader =
        allowedOrigins.length > 0 && reqOrigin && allowedOrigins.includes(reqOrigin)
          ? reqOrigin
          : allowedOrigins.length > 0
            ? allowedOrigins[0]
            : '*';

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': allowOriginHeader,
      });

      deps.telemetry?.sseActiveConnections.inc();
      let closed = false;
      const sendFrame = (msg: RealtimeEventEnvelope) => {
        if (reply.raw.writableEnded) return;
        reply.raw.write(`event: ${msg.event}\ndata: ${JSON.stringify(msg.data)}\n\n`);
      };

      sendFrame({ event: 'connected', data: { user_id: userId }, timestamp: new Date().toISOString() });

      const unsubs: Array<() => void> = [];
      unsubs.push(liveSyncBus.subscribeUser(userId, sendFrame));

      try {
        const me = await getMe(deps.db, userId);
        const collegeIds = new Set<string>();
        if (me.user.primary_college_id) collegeIds.add(me.user.primary_college_id);
        if (me.user.managed_college_id) collegeIds.add(me.user.managed_college_id);
        for (const loc of me.user.selected_locations ?? []) {
          if (loc.college_id) collegeIds.add(loc.college_id);
        }
        for (const cid of collegeIds) {
          unsubs.push(liveSyncBus.subscribeCollege(cid, sendFrame));
        }
      } catch {
        // user profile lookup optional for stream
      }

      const isProbeOnce = String((request.query as Record<string, unknown>)?.once || '') === '1';
      if (isProbeOnce) {
        if (!closed) {
          closed = true;
          deps.telemetry?.sseActiveConnections.dec();
        }
        for (const u of unsubs) u();
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
        return reply;
      }

      const pingTimer = setInterval(() => {
        if (!reply.raw.writableEnded) {
          reply.raw.write(': keep-alive\n\n');
        }
      }, 20_000);

      request.raw.on('close', () => {
        if (!closed) {
          closed = true;
          deps.telemetry?.sseActiveConnections.dec();
        }
        clearInterval(pingTimer);
        for (const u of unsubs) u();
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
      });

      return reply;
    }
  );
}
