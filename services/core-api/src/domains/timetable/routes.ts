import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LocalTimeHHMMSchema } from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import { getMealWindows, getTimetable, putTimetable } from './service.js';

const MealWindowsQuerySchema = z.object({
  date: z.string().optional(),
  safety_buffer_minutes: z.coerce.number().int().min(5).max(60).optional(),
  day_start: LocalTimeHHMMSchema.optional(),
  day_end: LocalTimeHHMMSchema.optional(),
});

export function registerTimetableRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    telemetry: TelemetryRegistry;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/timetable',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['BELL2BITE Timetable'], summary: 'Get authenticated user weekly timetable' },
    },
    async (request) => {
      const { timetable_exists: _ignored, ...res } = await getTimetable(
        deps.db,
        deps.cache,
        deps.config,
        request.authUser!.id
      );
      return res;
    }
  );

  app.put(
    '/v1/timetable',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['BELL2BITE Timetable'], summary: 'Save validated recurring weekly slots' },
    },
    async (request) => {
      return putTimetable(
        deps.db,
        deps.cache,
        deps.config,
        request.authUser!.id,
        request.body
      );
    }
  );

  app.get(
    '/v1/meal-windows',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['BELL2BITE Timetable'], summary: 'Calculate deterministic meal windows with safety buffer' },
    },
    async (request) => {
      const query = MealWindowsQuerySchema.parse(request.query);
      return getMealWindows(
        deps.db,
        deps.cache,
        deps.telemetry,
        deps.config,
        request.authUser!.id,
        query
      );
    }
  );
}
