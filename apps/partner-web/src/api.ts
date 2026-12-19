const PARTNER_TOKEN_KEY = "bell2bite_partner_token_v1";

export interface SelectedLocation {
  id: string;
  label: string;
  college_id?: string | null;
  college_name?: string | null;
  spot_id?: string | null;
  lat: number;
  lng: number;
}

export interface PlaceCandidate {
  source: string;
  college_id?: string | null;
  osm_place_id?: string | null;
  name: string;
  place_label: string;
  city_or_village?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  country: string;
  lat: number;
  lng: number;
  spots_count?: number;
  venues_count?: number;
}

export interface CampusSpot {
  id: string;
  college_id: string;
  name: string;
  category: "gate" | "canteen_hub" | "academic_block" | "hostel_hub" | "landmark";
  map_lat: number;
  map_lng: number;
  description: string | null;
  is_official: boolean;
  created_at: string;
}

export interface CollegeSummary {
  id: string;
  name: string;
  short_name?: string | null;
  place_label: string;
  city_or_village?: string | null;
  district?: string | null;
  state?: string | null;
  lat: number;
  lng: number;
  admin_user_id?: string | null;
  admin_verified?: boolean;
  spots?: CampusSpot[];
}

export interface PartnerUser {
  id: string;
  display_name: string;
  email: string | null;
  email_verified?: boolean;
  role: string;
  primary_college_id?: string | null;
  managed_college_id?: string | null;
  campus_name?: string | null;
}

export interface VendorRights {
  staff_role: "owner" | "manager" | "cashier" | "viewer";
  can_edit_menu: boolean;
  can_manage_orders: boolean;
  can_toggle_store: boolean;
  can_view_insights: boolean;
}

export interface VendorVenue {
  id: string;
  owner_user_id: string;
  name: string;
  venue_type: "shop" | "canteen" | "restaurant" | "food_booth";
  campus_zone_id: string;
  college_id?: string | null;
  college_name?: string | null;
  campus_spot_id?: string | null;
  campus_spot_name?: string | null;
  exact_landmark?: string | null;
  service_areas?: SelectedLocation[];
  shop_status?: "open" | "temporarily_closed" | "permanently_closed";
  closure_reason?: string | null;
  address_line: string;
  map_lat: number | null;
  map_lng: number | null;
  opening_time: string;
  closing_time: string;
  avg_prep_minutes: number;
  is_open_now: boolean;
  busy_mode: "normal" | "busy" | "paused";
  veg_friendly: boolean;
  contact_phone: string | null;
  banner_tagline: string | null;
  description: string | null;
}

export interface VendorMenuItem {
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
  discount_percent: number;
  description: string | null;
}

export interface CampusOrder {
  id: string;
  order_number?: string;
  student_name?: string;
  student_persona?: string | null;
  venue_name: string;
  items: Array<{ item_id: string; name: string; qty: number; unit_price_inr: number }>;
  total_inr: number;
  pickup_window_label: string;
  pickup_code: string;
  status: "placed" | "preparing" | "ready_for_pickup" | "picked_up" | "cancelled";
  note: string | null;
  created_at: string;
}

export interface TableReservationItem {
  id: string;
  title: string;
  host_display_name: string;
  start_at: string;
  area_label: string;
  custom_spot_name?: string | null;
  capacity: number;
  seats_taken: number;
  cuisine: string;
  partner_ack_status?: "none" | "pending" | "acknowledged" | "accepted" | "declined";
  partner_decline_reason?: string | null;
}

export interface VendorStaffMember {
  id: string;
  staff_email: string;
  staff_name: string;
  staff_role: "owner" | "manager" | "cashier" | "viewer";
  can_manage_menu: boolean;
  can_manage_orders: boolean;
  can_toggle_store: boolean;
  can_view_insights: boolean;
}

export interface NotificationItem {
  id: string;
  category: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface VendorDashboard {
  user: PartnerUser;
  venue: VendorVenue | null;
  menu_items: VendorMenuItem[];
  orders: CampusOrder[];
  staff: VendorStaffMember[];
  reservations?: TableReservationItem[];
  managed_college?: CollegeSummary | null;
  college_spots?: CampusSpot[];
  unread_notifications_count?: number;
  my_rights: VendorRights;
  summary: {
    today_orders_count: number;
    active_orders_count: number;
    today_revenue_inr: number;
    active_menu_count: number;
  };
}

let cachedApiBase = "";

export async function resolveApiBase(): Promise<string> {
  if (cachedApiBase) return cachedApiBase;
  try {
    const res = await fetch("/api/config", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.coreApiUrl) {
        cachedApiBase = String(data.coreApiUrl).replace(/\/+$/, "");
        return cachedApiBase;
      }
    }
  } catch {
    // fallback below
  }
  cachedApiBase = "https://bell2bite-core-api-zd2i5ijpdq-uc.a.run.app";
  return cachedApiBase;
}

export function getPartnerToken(): string | null {
  return localStorage.getItem(PARTNER_TOKEN_KEY);
}

export function setPartnerToken(token: string) {
  localStorage.setItem(PARTNER_TOKEN_KEY, token);
}

export function clearPartnerToken() {
  localStorage.removeItem(PARTNER_TOKEN_KEY);
}

async function partnerFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> {
  const baseUrl = await resolveApiBase();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth !== false) {
    const token = getPartnerToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (res.status === 401 && options.auth !== false) {
      clearPartnerToken();
    }
    throw new Error(json?.error?.message || `Action failed (${res.status}). Please try again.`);
  }
  return json as T;
}

export const partnerApi = {
  register: (payload: {
    display_name: string;
    email: string;
    password: string;
    account_type?: "vendor" | "university_admin";
  }) =>
    partnerFetch<{
      status: string;
      email: string;
      delivery_channel: "smtp" | "preview_fallback";
      preview_otp?: string;
      message: string;
    }>("/v1/auth/register", {
      method: "POST",
      auth: false,
      body: { ...payload, account_type: payload.account_type ?? "vendor" },
    }),

  verifyEmail: (email: string, otp: string) =>
    partnerFetch<{ access_token: string; user: PartnerUser }>("/v1/auth/verify-email", {
      method: "POST",
      auth: false,
      body: { email, otp, account_type: "vendor" },
    }),

  resendOtp: (email: string, purpose: "vendor_verify" | "password_reset") =>
    partnerFetch<{ preview_otp?: string; message: string }>("/v1/auth/resend-otp", {
      method: "POST",
      auth: false,
      body: { email, purpose },
    }),

  login: (email: string, password: string) =>
    partnerFetch<{ access_token: string; user: PartnerUser }>("/v1/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password, portal: "vendor" },
    }),

  forgotPassword: (email: string) =>
    partnerFetch<{ preview_otp?: string; message: string }>("/v1/auth/forgot-password", {
      method: "POST",
      auth: false,
      body: { email },
    }),

  resetPassword: (email: string, otp: string, new_password: string) =>
    partnerFetch<{ access_token: string; user: PartnerUser }>("/v1/auth/reset-password", {
      method: "POST",
      auth: false,
      body: { email, otp, new_password },
    }),

  dashboard: () => partnerFetch<VendorDashboard>("/v1/vendor/dashboard"),

  searchPlaces: (q: string, coords?: { lat: number; lng: number }) => {
    const sp = new URLSearchParams({ q });
    if (coords) {
      sp.set("lat", String(coords.lat));
      sp.set("lng", String(coords.lng));
    }
    return partnerFetch<{ items: PlaceCandidate[] }>(`/v1/places/search?${sp.toString()}`, { auth: false });
  },

  reversePlace: (lat: number, lng: number) =>
    partnerFetch<{ item: PlaceCandidate | null }>(`/v1/places/reverse?lat=${lat}&lng=${lng}`, { auth: false }),

  resolveCollege: (payload: {
    name: string;
    place_label: string;
    osm_place_id?: string | null;
    city_or_village?: string | null;
    district?: string | null;
    state?: string | null;
    pincode?: string | null;
    country?: string;
    lat: number;
    lng: number;
    claim_as_admin?: boolean;
  }) => partnerFetch<CollegeSummary>("/v1/colleges/resolve", { method: "POST", body: payload }),

  listSpots: (collegeId: string) =>
    partnerFetch<{ items: CampusSpot[] }>(`/v1/colleges/${encodeURIComponent(collegeId)}/spots`, { auth: false }),

  addSpot: (
    collegeId: string,
    payload: {
      name: string;
      category: CampusSpot["category"];
      map_lat: number;
      map_lng: number;
      description?: string | null;
    }
  ) => partnerFetch<CampusSpot>(`/v1/colleges/${encodeURIComponent(collegeId)}/spots`, { method: "POST", body: payload }),

  deleteSpot: (collegeId: string, spotId: string) =>
    partnerFetch<void>(`/v1/colleges/${encodeURIComponent(collegeId)}/spots/${encodeURIComponent(spotId)}`, {
      method: "DELETE",
    }),

  upsertVenue: (payload: {
    name: string;
    venue_type: VendorVenue["venue_type"];
    campus_zone_id: string;
    college_id?: string | null;
    college_name?: string | null;
    campus_spot_id?: string | null;
    campus_spot_name?: string | null;
    exact_landmark?: string | null;
    service_areas?: SelectedLocation[];
    shop_status?: "open" | "temporarily_closed" | "permanently_closed";
    closure_reason?: string | null;
    address_line: string;
    map_lat?: number | null;
    map_lng?: number | null;
    opening_time: string;
    closing_time: string;
    avg_prep_minutes: number;
    is_open_now: boolean;
    busy_mode: VendorVenue["busy_mode"];
    veg_friendly: boolean;
    contact_phone?: string | null;
    banner_tagline?: string | null;
    description?: string | null;
  }) => partnerFetch<VendorVenue>("/v1/vendor/venue", { method: "PUT", body: payload }),

  createMenuItem: (payload: {
    name: string;
    category: string;
    cuisine: string;
    price_inr: number;
    prep_minutes: number;
    is_veg: boolean;
    is_available: boolean;
    stock_quantity?: number | null;
    is_sold_out?: boolean;
    discount_percent: number;
    description?: string | null;
  }) => partnerFetch<VendorMenuItem>("/v1/vendor/menu-items", { method: "POST", body: payload }),

  updateMenuItem: (itemId: string, patch: Partial<VendorMenuItem>) =>
    partnerFetch<VendorMenuItem>(`/v1/vendor/menu-items/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      body: patch,
    }),

  deleteMenuItem: (itemId: string) =>
    partnerFetch<void>(`/v1/vendor/menu-items/${encodeURIComponent(itemId)}`, { method: "DELETE" }),

  updateOrderStatus: (orderId: string, status: CampusOrder["status"]) =>
    partnerFetch<CampusOrder>(`/v1/vendor/orders/${encodeURIComponent(orderId)}`, {
      method: "PATCH",
      body: { status },
    }),

  decideReservation: (
    tableId: string,
    decision: "acknowledge" | "accept" | "decline",
    declineReason?: string
  ) =>
    partnerFetch<TableReservationItem>(
      `/v1/vendor/reservations/${encodeURIComponent(tableId)}/decision`,
      {
        method: "POST",
        body: { decision, ...(declineReason ? { decline_reason: declineReason } : {}) },
      }
    ),

  notifications: () =>
    partnerFetch<{ items: NotificationItem[]; unread_count: number }>("/v1/notifications"),

  markAllNotificationsRead: () =>
    partnerFetch<{ ok: boolean }>("/v1/notifications/read-all", { method: "POST" }),

  inviteStaff: (payload: {
    staff_name: string;
    staff_email: string;
    staff_role: VendorStaffMember["staff_role"];
    can_manage_menu: boolean;
    can_manage_orders: boolean;
    can_toggle_store: boolean;
    can_view_insights: boolean;
  }) => partnerFetch<VendorStaffMember>("/v1/vendor/staff", { method: "POST", body: payload }),

  removeStaff: (staffId: string) =>
    partnerFetch<void>(`/v1/vendor/staff/${encodeURIComponent(staffId)}`, { method: "DELETE" }),
};
