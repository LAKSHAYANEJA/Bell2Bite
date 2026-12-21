import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import { requireRoles } from '../../auth.js';
import {
  createCampusOrder,
  createVendorMenuItem,
  decidePartnerTableReservation,
  deleteVendorMenuItem,
  getVendorDashboard,
  inviteVendorStaff,
  listPublicVendorVenues,
  listStudentOrders,
  removeVendorStaff,
  updateVendorMenuItem,
  updateVendorOrderStatus,
  upsertVendorVenue,
} from './service.js';

const UuidIdSchema = z.object({ id: z.string().uuid() });

export function registerVendorRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    telemetry?: TelemetryRegistry;
    authenticate: (req: any) => Promise<void>;
  }
) {
  const requireVendor = requireRoles('admin', 'partner_viewer');

  app.get(
    '/v1/vendor/dashboard',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Get store profile, menu, orders, staff rights & summary' },
    },
    async (request) => getVendorDashboard(deps.db, request.authUser!.id)
  );

  app.put(
    '/v1/vendor/venue',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Create or update store/canteen/restaurant/booth details' },
    },
    async (request) => upsertVendorVenue(deps.db, deps.cache, request.authUser!.id, request.body)
  );

  app.post(
    '/v1/vendor/menu-items',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Add a dish or deal to store menu' },
    },
    async (request, reply) => {
      const created = await createVendorMenuItem(deps.db, request.authUser!.id, request.body);
      return reply.status(201).send(created);
    }
  );

  app.patch(
    '/v1/vendor/menu-items/:id',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Update menu item availability, price, or deal' },
    },
    async (request) => {
      const { id } = UuidIdSchema.parse(request.params);
      return updateVendorMenuItem(deps.db, request.authUser!.id, id, request.body);
    }
  );

  app.delete(
    '/v1/vendor/menu-items/:id',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Delete menu item from store' },
    },
    async (request, reply) => {
      const { id } = UuidIdSchema.parse(request.params);
      await deleteVendorMenuItem(deps.db, request.authUser!.id, id);
      return reply.status(204).send();
    }
  );

  app.patch(
    '/v1/vendor/orders/:id',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Advance or cancel a campus order' },
    },
    async (request) => {
      const { id } = UuidIdSchema.parse(request.params);
      return updateVendorOrderStatus(deps.db, request.authUser!.id, id, request.body);
    }
  );

  app.post(
    '/v1/vendor/staff',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Add or update staff manager/cashier rights by email' },
    },
    async (request, reply) => {
      const created = await inviteVendorStaff(deps.db, request.authUser!.id, request.body);
      return reply.status(201).send(created);
    }
  );

  app.delete(
    '/v1/vendor/staff/:id',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Remove staff access rights' },
    },
    async (request, reply) => {
      const { id } = UuidIdSchema.parse(request.params);
      await removeVendorStaff(deps.db, request.authUser!.id, id);
      return reply.status(204).send();
    }
  );

  app.post(
    '/v1/vendor/reservations/:id/decision',
    {
      preHandler: [deps.authenticate, requireVendor],
      schema: { tags: ['Vendor Admin Portal'], summary: 'Acknowledge, accept, or soft-decline an AfterClass table reservation' },
    },
    async (request) => {
      const { id } = UuidIdSchema.parse(request.params);
      return decidePartnerTableReservation(deps.db, request.authUser!.id, id, request.body);
    }
  );

  // Public / Student-facing Campus Venues (Shops, Canteens, Restaurants & Food Booths)
  app.get(
    '/v1/venues',
    {
      schema: { tags: ['BELL2BITE Discovery'], summary: 'List live campus shops, canteens, restaurants and food booths with menu items' },
    },
    async (request) => {
      const q = (request.query ?? {}) as Record<string, string | undefined>;
      const collegeIds = q.college_ids
        ? q.college_ids.split(',').map((s) => s.trim()).filter(Boolean)
        : q.college_id
        ? [q.college_id.trim()]
        : undefined;
      return {
        items: await listPublicVendorVenues(deps.db, {
          collegeIds,
          lat: q.lat ? Number(q.lat) : undefined,
          lng: q.lng ? Number(q.lng) : undefined,
        }),
      };
    }
  );

  // Student real campus order tracking (shared with Vendor Portal)
  app.get(
    '/v1/orders/me',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Campus Orders'], summary: 'List current user campus pickup orders' },
    },
    async (request) => ({
      items: await listStudentOrders(deps.db, request.authUser!.id),
    })
  );

  app.post(
    '/v1/orders',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Campus Orders'], summary: 'Place a campus break pickup order' },
    },
    async (request, reply) => {
      const order = await createCampusOrder(deps.db, request.authUser!.id, request.body);
      deps.telemetry?.ordersPlacedTotal.inc({
        persona: order.student_persona || 'student',
        status: order.status,
      });
      return reply.status(201).send(order);
    }
  );
}
