export type DietaryPreference = "ALL" | "VEG" | "VEGAN" | "HIGH_PROTEIN" | "JAIN";
export type SourceMode = "swiggy_mcp" | "demo_swiggy_adapter";
export type ScoreBand = "HIGH" | "GOOD" | "TIGHT";
export type JoinRequestStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";
export type DemoAccountKey = "maya" | "arjun" | "rohan" | "canteen_partner";
export type CampusPersona = "student" | "teacher" | "staff";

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
  spots?: CampusSpot[];
}

export interface NotificationItem {
  id: string;
  recipient_user_id: string;
  category: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface UserProfile {
  id: string;
  display_name: string;
  email?: string | null;
  email_verified?: boolean;
  onboarding_completed?: boolean;
  campus: string;
  campus_name?: string | null;
  campus_persona?: CampusPersona;
  primary_college_id?: string | null;
  selected_locations?: SelectedLocation[];
  department_or_batch?: string | null;
  phone?: string | null;
  campus_zone_id?: string | null;
  role?: "student" | "partner_viewer" | "admin";
  dietary: DietaryPreference;
  budget_band_inr: number;
  favorite_cuisines: string[];
  safety_buffer_minutes: number;
  consents: {
    afterclass_opt_in: boolean;
    cravegraph_analytics_opt_in: boolean;
    ai_assist_consent?: boolean;
  };
}

export interface TimetableSlot {
  id: string;
  weekday: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  course_code: string;
  course_title: string;
  building_zone: string;
  campus_zone?: string | null;
}

export interface MealWindow {
  id: string;
  label: string;
  start_time: string;
  end_time: string;
  total_gap_minutes: number;
  safety_buffer_minutes: number;
  usable_minutes: number;
  next_class_title: string;
  next_class_time: string;
  is_active: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  price_inr: number;
  is_veg: boolean;
  is_available?: boolean;
  stock_quantity?: number | null;
  is_sold_out?: boolean;
  calories_approx?: number;
  prep_minutes: number;
  discount_percent?: number;
  tags: string[];
}

export interface FoodCandidate {
  id: string;
  venue_id?: string;
  restaurant_name: string;
  venue_type_label?: string;
  area_zone: string;
  area_id?: string;
  college_id?: string | null;
  college_name?: string | null;
  campus_spot_name?: string | null;
  exact_landmark?: string | null;
  map_lat?: number | null;
  map_lng?: number | null;
  shop_status?: "open" | "temporarily_closed" | "permanently_closed";
  closure_reason?: string | null;
  cuisines: string[];
  is_veg_friendly: boolean;
  rating: number;
  prep_minutes: number;
  delivery_minutes: number;
  distance_km: number;
  price_for_one_inr: number;
  budget_band?: string;
  is_available: boolean;
  unavailable_reason?: string;
  source_mode: SourceMode;
  freshness_label: string;
  fetched_at: string;
  swiggy_deeplink?: string;
  menu_highlights: MenuItem[];
}

export interface RankedFoodCandidate extends FoodCandidate {
  rank: number;
  score: number;
  score_band: ScoreBand;
  fits_window: boolean;
  total_eta_minutes: number;
  buffer_remaining_minutes: number;
  reason_codes: string[];
  reason_labels: string[];
}

export interface OpenTableJoinRequest {
  id: string;
  table_id: string;
  requester_name: string;
  requester_note: string;
  status: JoinRequestStatus;
  created_at: string;
}

export interface OpenTable {
  id: string;
  host_user_id?: string;
  host_name: string;
  host_badge: string;
  title: string;
  meal_time_label: string;
  cuisine: string;
  budget_band_inr: number;
  budget_band?: string;
  coarse_area: string;
  area_id?: string;
  max_seats: number;
  filled_seats: number;
  status: "OPEN" | "FULL" | "CANCELLED" | "EXPIRED" | "COMPLETED";
  is_mine: boolean;
  viewer_request_status?: string | null;
  venue_note?: string | null;
  house_rules?: string | null;
  show_on_map?: boolean;
  map_lat?: number | null;
  map_lng?: number | null;
  is_demo?: boolean;
  college_id?: string | null;
  campus_spot_id?: string | null;
  custom_spot_name?: string | null;
  target_audience?: "students_primary" | "all_campus";
  partner_venue_id?: string | null;
  partner_venue_name?: string | null;
  partner_ack_status?: "none" | "pending" | "acknowledged" | "accepted" | "declined";
  partner_decline_reason?: string | null;
  requests: OpenTableJoinRequest[];
}

export interface CampusOrderRecord {
  id: string;
  order_number?: string;
  student_name?: string;
  student_persona?: string | null;
  venue_id: string | null;
  venue_name: string;
  items: Array<{ item_id: string; name: string; qty: number; unit_price_inr: number }>;
  total_inr: number;
  pickup_window_label: string;
  pickup_code: string;
  status: "placed" | "preparing" | "ready_for_pickup" | "picked_up" | "cancelled";
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface CraveGraphInsight {
  period_label: string;
  cohort_label: string;
  min_cohort_threshold: number;
  source_label: string;
  is_synthetic_fixture: boolean;
  limitations_note: string;
  suppressed_cohorts_count: number;
  top_cuisines: { cuisine: string; share_pct: number; demand_band: string }[];
  peak_windows: { time_bucket: string; order_index: number; avg_budget_inr: number }[];
  budget_bands: { label: string; pct: number }[];
}

export interface VendorVenuePublic {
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

export interface VendorMenuItemPublic {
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
  image_key: string | null;
}

export interface SwiggyMcpConnectionStatus {
  connected: boolean;
  status: "connected" | "expired" | "disconnected";
  mcp_endpoint: string;
  scopes: string;
  expires_at: string | null;
  last_used_at: string | null;
}
