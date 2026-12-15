import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  BudgetBandEnum,
  CampusZoneEnum,
  TimeBucketEnum,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { getCraveGraphInsights, ingestFoodInteractionEvent } from './service.js';

const CraveGraphQuerySchema = z.object({
  period: z.string().trim().min(1).max(32).optional(),
  cohort_key: z.string().trim().min(1).max(64).optional(),
  area_id: CampusZoneEnum.optional(),
  cuisine: z.string().trim().toLowerCase().optional(),
  budget_band: BudgetBandEnum.optional(),
  time_bucket: TimeBucketEnum.optional(),
  include_synthetic: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export function registerCraveGraphRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.post(
    '/v1/events',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['CRAVEGRAPH'], summary: 'Consent-aware coarse food interaction event ingestion' },
    },
    async (request, reply) => {
      const result = await ingestFoodInteractionEvent(
        deps.db,
        deps.config,
        request.authUser!.id,
        request.body
      );
      return reply.status(202).send(result);
    }
  );

  app.get(
    '/v1/cravegraph/insights',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['CRAVEGRAPH'], summary: 'Fetch cohort-protected campus demand insights' },
    },
    async (request) => {
      const filters = CraveGraphQuerySchema.parse(request.query);
      return getCraveGraphInsights(deps.db, deps.cache, deps.config, filters);
    }
  );
}
