const PARTNER_TOKEN_KEY = "bell2bite_partner_token_v1";

export interface PartnerUser {
  id: string;
  display_name: string;
  email: string | null;
  email_verified?: boolean;
  role: string;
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
  address_line: string;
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
  discount_percent: number;
  description: string | null;
}

export interface CampusOrder {
  id: string;
  student_name?: string;
  venue_name: string;
  items: Array<{ item_id: string; name: string; qty: number; unit_price_inr: number }>;
  total_inr: number;
  pickup_window_label: string;
  pickup_code: string;
  status: "placed" | "preparing" | "ready_for_pickup" | "picked_up" | "cancelled";
  note: string | null;
  created_at: string;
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

export interface VendorDashboard {
  user: PartnerUser;
  venue: VendorVenue | null;
  menu_items: VendorMenuItem[];
  orders: CampusOrder[];
  staff: VendorStaffMember[];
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
  register: (payload: { display_name: string; email: string; password: string }) =>
    partnerFetch<{
      status: string;
      email: string;
      delivery_channel: "smtp" | "preview_fallback";
      preview_otp?: string;
      message: string;
    }>("/v1/auth/register", {
      method: "POST",
      auth: false,
      body: { ...payload, account_type: "vendor" },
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

  upsertVenue: (payload: {
    name: string;
    venue_type: VendorVenue["venue_type"];
    campus_zone_id: string;
    address_line: string;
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
