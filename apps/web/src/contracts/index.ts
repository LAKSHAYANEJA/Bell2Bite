export type DietaryPreference = "ALL" | "VEG" | "VEGAN" | "HIGH_PROTEIN" | "JAIN";
export type SourceMode = "swiggy_mcp" | "demo_swiggy_adapter";
export type ScoreBand = "HIGH" | "GOOD" | "TIGHT";
export type JoinRequestStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

export interface UserProfile {
  id: string;
  display_name: string;
  campus: string;
  dietary: DietaryPreference;
  budget_band_inr: number;
  favorite_cuisines: string[];
  safety_buffer_minutes: number;
  consents: {
    afterclass_opt_in: boolean;
    cravegraph_analytics_opt_in: boolean;
  };
}

export interface TimetableSlot {
  id: string;
  weekday: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  course_code: string;
  course_title: string;
  building_zone: string;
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
  calories_approx?: number;
  prep_minutes: number;
  tags: string[];
}

export interface FoodCandidate {
  id: string;
  restaurant_name: string;
  area_zone: string;
  cuisines: string[];
  is_veg_friendly: boolean;
  rating: number;
  prep_minutes: number;
  delivery_minutes: number;
  distance_km: number;
  price_for_one_inr: number;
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
  host_name: string;
  host_badge: string;
  title: string;
  meal_time_label: string;
  cuisine: string;
  budget_band_inr: number;
  coarse_area: string;
  max_seats: number;
  filled_seats: number;
  status: "OPEN" | "FULL" | "CANCELLED";
  is_mine: boolean;
  requests: OpenTableJoinRequest[];
}

export interface CraveGraphInsight {
  period_label: string;
  cohort_label: string;
  min_cohort_threshold: number;
  source_label: string;
  is_synthetic_fixture: boolean;
  limitations_note: string;
  suppressed_cohorts_count: number;
  top_cuisines: Array<{ cuisine: string; share_pct: number; demand_band: string }>;
  peak_windows: Array<{ time_bucket: string; order_index: number; avg_budget_inr: number }>;
  budget_bands: Array<{ label: string; pct: number }>;
}
