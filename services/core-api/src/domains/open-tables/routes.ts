import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  BudgetBandEnum,
  CampusZoneEnum,
  IsoDateSchema,
  IsoTimestampWithOffsetSchema,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { requireRoles } from '../../auth.js';
import {
  blockUser,
  cancelOpenTable,
  createAbuseReport,
  createJoinRequest,
  createOpenTable,
  decideJoinRequest,
  getOpenTableDetail,
  listBlocks,
  listOpenTables,
  unblockUser,
} from './service.js';

const OpenTableListQuerySchema = z.object({
  date: IsoDateSchema.optional(),
  from_at: IsoTimestampWithOffsetSchema.optional(),
  to_at: IsoTimestampWithOffsetSchema.optional(),
  cuisine: z.string().trim().toLowerCase().optional(),
  budget_band: BudgetBandEnum.optional(),
  area_id: CampusZoneEnum.optional(),
  radius_km: z.coerce.number().positive().max(10).optional(),
  min_seats: z.coerce.number().int().min(1).max(11).optional(),
  include_full: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  real_only: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const UuidParamSchema = z.object({
  id: z.string().uuid(),
});

const RequestDecisionParamSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
});

const BlockParamSchema = z.object({
  blockedUserId: z.string().uuid(),
});

export function registerOpenTableRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    authenticate: (req: any) => Promise<void>;
  }
) {
  const requireStudent = requireRoles('student', 'admin');

  app.get(
    '/v1/open-tables',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'List privacy-safe Open Tables with deterministic sorting' },
    },
    async (request) => {
      const filters = OpenTableListQuerySchema.parse(request.query);
      return listOpenTables(deps.db, deps.cache, request.authUser!.id, filters);
    }
  );

  app.get(
    '/v1/open-tables/:id',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'Get Open Table detail with host/accepted participant privacy gating' },
    },
    async (request) => {
      const { id } = UuidParamSchema.parse(request.params);
      return getOpenTableDetail(deps.db, request.authUser!.id, id);
    }
  );

  app.post(
    '/v1/open-tables',
    {
      preHandler: [deps.authenticate, requireStudent],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'Create a host-owned Open Table' },
    },
    async (request, reply) => {
      const created = await createOpenTable(
        deps.db,
        deps.cache,
        deps.config,
        request.authUser!.id,
        request.body
      );
      return reply.status(201).send(created);
    }
  );

  app.post(
    '/v1/open-tables/:id/cancel',
    {
      preHandler: [deps.authenticate, requireStudent],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'Host cancels an Open Table' },
    },
    async (request) => {
      const { id } = UuidParamSchema.parse(request.params);
      return cancelOpenTable(deps.db, deps.cache, request.authUser!.id, id);
    }
  );

  app.post(
    '/v1/open-tables/:id/requests',
    {
      preHandler: [deps.authenticate, requireStudent],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'Submit pending join request' },
    },
    async (request, reply) => {
      const { id } = UuidParamSchema.parse(request.params);
      const created = await createJoinRequest(
        deps.db,
        deps.cache,
        request.authUser!.id,
        id,
        request.body
      );
      return reply.status(201).send(created);
    }
  );

  app.patch(
    '/v1/open-tables/:id/requests/:requestId',
    {
      preHandler: [deps.authenticate, requireStudent],
      schema: { tags: ['AFTERCLASS Open Tables'], summary: 'Host accept/decline or requester cancel join request' },
    },
    async (request) => {
      const { id, requestId } = RequestDecisionParamSchema.parse(request.params);
      return decideJoinRequest(
        deps.db,
        deps.cache,
        request.authUser!.id,
        id,
        requestId,
        request.body
      );
    }
  );

  app.get(
    '/v1/moderation/blocks',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Moderation'], summary: 'List blocked users' },
    },
    async (request) => {
      return listBlocks(deps.db, request.authUser!.id);
    }
  );

  app.post(
    '/v1/moderation/blocks',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Moderation'], summary: 'Block a user' },
    },
    async (request, reply) => {
      const block = await blockUser(
        deps.db,
        deps.cache,
        request.authUser!.id,
        request.body
      );
      return reply.status(201).send(block);
    }
  );

  app.delete(
    '/v1/moderation/blocks/:blockedUserId',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Moderation'], summary: 'Unblock a user' },
    },
    async (request, reply) => {
      const { blockedUserId } = BlockParamSchema.parse(request.params);
      await unblockUser(deps.db, deps.cache, request.authUser!.id, blockedUserId);
      return reply.status(204).send();
    }
  );

  app.post(
    '/v1/moderation/reports',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['AFTERCLASS Moderation'], summary: 'Submit an abuse report' },
    },
    async (request, reply) => {
      const report = await createAbuseReport(
        deps.db,
        request.authUser!.id,
        request.body
      );
      return reply.status(201).send(report);
    }
  );
}
