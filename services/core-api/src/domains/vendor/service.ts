import crypto from 'node:crypto';
import {
  CreateCampusOrderRequestSchema,
  InviteVendorStaffRequestSchema,
  PartnerTableReservationDecisionRequestSchema,
  UpdateCampusOrderStatusRequestSchema,
  UpsertVendorMenuItemRequestSchema,
  UpsertVendorVenueRequestSchema,
  type BudgetBand,
  type CampusOrder,
  type CampusSpot,
  type CampusZone,
  type CollegeSummary,
  type OpenTablePublicSummary,
  type RestaurantCandidate,
  type SelectedLocation,
  type VendorDashboardResponse,
  type VendorMenuItem,
  type VendorRights,
  type VendorShopStatus,
  type VendorStaffMember,
  type VendorStaffRole,
  type VendorVenue,
} from '@bell2bite/contracts';
import { haversineDistanceKm } from '@bell2bite/domain';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { forbiddenError, notFoundError, validationError } from '../../errors.js';
import { AREA_COORDS } from '../open-tables/constants.js';
import { projectOpenTableSummary, type OpenTableRecord } from '../open-tables/state-machine.js';
import { liveSyncBus } from '../notifications/bus.js';
import { createNotification, listUserNotifications, notifyCollegeUsers } from '../notifications/service.js';
import { listCollegeSpots } from '../places/service.js';
import { getMe } from '../users/service.js';

interface VenueRow {
  id: string;
  owner_user_id: string;
  name: string;
  venue_type: VendorVenue['venue_type'];
  campus_zone_id: CampusZone;
  college_id?: string | null;
  college_name?: string | null;
  campus_spot_id?: string | null;
  campus_spot_name?: string | null;
  exact_landmark?: string | null;
  service_areas?: SelectedLocation[];
  shop_status?: VendorShopStatus;
  closure_reason?: string | null;
  address_line: string;
  map_lat: number | null;
  map_lng: number | null;
  opening_time: string;
  closing_time: string;
  avg_prep_minutes: number;
  is_open_now: boolean;
  busy_mode: VendorVenue['busy_mode'];
  veg_friendly: boolean;
  contact_phone: string | null;
  banner_tagline: string | null;
  description: string | null;
  rights: VendorRights;
  created_at: Date;
  updated_at: Date;
}

interface MenuItemRow {
  id: string;
  venue_id: string;
  name: string;
  category: string;
  cuisine: string;
  price_inr: number;
  prep_minutes: number;
  is_veg: boolean;
  is_available: boolean;
  stock_quantity?: number | null;
  is_sold_out?: boolean;
  tags?: string[];
  discount_percent: number;
  description: string | null;
  image_key: string | null;
  created_at: Date;
  updated_at: Date;
}

interface StaffRow {
  id: string;
  venue_id: string;
  user_id: string | null;
  staff_email: string;
  staff_name: string;
  staff_role: VendorStaffRole;
  can_manage_menu: boolean;
  can_manage_orders: boolean;
  can_toggle_store: boolean;
  can_view_insights: boolean;
  created_at: Date;
}

interface OrderRow {
  id: string;
  order_number?: string | null;
  student_user_id: string;
  student_name?: string;
  student_persona?: string | null;
  venue_id: string | null;
  venue_name: string;
  items: CampusOrder['items'];
  total_inr: number;
  pickup_window_label: string;
  pickup_code: string;
  status: CampusOrder['status'];
  note: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapVenue(r: VenueRow): VendorVenue {
  const shopStatus = r.shop_status ?? (r.is_open_now ? 'open' : 'temporarily_closed');
  return {
    id: r.id,
    owner_user_id: r.owner_user_id,
    name: r.name,
    venue_type: r.venue_type,
    campus_zone_id: r.campus_zone_id,
    college_id: r.college_id ?? null,
    college_name: r.college_name ?? null,
    campus_spot_id: r.campus_spot_id ?? null,
    campus_spot_name: r.campus_spot_name ?? null,
    exact_landmark: r.exact_landmark ?? null,
    service_areas: Array.isArray(r.service_areas) ? r.service_areas : [],
    shop_status: shopStatus,
    closure_reason: r.closure_reason ?? null,
    address_line: r.address_line,
    map_lat: r.map_lat,
    map_lng: r.map_lng,
    opening_time: r.opening_time,
    closing_time: r.closing_time,
    avg_prep_minutes: r.avg_prep_minutes,
    is_open_now: r.is_open_now && shopStatus === 'open',
    busy_mode: r.busy_mode,
    veg_friendly: r.veg_friendly,
    contact_phone: r.contact_phone,
    banner_tagline: r.banner_tagline,
    description: r.description,
    rights: r.rights ?? {
      can_edit_menu: true,
      can_manage_orders: true,
      can_toggle_store: true,
      can_view_insights: true,
    },
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
  };
}

function mapMenuItem(r: MenuItemRow): VendorMenuItem {
  const soldOut = Boolean(r.is_sold_out) || r.stock_quantity === 0;
  return {
    id: r.id,
    venue_id: r.venue_id,
    name: r.name,
    category: r.category,
    cuisine: r.cuisine,
    price_inr: r.price_inr,
    prep_minutes: r.prep_minutes,
    is_veg: r.is_veg,
    is_available: r.is_available && !soldOut,
    stock_quantity: r.stock_quantity ?? null,
    is_sold_out: soldOut,
    tags: Array.isArray(r.tags) ? r.tags : [],
    discount_percent: r.discount_percent,
    description: r.description,
    image_key: r.image_key,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
  };
}

function mapStaff(r: StaffRow): VendorStaffMember {
  return {
    id: r.id,
    venue_id: r.venue_id,
    user_id: r.user_id,
    staff_email: r.staff_email,
    staff_name: r.staff_name,
    staff_role: r.staff_role,
    can_manage_menu: r.can_manage_menu,
    can_manage_orders: r.can_manage_orders,
    can_toggle_store: r.can_toggle_store,
    can_view_insights: r.can_view_insights,
    created_at: r.created_at.toISOString(),
  };
}

function mapOrder(r: OrderRow): CampusOrder {
  return {
    id: r.id,
    order_number: r.order_number ?? r.pickup_code,
    student_user_id: r.student_user_id,
    student_name: r.student_name ?? 'Campus Guest',
    student_persona: r.student_persona ?? 'student',
    venue_id: r.venue_id,
    venue_name: r.venue_name,
    items: Array.isArray(r.items) ? r.items : [],
    total_inr: r.total_inr,
    pickup_window_label: r.pickup_window_label,
    pickup_code: r.pickup_code,
    status: r.status,
    note: r.note,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
  };
}

async function resolveActorVenueAndRights(
  db: DbHandle,
  actorUserId: string
): Promise<{
  venue: VenueRow | null;
  rights: VendorRights & { staff_role: VendorStaffRole };
}> {
  const me = await getMe(db, actorUserId);

  const ownedRes = await db.query<VenueRow>(
    `SELECT * FROM vendor_venues WHERE owner_user_id = $1 ORDER BY created_at ASC LIMIT 1`,
    [actorUserId]
  );
  if (ownedRes.rows[0]) {
    return {
      venue: ownedRes.rows[0],
      rights: {
        staff_role: 'owner',
        can_edit_menu: true,
        can_manage_orders: true,
        can_toggle_store: true,
        can_view_insights: true,
      },
    };
  }

  const email = me.user.email?.toLowerCase() ?? null;
  const staffRes = await db.query<StaffRow>(
    `SELECT * FROM vendor_staff_rights
     WHERE user_id = $1 OR ($2::text IS NOT NULL AND lower(staff_email) = $2)
     ORDER BY created_at ASC
     LIMIT 1`,
    [actorUserId, email]
  );

  if (staffRes.rows[0]) {
    const s = staffRes.rows[0];
    if (!s.user_id) {
      await db.query(`UPDATE vendor_staff_rights SET user_id = $2 WHERE id = $1`, [
        s.id,
        actorUserId,
      ]);
    }
    const vRes = await db.query<VenueRow>(`SELECT * FROM vendor_venues WHERE id = $1`, [s.venue_id]);
    if (vRes.rows[0]) {
      return {
        venue: vRes.rows[0],
        rights: {
          staff_role: s.staff_role,
          can_edit_menu: s.can_manage_menu,
          can_manage_orders: s.can_manage_orders,
          can_toggle_store: s.can_toggle_store,
          can_view_insights: s.can_view_insights,
        },
      };
    }
  }

  const isViewerOnly = me.user.role === 'partner_viewer';
  return {
    venue: null,
    rights: {
      staff_role: isViewerOnly ? 'viewer' : 'owner',
      can_edit_menu: !isViewerOnly,
      can_manage_orders: !isViewerOnly,
      can_toggle_store: !isViewerOnly,
      can_view_insights: true,
    },
  };
}

async function loadCollegeHelper(db: DbHandle, collegeId: string | null | undefined): Promise<{
  college: CollegeSummary | null;
  spots: CampusSpot[];
}> {
  if (!collegeId) return { college: null, spots: [] };
  const cRes = await db.query<{
    id: string;
    name: string;
    short_name: string | null;
    place_label: string;
    osm_place_id: string | null;
    city_or_village: string | null;
    district: string | null;
    state: string | null;
    pincode: string | null;
    country: string;
    lat: number;
    lng: number;
    admin_user_id: string | null;
    admin_verified: boolean;
  }>(`SELECT * FROM colleges WHERE id = $1`, [collegeId]);
  const c = cRes.rows[0];
  if (!c) return { college: null, spots: [] };
  const spots = await listCollegeSpots(db, c.id);
  return {
    college: {
      id: c.id,
      name: c.name,
      short_name: c.short_name,
      place_label: c.place_label,
      osm_place_id: c.osm_place_id,
      city_or_village: c.city_or_village,
      district: c.district,
      state: c.state,
      pincode: c.pincode,
      country: c.country,
      lat: c.lat,
      lng: c.lng,
      admin_user_id: c.admin_user_id,
      admin_verified: c.admin_verified,
      spots,
    },
    spots,
  };
}

export async function getVendorDashboard(
  db: DbHandle,
  actorUserId: string
): Promise<VendorDashboardResponse> {
  const me = await getMe(db, actorUserId);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  const targetCollegeId = venue?.college_id ?? me.user.managed_college_id ?? me.user.primary_college_id;
  const [{ college: managedCollege, spots: collegeSpots }, notifList] = await Promise.all([
    loadCollegeHelper(db, targetCollegeId),
    listUserNotifications(db, actorUserId),
  ]);

  if (!venue) {
    return {
      user: me.user,
      venue: null,
      menu_items: [],
      orders: [],
      staff: [],
      reservations: [],
      managed_college: managedCollege,
      college_spots: collegeSpots,
      unread_notifications_count: notifList.unread_count,
      my_rights: rights,
      summary: {
        today_orders_count: 0,
        active_orders_count: 0,
        today_revenue_inr: 0,
        active_menu_count: 0,
      },
    };
  }

  const [menuRes, ordersRes, staffRes, reservationsRes] = await Promise.all([
    db.query<MenuItemRow>(
      `SELECT * FROM vendor_menu_items WHERE venue_id = $1 ORDER BY created_at DESC`,
      [venue.id]
    ),
    db.query<OrderRow>(
      `SELECT o.*, COALESCE(o.student_name, u.display_name) AS student_name
       FROM campus_orders o
       JOIN users u ON u.id = o.student_user_id
       WHERE o.venue_id = $1
       ORDER BY o.created_at DESC
       LIMIT 60`,
      [venue.id]
    ),
    db.query<StaffRow>(
      `SELECT * FROM vendor_staff_rights WHERE venue_id = $1 ORDER BY created_at ASC`,
      [venue.id]
    ),
    db.query<OpenTableRecord>(
      `SELECT t.id, t.title, t.host_user_id, u.display_name AS host_display_name,
              t.start_at, t.end_at, t.expires_at, t.area_id, t.area_label,
              t.cuisine, t.budget_band, t.capacity, t.accepted_guest_count,
              t.visibility, t.house_rules, t.venue_note, t.status,
              t.show_on_map, t.map_lat, t.map_lng, t.is_demo,
              t.college_id, t.campus_spot_id, t.custom_spot_name, t.target_audience,
              t.partner_venue_id, $2::text AS partner_venue_name,
              t.partner_ack_status, t.partner_decline_reason,
              t.created_at
       FROM open_tables t
       JOIN users u ON u.id = t.host_user_id
       WHERE t.partner_venue_id = $1
         AND COALESCE(t.is_demo, false) = false
       ORDER BY t.created_at DESC
       LIMIT 30`,
      [venue.id, venue.name]
    ),
  ]);

  const menuItems = menuRes.rows.map(mapMenuItem);
  const orders = ordersRes.rows.map(mapOrder);
  const staff = staffRes.rows.map(mapStaff);
  const reservations: OpenTablePublicSummary[] = reservationsRes.rows.map((r) =>
    projectOpenTableSummary(r, actorUserId, null)
  );

  const todayOrders = orders.filter((o) => {
    const dt = new Date(o.created_at);
    const now = new Date();
    return (
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate()
    );
  });

  return {
    user: me.user,
    venue: mapVenue(venue),
    menu_items: menuItems,
    orders,
    staff,
    reservations,
    managed_college: managedCollege,
    college_spots: collegeSpots,
    unread_notifications_count: notifList.unread_count,
    my_rights: rights,
    summary: {
      today_orders_count: todayOrders.length,
      active_orders_count: orders.filter(
        (o) => o.status === 'placed' || o.status === 'preparing' || o.status === 'ready_for_pickup'
      ).length,
      today_revenue_inr: todayOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.total_inr, 0),
      active_menu_count: menuItems.filter((m) => m.is_available && !m.is_sold_out).length,
    },
  };
}

export async function upsertVendorVenue(
  db: DbHandle,
  cache: CacheHandle,
  actorUserId: string,
  rawInput: unknown
): Promise<VendorVenue> {
  const input = UpsertVendorVenueRequestSchema.parse(rawInput);
  const me = await getMe(db, actorUserId);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);

  if (!rights.can_toggle_store && rights.staff_role !== 'owner') {
    throw forbiddenError('Your current staff rights do not allow editing store settings.');
  }

  const coords = AREA_COORDS[input.campus_zone_id] ?? AREA_COORDS.central_canteen;
  const lat = input.map_lat ?? coords.lat;
  const lng = input.map_lng ?? coords.lng;
  const shopStatus = input.shop_status ?? (input.is_open_now ? 'open' : 'temporarily_closed');
  const effectiveOpen = shopStatus === 'open' && input.is_open_now;
  const isFirstPublish = !venue;

  const saved = await db.withTransaction(async (client) => {
    if (venue) {
      const updated = await client.query<VenueRow>(
        `UPDATE vendor_venues
         SET name = $2,
             venue_type = $3,
             campus_zone_id = $4,
             college_id = $5::uuid,
             college_name = $6,
             campus_spot_id = $7::uuid,
             campus_spot_name = $8,
             exact_landmark = $9,
             service_areas = $10::jsonb,
             shop_status = $11,
             closure_reason = $12,
             address_line = $13,
             map_lat = $14,
             map_lng = $15,
             opening_time = $16,
             closing_time = $17,
             avg_prep_minutes = $18,
             is_open_now = $19,
             busy_mode = $20,
             veg_friendly = $21,
             contact_phone = $22,
             banner_tagline = $23,
             description = $24,
             updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          venue.id,
          input.name,
          input.venue_type,
          input.campus_zone_id,
          input.college_id ?? null,
          input.college_name ?? null,
          input.campus_spot_id ?? null,
          input.campus_spot_name ?? null,
          input.exact_landmark ?? null,
          JSON.stringify(input.service_areas ?? []),
          shopStatus,
          input.closure_reason ?? null,
          input.address_line,
          lat,
          lng,
          input.opening_time,
          input.closing_time,
          input.avg_prep_minutes,
          effectiveOpen,
          input.busy_mode,
          input.veg_friendly,
          input.contact_phone ?? null,
          input.banner_tagline ?? null,
          input.description ?? null,
        ]
      );
      return updated.rows[0];
    }

    const inserted = await client.query<VenueRow>(
      `INSERT INTO vendor_venues (
         owner_user_id, name, venue_type, campus_zone_id,
         college_id, college_name, campus_spot_id, campus_spot_name, exact_landmark,
         service_areas, shop_status, closure_reason,
         address_line, map_lat, map_lng, opening_time, closing_time, avg_prep_minutes,
         is_open_now, busy_mode, veg_friendly, contact_phone, banner_tagline, description
       ) VALUES ($1,$2,$3,$4,$5::uuid,$6,$7::uuid,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       RETURNING *`,
      [
        actorUserId,
        input.name,
        input.venue_type,
        input.campus_zone_id,
        input.college_id ?? null,
        input.college_name ?? null,
        input.campus_spot_id ?? null,
        input.campus_spot_name ?? null,
        input.exact_landmark ?? null,
        JSON.stringify(input.service_areas ?? []),
        shopStatus,
        input.closure_reason ?? null,
        input.address_line,
        lat,
        lng,
        input.opening_time,
        input.closing_time,
        input.avg_prep_minutes,
        effectiveOpen,
        input.busy_mode,
        input.veg_friendly,
        input.contact_phone ?? null,
        input.banner_tagline ?? null,
        input.description ?? null,
      ]
    );
    const v = inserted.rows[0];

    await client.query(
      `UPDATE users
       SET onboarding_completed = true,
           primary_college_id = COALESCE(primary_college_id, $2::uuid),
           campus_name = COALESCE(campus_name, $3),
           campus_zone_id = COALESCE(campus_zone_id, $4),
           updated_at = now()
       WHERE id = $1`,
      [actorUserId, input.college_id ?? null, input.college_name ?? null, input.campus_zone_id]
    );

    if (me.user.email) {
      await client.query(
        `INSERT INTO vendor_staff_rights (
           venue_id, user_id, staff_email, staff_name, staff_role,
           can_manage_menu, can_manage_orders, can_toggle_store, can_view_insights
         ) VALUES ($1, $2, lower($3), $4, 'owner', true, true, true, true)
         ON CONFLICT (venue_id, staff_email) DO NOTHING`,
        [v.id, actorUserId, me.user.email, me.user.display_name]
      );
    }

    return v;
  });

  await cache.del(`auth:user:${actorUserId}`);
  const mapped = mapVenue(saved);

  if (mapped.college_id) {
    liveSyncBus.emitToCollege(mapped.college_id, 'venue_sync', { venue: mapped });
    if (isFirstPublish) {
      void notifyCollegeUsers(db, {
        collegeId: mapped.college_id,
        collegeName: mapped.college_name,
        excludeUserId: actorUserId,
        category: 'new_restaurant',
        title: `New shop open: ${mapped.name}`,
        body: `${mapped.name} joined ${mapped.college_name ?? 'your campus'}${mapped.campus_spot_name ? ` near ${mapped.campus_spot_name}` : ''}. Order break pickups live!`,
        payload: { venue_id: mapped.id, college_id: mapped.college_id },
      });
    }
  }

  return mapped;
}

export async function createVendorMenuItem(
  db: DbHandle,
  actorUserId: string,
  rawInput: unknown
): Promise<VendorMenuItem> {
  const input = UpsertVendorMenuItemRequestSchema.parse(rawInput);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) {
    throw notFoundError('Complete your store details first before adding dishes.');
  }
  if (!rights.can_edit_menu) {
    throw forbiddenError('Your role does not permit editing menu items.');
  }

  const soldOut = input.stock_quantity === 0 ? true : Boolean(input.is_sold_out);
  const available = soldOut ? false : input.is_available;

  const res = await db.query<MenuItemRow>(
    `INSERT INTO vendor_menu_items (
       venue_id, name, category, cuisine, price_inr, prep_minutes,
       is_veg, is_available, stock_quantity, is_sold_out, tags,
       discount_percent, description, image_key
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14)
     RETURNING *`,
    [
      venue.id,
      input.name,
      input.category,
      input.cuisine,
      input.price_inr,
      input.prep_minutes,
      input.is_veg,
      available,
      input.stock_quantity ?? null,
      soldOut,
      JSON.stringify(input.tags ?? []),
      input.discount_percent,
      input.description ?? null,
      input.image_key ?? null,
    ]
  );

  if (venue.college_id) {
    liveSyncBus.emitToCollege(venue.college_id, 'venue_sync', { venue_id: venue.id, reason: 'menu_updated' });
  }
  return mapMenuItem(res.rows[0]);
}

export async function updateVendorMenuItem(
  db: DbHandle,
  actorUserId: string,
  itemId: string,
  rawInput: unknown
): Promise<VendorMenuItem> {
  const input = UpsertVendorMenuItemRequestSchema.partial().parse(rawInput);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Store not found.');
  if (!rights.can_edit_menu) throw forbiddenError('Your role does not permit updating menu items.');

  const effectiveSoldOut =
    input.stock_quantity === 0
      ? true
      : input.is_sold_out !== undefined
      ? input.is_sold_out
      : undefined;

  const effectiveAvail =
    effectiveSoldOut === true
      ? false
      : input.is_available !== undefined
      ? input.is_available
      : undefined;

  const res = await db.query<MenuItemRow>(
    `UPDATE vendor_menu_items
     SET name = COALESCE($3, name),
         category = COALESCE($4, category),
         cuisine = COALESCE($5, cuisine),
         price_inr = COALESCE($6, price_inr),
         prep_minutes = COALESCE($7, prep_minutes),
         is_veg = COALESCE($8, is_veg),
         is_available = COALESCE($9, is_available),
         stock_quantity = CASE WHEN $10::boolean THEN $11 ELSE stock_quantity END,
         is_sold_out = COALESCE($12, is_sold_out),
         tags = CASE WHEN $13::boolean THEN $14::jsonb ELSE tags END,
         discount_percent = COALESCE($15, discount_percent),
         description = CASE WHEN $16::boolean THEN $17 ELSE description END,
         image_key = CASE WHEN $18::boolean THEN $19 ELSE image_key END,
         updated_at = now()
     WHERE id = $1 AND venue_id = $2
     RETURNING *`,
    [
      itemId,
      venue.id,
      input.name ?? null,
      input.category ?? null,
      input.cuisine ?? null,
      input.price_inr ?? null,
      input.prep_minutes ?? null,
      input.is_veg ?? null,
      effectiveAvail ?? null,
      input.stock_quantity !== undefined,
      input.stock_quantity ?? null,
      effectiveSoldOut ?? null,
      input.tags !== undefined,
      JSON.stringify(input.tags ?? []),
      input.discount_percent ?? null,
      input.description !== undefined,
      input.description ?? null,
      input.image_key !== undefined,
      input.image_key ?? null,
    ]
  );

  if (!res.rows[0]) {
    throw notFoundError('Menu item not found.');
  }
  if (venue.college_id) {
    liveSyncBus.emitToCollege(venue.college_id, 'venue_sync', { venue_id: venue.id, reason: 'menu_updated' });
  }
  return mapMenuItem(res.rows[0]);
}

export async function deleteVendorMenuItem(
  db: DbHandle,
  actorUserId: string,
  itemId: string
): Promise<void> {
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Store not found.');
  if (!rights.can_edit_menu) throw forbiddenError('Your role does not permit removing menu items.');

  const res = await db.query(
    `DELETE FROM vendor_menu_items WHERE id = $1 AND venue_id = $2`,
    [itemId, venue.id]
  );
  if ((res.rowCount ?? 0) === 0) {
    throw notFoundError('Menu item not found.');
  }
}

export async function updateVendorOrderStatus(
  db: DbHandle,
  actorUserId: string,
  orderId: string,
  rawInput: unknown
): Promise<CampusOrder> {
  const input = UpdateCampusOrderStatusRequestSchema.parse(rawInput);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Store not found.');
  if (!rights.can_manage_orders) throw forbiddenError('Your role does not permit updating order status.');

  const res = await db.query<OrderRow>(
    `UPDATE campus_orders
     SET status = $3, updated_at = now()
     WHERE id = $1 AND venue_id = $2
     RETURNING *`,
    [orderId, venue.id, input.status]
  );
  const row = res.rows[0];
  if (!row) throw notFoundError('Order not found for your store.');

  const mapped = mapOrder(row);
  const statusHuman: Record<CampusOrder['status'], string> = {
    placed: 'Placed',
    preparing: 'Preparing your food now',
    ready_for_pickup: `Ready for pickup (Code: ${mapped.pickup_code})`,
    picked_up: 'Picked up — enjoy your meal!',
    cancelled: 'Cancelled by store',
  };
  void createNotification(db, {
    recipientUserId: mapped.student_user_id,
    category: 'order_status',
    title: `${mapped.order_number ?? mapped.pickup_code} · ${venue.name}`,
    body: statusHuman[mapped.status] ?? mapped.status,
    payload: { order_id: mapped.id, order_number: mapped.order_number, status: mapped.status },
    sseEvent: 'order_sync',
  });
  return mapped;
}

export async function decidePartnerTableReservation(
  db: DbHandle,
  actorUserId: string,
  tableId: string,
  rawInput: unknown
): Promise<OpenTablePublicSummary> {
  const input = PartnerTableReservationDecisionRequestSchema.parse(rawInput);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Store not found.');
  if (!rights.can_manage_orders && rights.staff_role !== 'owner' && rights.staff_role !== 'manager') {
    throw forbiddenError('Your staff role cannot manage AfterClass table reservations.');
  }

  const trimmedReason = input.decline_reason?.trim() ?? null;
  if (input.decision === 'decline' && (!trimmedReason || trimmedReason.length < 4)) {
    throw validationError('Please select or type a reason before confirming reservation decline.');
  }

  const nextStatus =
    input.decision === 'accept'
      ? 'accepted'
      : input.decision === 'acknowledge'
      ? 'acknowledged'
      : 'declined';

  const res = await db.query<OpenTableRecord>(
    `UPDATE open_tables t
     SET partner_ack_status = $3,
         partner_decline_reason = CASE WHEN $3 = 'declined' THEN $4 ELSE NULL END,
         partner_responded_at = now(),
         partner_responded_by = $5,
         updated_at = now()
     FROM users u
     WHERE t.id = $1
       AND t.partner_venue_id = $2
       AND u.id = t.host_user_id
     RETURNING
       t.id, t.title, t.host_user_id, u.display_name AS host_display_name,
       t.start_at, t.end_at, t.expires_at, t.area_id, t.area_label,
       t.cuisine, t.budget_band, t.capacity, t.accepted_guest_count,
       t.visibility, t.house_rules, t.venue_note, t.status,
       t.show_on_map, t.map_lat, t.map_lng, t.is_demo,
       t.college_id, t.campus_spot_id, t.custom_spot_name, t.target_audience,
       t.partner_venue_id, $6::text AS partner_venue_name,
       t.partner_ack_status, t.partner_decline_reason,
       t.created_at`,
    [tableId, venue.id, nextStatus, trimmedReason, actorUserId, venue.name]
  );

  const row = res.rows[0];
  if (!row) {
    throw notFoundError('Table reservation not found for your store.');
  }

  const actionTitle =
    nextStatus === 'accepted'
      ? `${venue.name} accepted your table reservation`
      : nextStatus === 'acknowledged'
      ? `${venue.name} noted your AfterClass table`
      : `${venue.name} couldn't host "${row.title}"`;
  const actionBody =
    nextStatus === 'declined'
      ? `Reason: ${trimmedReason}. You can pick another nearby spot or host casually.`
      : `Reserved group spot for "${row.title}" is ${nextStatus}.`;

  void createNotification(db, {
    recipientUserId: row.host_user_id,
    category: 'afterclass_venue_response',
    title: actionTitle,
    body: actionBody,
    payload: {
      table_id: row.id,
      venue_id: venue.id,
      partner_ack_status: nextStatus,
      decline_reason: trimmedReason,
    },
    sseEvent: 'afterclass_sync',
  });

  if (row.college_id) {
    liveSyncBus.emitToCollege(row.college_id, 'afterclass_sync', { table_id: row.id });
  }

  return projectOpenTableSummary(row, actorUserId, null);
}

export async function inviteVendorStaff(
  db: DbHandle,
  actorUserId: string,
  rawInput: unknown
): Promise<VendorStaffMember> {
  const input = InviteVendorStaffRequestSchema.parse(rawInput);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Create your store profile first before adding team rights.');
  if (rights.staff_role !== 'owner' && venue.owner_user_id !== actorUserId) {
    throw forbiddenError('Only the store owner can grant or edit team rights.');
  }

  const email = input.staff_email.trim().toLowerCase();
  const userLookup = await db.query<{ id: string }>(
    `SELECT id FROM users WHERE lower(email) = $1 LIMIT 1`,
    [email]
  );
  const matchedUserId = userLookup.rows[0]?.id ?? null;

  const res = await db.query<StaffRow>(
    `INSERT INTO vendor_staff_rights (
       venue_id, user_id, staff_email, staff_name, staff_role,
       can_manage_menu, can_manage_orders, can_toggle_store, can_view_insights
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (venue_id, staff_email) DO UPDATE SET
       user_id = COALESCE(EXCLUDED.user_id, vendor_staff_rights.user_id),
       staff_name = EXCLUDED.staff_name,
       staff_role = EXCLUDED.staff_role,
       can_manage_menu = EXCLUDED.can_manage_menu,
       can_manage_orders = EXCLUDED.can_manage_orders,
       can_toggle_store = EXCLUDED.can_toggle_store,
       can_view_insights = EXCLUDED.can_view_insights,
       updated_at = now()
     RETURNING *`,
    [
      venue.id,
      matchedUserId,
      email,
      input.staff_name,
      input.staff_role,
      input.can_manage_menu,
      input.can_manage_orders,
      input.can_toggle_store,
      input.can_view_insights,
    ]
  );

  return mapStaff(res.rows[0]);
}

export async function removeVendorStaff(
  db: DbHandle,
  actorUserId: string,
  staffId: string
): Promise<void> {
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);
  if (!venue) throw notFoundError('Store not found.');
  if (rights.staff_role !== 'owner' && venue.owner_user_id !== actorUserId) {
    throw forbiddenError('Only the store owner can revoke staff rights.');
  }

  await db.query(
    `DELETE FROM vendor_staff_rights
     WHERE id = $1 AND venue_id = $2 AND staff_role <> 'owner'`,
    [staffId, venue.id]
  );
}

export async function createCampusOrder(
  db: DbHandle,
  studentUserId: string,
  rawInput: unknown
): Promise<CampusOrder> {
  const input = CreateCampusOrderRequestSchema.parse(rawInput);
  let resolvedVenueId = input.venue_id ?? null;

  const { orderRow, partnerUserIds, collegeId } = await db.withTransaction(async (client) => {
    const buyerRes = await client.query<{ display_name: string; campus_persona: string | null }>(
      `SELECT display_name, campus_persona FROM users WHERE id = $1`,
      [studentUserId]
    );
    const studentName = buyerRes.rows[0]?.display_name ?? 'Campus Guest';
    const studentPersona = buyerRes.rows[0]?.campus_persona ?? 'student';

    if (!resolvedVenueId && input.venue_name) {
      const vLookup = await client.query<{ id: string }>(
        `SELECT id FROM vendor_venues WHERE lower(name) = lower($1) LIMIT 1`,
        [input.venue_name]
      );
      resolvedVenueId = vLookup.rows[0]?.id ?? null;
    }

    let venueOwnerAndStaff: string[] = [];
    let venueCollegeId: string | null = null;
    let resolvedVenueName = input.venue_name;

    if (resolvedVenueId) {
      const vRes = await client.query<VenueRow>(
        `SELECT * FROM vendor_venues WHERE id = $1 FOR UPDATE`,
        [resolvedVenueId]
      );
      const v = vRes.rows[0];
      if (!v) throw notFoundError('Selected shop or canteen was not found.');
      const st = v.shop_status ?? (v.is_open_now ? 'open' : 'temporarily_closed');
      if (st !== 'open' || !v.is_open_now) {
        throw validationError(
          st === 'permanently_closed'
            ? `${v.name} is permanently closed.`
            : `${v.name} is temporarily closed right now.${v.closure_reason ? ` (${v.closure_reason})` : ''}`
        );
      }
      resolvedVenueName = v.name;
      venueCollegeId = v.college_id ?? null;

      // Atomically verify & decrement inventory stock per ordered item
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      for (const line of input.items) {
        if (!uuidPattern.test(line.item_id)) continue;
        const mRes = await client.query<MenuItemRow>(
          `SELECT * FROM vendor_menu_items WHERE id = $1 AND venue_id = $2 FOR UPDATE`,
          [line.item_id, v.id]
        );
        const mi = mRes.rows[0];
        if (!mi) continue;
        if (mi.is_sold_out || !mi.is_available || mi.stock_quantity === 0) {
          throw validationError(`${mi.name} just sold out.`);
        }
        if (mi.stock_quantity !== null && mi.stock_quantity !== undefined) {
          if (mi.stock_quantity < line.qty) {
            throw validationError(`Only ${mi.stock_quantity} left for ${mi.name}.`);
          }
          const nextQty = mi.stock_quantity - line.qty;
          await client.query(
            `UPDATE vendor_menu_items
             SET stock_quantity = $2,
                 is_sold_out = ($2 <= 0),
                 is_available = ($2 > 0),
                 updated_at = now()
             WHERE id = $1`,
            [mi.id, nextQty]
          );
        }
      }

      const staffRes = await client.query<{ user_id: string | null }>(
        `SELECT user_id FROM vendor_staff_rights WHERE venue_id = $1 AND user_id IS NOT NULL`,
        [v.id]
      );
      venueOwnerAndStaff = Array.from(
        new Set([v.owner_user_id, ...staffRes.rows.map((s) => s.user_id).filter((x): x is string => Boolean(x))])
      );
    }

    const pickupCode = String(crypto.randomInt(1000, 9999));
    const seqRes = await client.query<{ num: string }>(
      `SELECT 'B2B-' || lpad(nextval('campus_order_number_seq')::text, 4, '0') AS num`
    );
    const orderNumber = seqRes.rows[0]?.num ?? `B2B-${pickupCode}`;

    const res = await client.query<OrderRow>(
      `INSERT INTO campus_orders (
         student_user_id, student_name, student_persona, order_number,
         venue_id, venue_name, items, total_inr, pickup_window_label, pickup_code, status, note
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,'placed',$11)
       RETURNING *`,
      [
        studentUserId,
        studentName,
        studentPersona,
        orderNumber,
        resolvedVenueId,
        resolvedVenueName,
        JSON.stringify(input.items),
        input.total_inr,
        input.pickup_window_label,
        pickupCode,
        input.note ?? null,
      ]
    );

    return {
      orderRow: res.rows[0],
      partnerUserIds: venueOwnerAndStaff,
      collegeId: venueCollegeId,
    };
  });

  const order = mapOrder(orderRow);
  const summaryItems = order.items.map((i) => `${i.qty}× ${i.name}`).join(', ');

  for (const pid of partnerUserIds) {
    void createNotification(db, {
      recipientUserId: pid,
      category: 'order_placed',
      title: `New Order ${order.order_number} from ${order.student_name}`,
      body: `${summaryItems} · ₹${order.total_inr} · Pickup: ${order.pickup_window_label}`,
      payload: { order },
      sseEvent: 'order_popup',
    });
  }

  void createNotification(db, {
    recipientUserId: studentUserId,
    category: 'order_status',
    title: `Order ${order.order_number} placed at ${order.venue_name}`,
    body: `Pickup PIN ${order.pickup_code} · ${order.pickup_window_label}`,
    payload: { order },
    sseEvent: 'order_sync',
  });

  if (collegeId) {
    liveSyncBus.emitToCollege(collegeId, 'venue_sync', { venue_id: resolvedVenueId, reason: 'stock_updated' });
  }

  return order;
}

export async function listStudentOrders(
  db: DbHandle,
  studentUserId: string
): Promise<CampusOrder[]> {
  const res = await db.query<OrderRow>(
    `SELECT * FROM campus_orders WHERE student_user_id = $1 ORDER BY created_at DESC LIMIT 25`,
    [studentUserId]
  );
  return res.rows.map(mapOrder);
}

function inrToBand(inr: number): BudgetBand {
  if (inr <= 100) return 'under_100';
  if (inr <= 200) return '100_200';
  if (inr <= 350) return '200_350';
  return '350_plus';
}

function venueMatchesUserLocations(
  v: VenueRow,
  filters: {
    collegeIds?: string[];
    locations?: SelectedLocation[];
    lat?: number;
    lng?: number;
  }
): boolean {
  const collegeSet = new Set((filters.collegeIds ?? []).filter(Boolean));
  for (const loc of filters.locations ?? []) {
    if (loc.college_id) collegeSet.add(loc.college_id);
  }
  const hasExplicitFilter =
    collegeSet.size > 0 ||
    (filters.locations && filters.locations.length > 0) ||
    (filters.lat !== undefined && filters.lng !== undefined);

  if (!hasExplicitFilter) return true;

  if (v.college_id && collegeSet.has(v.college_id)) return true;
  if (Array.isArray(v.service_areas)) {
    for (const sa of v.service_areas) {
      if (sa.college_id && collegeSet.has(sa.college_id)) return true;
    }
  }

  if (v.map_lat !== null && v.map_lng !== null) {
    const points: Array<{ lat: number; lng: number }> = [...(filters.locations ?? [])];
    if (filters.lat !== undefined && filters.lng !== undefined && Number.isFinite(filters.lat) && Number.isFinite(filters.lng)) {
      points.push({ lat: filters.lat, lng: filters.lng });
    }
    for (const pt of points) {
      if (haversineDistanceKm(v.map_lat, v.map_lng, pt.lat, pt.lng) <= 8.0) {
        return true;
      }
    }
  }

  return false;
}

export async function listPublicVendorVenues(
  db: DbHandle,
  filters?: {
    collegeIds?: string[];
    lat?: number;
    lng?: number;
    locations?: SelectedLocation[];
  }
): Promise<
  Array<{
    venue: VendorVenue;
    menu_items: VendorMenuItem[];
  }>
> {
  const venuesRes = await db.query<VenueRow>(
    `SELECT * FROM vendor_venues
     WHERE COALESCE(shop_status, 'open') <> 'permanently_closed'
     ORDER BY is_open_now DESC, updated_at DESC
     LIMIT 60`
  );
  const filteredVenues = venuesRes.rows.filter((v) =>
    venueMatchesUserLocations(v, filters ?? {})
  );
  if (filteredVenues.length === 0) return [];
  const venueIds = filteredVenues.map((v) => v.id);
  const itemsRes = await db.query<MenuItemRow>(
    `SELECT * FROM vendor_menu_items WHERE venue_id = ANY($1::uuid[]) ORDER BY is_sold_out ASC, is_available DESC, discount_percent DESC, price_inr ASC`,
    [venueIds]
  );
  const mapByVenue = new Map<string, VendorMenuItem[]>();
  for (const row of itemsRes.rows) {
    const arr = mapByVenue.get(row.venue_id) ?? [];
    arr.push(mapMenuItem(row));
    mapByVenue.set(row.venue_id, arr);
  }
  return filteredVenues.map((v) => ({
    venue: mapVenue(v),
    menu_items: mapByVenue.get(v.id) ?? [],
  }));
}

export async function fetchLiveVendorCandidates(
  db: DbHandle,
  filters: {
    area_id?: CampusZone | null;
    cuisine?: string | null;
    budget_band?: BudgetBand | null;
    college_ids?: string[];
    selected_locations?: SelectedLocation[];
  }
): Promise<RestaurantCandidate[]> {
  try {
    const venuesRes = await db.query<VenueRow>(
      `SELECT * FROM vendor_venues
       WHERE COALESCE(shop_status, 'open') <> 'permanently_closed'
       ORDER BY is_open_now DESC, updated_at DESC
       LIMIT 50`
    );
    const matchingVenues = venuesRes.rows.filter((v) =>
      venueMatchesUserLocations(v, {
        collegeIds: filters.college_ids,
        locations: filters.selected_locations,
      })
    );
    if (matchingVenues.length === 0) return [];

    const venueIds = matchingVenues.map((v) => v.id);
    const itemsRes = await db.query<MenuItemRow>(
      `SELECT * FROM vendor_menu_items WHERE venue_id = ANY($1::uuid[]) ORDER BY is_sold_out ASC, discount_percent DESC, price_inr ASC`,
      [venueIds]
    );

    const itemsByVenue = new Map<string, MenuItemRow[]>();
    for (const item of itemsRes.rows) {
      const arr = itemsByVenue.get(item.venue_id) ?? [];
      arr.push(item);
      itemsByVenue.set(item.venue_id, arr);
    }

    const mapped: RestaurantCandidate[] = [];
    for (const v of matchingVenues) {
      const items = itemsByVenue.get(v.id) ?? [];
      const activeItems = items.filter((i) => i.is_available && !i.is_sold_out && i.stock_quantity !== 0);
      const cuisines = Array.from(new Set(items.map((i) => i.cuisine).filter(Boolean)));
      const effectiveCuisines = cuisines.length > 0 ? cuisines : ['south_indian', 'quick_bites'];
      const minPriceInr =
        activeItems.length > 0
          ? Math.min(...activeItems.map((i) => Math.max(10, Math.round(i.price_inr * (1 - i.discount_percent / 100)))))
          : items.length > 0
          ? Math.min(...items.map((i) => i.price_inr))
          : 120;
      const band = inrToBand(minPriceInr);
      const maxPrep = activeItems.length > 0 ? Math.min(v.avg_prep_minutes, ...activeItems.map((i) => i.prep_minutes)) : v.avg_prep_minutes;
      const extraDelay = v.busy_mode === 'busy' ? 6 : 0;

      if (filters.cuisine && !effectiveCuisines.includes(filters.cuisine)) {
        continue;
      }

      const dietary: string[] = [];
      if (v.veg_friendly || items.some((i) => i.is_veg)) dietary.push('veg');
      const st = v.shop_status ?? (v.is_open_now ? 'open' : 'temporarily_closed');

      mapped.push({
        candidate_id: `vendor_${v.id}`,
        name: v.name,
        cuisines: effectiveCuisines,
        dietary_tags: dietary,
        estimated_price_minor: minPriceInr * 100,
        currency: 'INR',
        budget_band: band,
        estimated_total_minutes: Math.max(5, maxPrep + 4 + extraDelay),
        area_id: v.campus_zone_id,
        is_available: st === 'open' && v.is_open_now && v.busy_mode !== 'paused',
        freshness: 'provider_live',
        provider_updated_at: new Date().toISOString(),
        provider_url: null,
      });
    }

    return mapped;
  } catch {
    return [];
  }
}
