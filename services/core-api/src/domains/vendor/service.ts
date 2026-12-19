import crypto from 'node:crypto';
import {
  CreateCampusOrderRequestSchema,
  InviteVendorStaffRequestSchema,
  UpdateCampusOrderStatusRequestSchema,
  UpsertVendorMenuItemRequestSchema,
  UpsertVendorVenueRequestSchema,
  type BudgetBand,
  type CampusOrder,
  type CampusZone,
  type RestaurantCandidate,
  type VendorDashboardResponse,
  type VendorMenuItem,
  type VendorRights,
  type VendorStaffMember,
  type VendorStaffRole,
  type VendorVenue,
} from '@bell2bite/contracts';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { forbiddenError, notFoundError } from '../../errors.js';
import { AREA_COORDS } from '../open-tables/constants.js';
import { getMe } from '../users/service.js';

interface VenueRow {
  id: string;
  owner_user_id: string;
  name: string;
  venue_type: VendorVenue['venue_type'];
  campus_zone_id: CampusZone;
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
  student_user_id: string;
  student_name?: string;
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
  return {
    id: r.id,
    owner_user_id: r.owner_user_id,
    name: r.name,
    venue_type: r.venue_type,
    campus_zone_id: r.campus_zone_id,
    address_line: r.address_line,
    map_lat: r.map_lat,
    map_lng: r.map_lng,
    opening_time: r.opening_time,
    closing_time: r.closing_time,
    avg_prep_minutes: r.avg_prep_minutes,
    is_open_now: r.is_open_now,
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
  return {
    id: r.id,
    venue_id: r.venue_id,
    name: r.name,
    category: r.category,
    cuisine: r.cuisine,
    price_inr: r.price_inr,
    prep_minutes: r.prep_minutes,
    is_veg: r.is_veg,
    is_available: r.is_available,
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
    student_user_id: r.student_user_id,
    student_name: r.student_name,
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

export async function getVendorDashboard(
  db: DbHandle,
  actorUserId: string
): Promise<VendorDashboardResponse> {
  const me = await getMe(db, actorUserId);
  const { venue, rights } = await resolveActorVenueAndRights(db, actorUserId);

  if (!venue) {
    return {
      user: me.user,
      venue: null,
      menu_items: [],
      orders: [],
      staff: [],
      my_rights: rights,
      summary: {
        today_orders_count: 0,
        active_orders_count: 0,
        today_revenue_inr: 0,
        active_menu_count: 0,
      },
    };
  }

  const [menuRes, ordersRes, staffRes] = await Promise.all([
    db.query<MenuItemRow>(
      `SELECT * FROM vendor_menu_items WHERE venue_id = $1 ORDER BY created_at DESC`,
      [venue.id]
    ),
    db.query<OrderRow>(
      `SELECT o.*, u.display_name AS student_name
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
  ]);

  const menuItems = menuRes.rows.map(mapMenuItem);
  const orders = ordersRes.rows.map(mapOrder);
  const staff = staffRes.rows.map(mapStaff);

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
    my_rights: rights,
    summary: {
      today_orders_count: todayOrders.length,
      active_orders_count: orders.filter(
        (o) => o.status === 'placed' || o.status === 'preparing' || o.status === 'ready_for_pickup'
      ).length,
      today_revenue_inr: todayOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.total_inr, 0),
      active_menu_count: menuItems.filter((m) => m.is_available).length,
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

  const saved = await db.withTransaction(async (client) => {
    if (venue) {
      const updated = await client.query<VenueRow>(
        `UPDATE vendor_venues
         SET name = $2,
             venue_type = $3,
             campus_zone_id = $4,
             address_line = $5,
             map_lat = $6,
             map_lng = $7,
             opening_time = $8,
             closing_time = $9,
             avg_prep_minutes = $10,
             is_open_now = $11,
             busy_mode = $12,
             veg_friendly = $13,
             contact_phone = $14,
             banner_tagline = $15,
             description = $16,
             updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          venue.id,
          input.name,
          input.venue_type,
          input.campus_zone_id,
          input.address_line,
          lat,
          lng,
          input.opening_time,
          input.closing_time,
          input.avg_prep_minutes,
          input.is_open_now,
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
         owner_user_id, name, venue_type, campus_zone_id, address_line,
         map_lat, map_lng, opening_time, closing_time, avg_prep_minutes,
         is_open_now, busy_mode, veg_friendly, contact_phone, banner_tagline, description
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING *`,
      [
        actorUserId,
        input.name,
        input.venue_type,
        input.campus_zone_id,
        input.address_line,
        lat,
        lng,
        input.opening_time,
        input.closing_time,
        input.avg_prep_minutes,
        input.is_open_now,
        input.busy_mode,
        input.veg_friendly,
        input.contact_phone ?? null,
        input.banner_tagline ?? null,
        input.description ?? null,
      ]
    );
    const v = inserted.rows[0];

    await client.query(
      `UPDATE users SET onboarding_completed = true, campus_zone_id = COALESCE(campus_zone_id, $2), updated_at = now() WHERE id = $1`,
      [actorUserId, input.campus_zone_id]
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
  return mapVenue(saved);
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

  const res = await db.query<MenuItemRow>(
    `INSERT INTO vendor_menu_items (
       venue_id, name, category, cuisine, price_inr, prep_minutes,
       is_veg, is_available, discount_percent, description, image_key
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      venue.id,
      input.name,
      input.category,
      input.cuisine,
      input.price_inr,
      input.prep_minutes,
      input.is_veg,
      input.is_available,
      input.discount_percent,
      input.description ?? null,
      input.image_key ?? null,
    ]
  );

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

  const res = await db.query<MenuItemRow>(
    `UPDATE vendor_menu_items
     SET name = COALESCE($3, name),
         category = COALESCE($4, category),
         cuisine = COALESCE($5, cuisine),
         price_inr = COALESCE($6, price_inr),
         prep_minutes = COALESCE($7, prep_minutes),
         is_veg = COALESCE($8, is_veg),
         is_available = COALESCE($9, is_available),
         discount_percent = COALESCE($10, discount_percent),
         description = CASE WHEN $11::boolean THEN $12 ELSE description END,
         image_key = CASE WHEN $13::boolean THEN $14 ELSE image_key END,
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
      input.is_available ?? null,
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
  if (!res.rows[0]) throw notFoundError('Order not found for your store.');
  return mapOrder(res.rows[0]);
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

  if (!resolvedVenueId && input.venue_name) {
    const vLookup = await db.query<{ id: string }>(
      `SELECT id FROM vendor_venues WHERE lower(name) = lower($1) LIMIT 1`,
      [input.venue_name]
    );
    resolvedVenueId = vLookup.rows[0]?.id ?? null;
  }

  const pickupCode = `B2B-${crypto.randomInt(1000, 9999)}`;
  const res = await db.query<OrderRow>(
    `INSERT INTO campus_orders (
       student_user_id, venue_id, venue_name, items, total_inr, pickup_window_label, pickup_code, status, note
     ) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,'placed',$8)
     RETURNING *`,
    [
      studentUserId,
      resolvedVenueId,
      input.venue_name,
      JSON.stringify(input.items),
      input.total_inr,
      input.pickup_window_label,
      pickupCode,
      input.note ?? null,
    ]
  );

  return mapOrder(res.rows[0]);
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

export async function listPublicVendorVenues(db: DbHandle): Promise<
  Array<{
    venue: VendorVenue;
    menu_items: VendorMenuItem[];
  }>
> {
  const venuesRes = await db.query<VenueRow>(
    `SELECT * FROM vendor_venues WHERE busy_mode <> 'paused' ORDER BY is_open_now DESC, updated_at DESC LIMIT 30`
  );
  if (venuesRes.rows.length === 0) return [];
  const venueIds = venuesRes.rows.map((v) => v.id);
  const itemsRes = await db.query<MenuItemRow>(
    `SELECT * FROM vendor_menu_items WHERE venue_id = ANY($1::uuid[]) AND is_available = true ORDER BY discount_percent DESC, price_inr ASC`,
    [venueIds]
  );
  const mapByVenue = new Map<string, VendorMenuItem[]>();
  for (const row of itemsRes.rows) {
    const arr = mapByVenue.get(row.venue_id) ?? [];
    arr.push(mapMenuItem(row));
    mapByVenue.set(row.venue_id, arr);
  }
  return venuesRes.rows.map((v) => ({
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
  }
): Promise<RestaurantCandidate[]> {
  try {
    const venuesRes = await db.query<VenueRow>(
      `SELECT * FROM vendor_venues WHERE is_open_now = true AND busy_mode <> 'paused' ORDER BY updated_at DESC LIMIT 25`
    );
    if (venuesRes.rows.length === 0) return [];

    const venueIds = venuesRes.rows.map((v) => v.id);
    const itemsRes = await db.query<MenuItemRow>(
      `SELECT * FROM vendor_menu_items WHERE venue_id = ANY($1::uuid[]) AND is_available = true ORDER BY discount_percent DESC, price_inr ASC`,
      [venueIds]
    );

    const itemsByVenue = new Map<string, MenuItemRow[]>();
    for (const item of itemsRes.rows) {
      const arr = itemsByVenue.get(item.venue_id) ?? [];
      arr.push(item);
      itemsByVenue.set(item.venue_id, arr);
    }

    const mapped: RestaurantCandidate[] = [];
    for (const v of venuesRes.rows) {
      const items = itemsByVenue.get(v.id) ?? [];
      const cuisines = Array.from(new Set(items.map((i) => i.cuisine).filter(Boolean)));
      const effectiveCuisines = cuisines.length > 0 ? cuisines : ['south_indian', 'quick_bites'];
      const minPriceInr =
        items.length > 0
          ? Math.min(...items.map((i) => Math.max(10, Math.round(i.price_inr * (1 - i.discount_percent / 100)))))
          : 120;
      const band = inrToBand(minPriceInr);
      const maxPrep = items.length > 0 ? Math.min(v.avg_prep_minutes, ...items.map((i) => i.prep_minutes)) : v.avg_prep_minutes;
      const extraDelay = v.busy_mode === 'busy' ? 6 : 0;

      if (filters.area_id && v.campus_zone_id !== filters.area_id) {
        // Still allow nearby zones if needed, only filter strictly when cuisine matched or keep ranked by intelligence
      }
      if (filters.cuisine && !effectiveCuisines.includes(filters.cuisine)) {
        continue;
      }

      const dietary: string[] = [];
      if (v.veg_friendly || items.some((i) => i.is_veg)) dietary.push('veg');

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
        is_available: v.is_open_now && v.busy_mode !== 'paused',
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
