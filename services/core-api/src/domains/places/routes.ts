import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import {
  addCollegeSpot,
  deleteCollegeSpot,
  listCollegeSpots,
  resolveCollege,
  reversePlace,
  searchPlaces,
} from './service.js';

const SearchQuerySchema = z.object({
  q: z.string().trim().default(''),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

const ReverseQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

const CollegeIdParamSchema = z.object({ id: z.string().uuid() });
const SpotParamSchema = z.object({ id: z.string().uuid(), spotId: z.string().uuid() });

export function registerPlacesRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/places/search',
    {
      schema: {
        tags: ['Campus & Places'],
        summary: 'Search villages, towns, cities, and colleges globally via Postgres GIN + Elasticsearch/Photon OSM',
      },
    },
    async (request) => {
      const q = SearchQuerySchema.parse(request.query);
      return { items: await searchPlaces(deps.db, deps.config, q) };
    }
  );

  app.get(
    '/v1/places/reverse',
    {
      schema: { tags: ['Campus & Places'], summary: 'Reverse geocode GPS coordinates into village/campus address' },
    },
    async (request) => {
      const coords = ReverseQuerySchema.parse(request.query);
      return { item: await reversePlace(deps.db, deps.config, coords) };
    }
  );

  app.post(
    '/v1/colleges/resolve',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Campus & Places'], summary: 'Resolve or register a pinned college/village campus' },
    },
    async (request) => resolveCollege(deps.db, deps.config, request.authUser!.id, request.body)
  );

  app.get(
    '/v1/colleges/:id/spots',
    {
      schema: { tags: ['Campus & Places'], summary: 'List campus spots logged for a college/university' },
    },
    async (request) => {
      const { id } = CollegeIdParamSchema.parse(request.params);
      return { items: await listCollegeSpots(deps.db, id) };
    }
  );

  app.post(
    '/v1/colleges/:id/spots',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Campus & Places'], summary: 'Add a college-specific campus spot (University Admin scoped)' },
    },
    async (request, reply) => {
      const { id } = CollegeIdParamSchema.parse(request.params);
      const created = await addCollegeSpot(deps.db, request.authUser!.id, id, request.body);
      return reply.status(201).send(created);
    }
  );

  app.delete(
    '/v1/colleges/:id/spots/:spotId',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Campus & Places'], summary: 'Delete a college campus spot (University Admin scoped)' },
    },
    async (request, reply) => {
      const { id, spotId } = SpotParamSchema.parse(request.params);
      await deleteCollegeSpot(deps.db, request.authUser!.id, id, spotId);
      return reply.status(204).send();
    }
  );
}
