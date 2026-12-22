import type {
  CampusPersona,
  CraveGraphInsight,
  DietaryPreference,
  MealWindow,
  MenuItem,
  OpenTable,
  RankedFoodCandidate,
  SelectedLocation,
  TimetableSlot,
  VendorMenuItemPublic,
  VendorVenuePublic,
} from "@/contracts";

export interface CoreMeResponse {
  user: {
    id: string;
    display_name: string;
    email?: string | null;
    email_verified?: boolean;
    onboarding_completed?: boolean;
    campus_name?: string | null;
    campus_persona?: CampusPersona;
    primary_college_id?: string | null;
    selected_locations?: SelectedLocation[];
    department_or_batch?: string | null;
    phone?: string | null;
    campus_zone_id: string | null;
    role: "student" | "partner_viewer" | "admin";
    status: string;
    created_at: string;
  };
  preferences: {
    cuisine_preferences: string[];
    budget_band: string;
    max_budget_minor: number | null;
    currency: "INR";
    dietary_preferences: string[];
    default_safety_buffer_minutes: number;
    default_min_window_minutes: number;
  };
  consent: {
    analytics_consent: boolean;
    analytics_consent_updated_at: string | null;
    social_visibility_opt_in: boolean;
    ai_assist_consent: boolean;
    consent_version: string;
  };
}

export interface CoreTimetableSlot {
  id: string;
  weekday: string;
  start_time: string;
  end_time: string;
  label: string;
  course_code: string | null;
  campus_zone: string | null;
  is_active: boolean;
}

export interface CoreTimetableResponse {
  user_id: string;
  timezone: string;
  safety_buffer_minutes: number;
  min_window_minutes: number;
  timetable_version: number;
  updated_at: string | null;
  slots: CoreTimetableSlot[];
}

export interface CoreMealWindow {
  id: string;
  start: string;
  end: string;
  start_at: string;
  end_at: string;
  available_minutes: number;
  next_class_at: string | null;
  next_class_start_at: string | null;
  next_class_label: string | null;
  safety_buffer_minutes: number;
  calculation_version: string;
}

export interface CoreMealWindowsResponse {
  date: string;
  timezone: string;
  weekday: string;
  status: "calculated" | "free_day" | "no_timetable";
  calculation_version: string;
  timetable_version: number;
  cache_hit: boolean;
  computed_at: string;
  windows: CoreMealWindow[];
  short_gaps: Array<{
    start: string;
    end: string;
    raw_minutes: number;
    usable_minutes: number;
    next_class_at: string;
    reason: string;
  }>;
}

export interface CoreDiscoveryItem {
  candidate_id: string;
  name: string;
  cuisines: string[];
  dietary_tags: string[];
  estimated_price_minor: number;
  currency: "INR";
  budget_band: string;
  estimated_total_minutes: number;
  area_id: string;
  is_available: boolean;
  freshness: "provider_live" | "provider_cached" | "demo_fixture" | "provider_unavailable";
  provider_updated_at: string | null;
  provider_url?: string | null;
  score_band: "high" | "medium" | "low";
  reason_codes: string[];
  fits_meal_window: boolean;
}

export interface CoreDiscoveryResponse {
  date: string;
  meal_window: CoreMealWindow | null;
  items: CoreDiscoveryItem[];
  freshness: string;
  provider_mode: "live_mcp" | "demo_adapter" | "unavailable";
  model_version: string;
  fallback_used: boolean;
  generated_at: string;
}

export interface CoreOpenTableSummary {
  id: string;
  title: string;
  host_user_id: string;
  host_display_name: string;
  start_at: string;
  end_at: string | null;
  expires_at: string;
  area_id: string;
  area_label: string;
  cuisine: string;
  budget_band: string;
  capacity: number;
  seats_taken: number;
  remaining_seats: number;
  visibility: string;
  house_rules: string | null;
  status: "open" | "full" | "cancelled" | "expired" | "completed";
  viewer_is_host: boolean;
  viewer_request_status: string | null;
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
  created_at: string;
}

export interface CoreOpenTableDetail extends CoreOpenTableSummary {
  venue_note: string | null;
  accepted_participants: Array<{
    user_id: string;
    display_name: string;
    role: "host" | "guest";
  }>;
  join_requests: Array<{
    id: string;
    open_table_id: string;
    requester_id: string;
    requester_display_name: string;
    status: "pending" | "accepted" | "declined" | "cancelled" | "expired";
    note: string | null;
    created_at: string;
    decided_at: string | null;
  }>;
}

export interface CoreCraveGraphResponse {
  items: Array<{
    id: string;
    period: string;
    cohort_key: string;
    coarse_area: string;
    area_label: string;
    cuisine: string;
    time_bucket: string;
    budget_band: string;
    count_band: string;
    cohort_size_band: string;
    source: string;
    source_version: string;
    is_synthetic: boolean;
    freshness: string;
    computed_at: string;
    limitations: string;
  }>;
  pagination: { limit: number; offset: number; total: number; has_more: boolean };
  sort: string;
  suppression_summary: {
    min_cohort_threshold: number;
    suppressed_buckets_count: number;
    note: string;
  };
}

export interface CoreAssistantResponse {
  intent: string;
  structured_filters: {
    budget_band?: string | null;
    max_budget_minor?: number | null;
    cuisines?: string[];
    dietary_tags?: string[];
    area_id?: string | null;
  };
  clarification_needed: boolean;
  safe_response: string;
}

export function formatBreakMins(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export const ZONE_LABELS: Record<string, string> = {
  south_gate: "South Gate",
  north_quad: "North Quad",
  central_canteen: "Central Canteen",
  engineering_block: "Engineering Block",
  hostel_zone: "Hostel Zone",
  library_plaza: "Library Plaza",
};

export const ZONE_COORDS: Record<string, { lat: number; lng: number }> = {
  central_canteen: { lat: 28.545, lng: 77.1926 },
  north_quad: { lat: 28.5473, lng: 77.1918 },
  south_gate: { lat: 28.5426, lng: 77.1932 },
  engineering_block: { lat: 28.5462, lng: 77.1955 },
  hostel_zone: { lat: 28.5435, lng: 77.1889 },
  library_plaza: { lat: 28.5457, lng: 77.1904 },
};

const CUISINE_SLUG_TO_LABEL: Record<string, string> = {
  south_indian: "South Indian",
  north_indian: "North Indian",
  bowls: "Bowls",
  healthy: "Healthy",
  wraps: "Wraps",
  rolls: "Wraps",
  salads: "Salads",
  biryani: "Biryani",
  pizza: "Pizza",
  street_food: "Street Food",
  beverages: "Beverages",
  chinese: "Chinese",
  sandwiches: "Sandwiches",
};

const CUISINE_LABEL_TO_SLUG: Record<string, string> = {
  "South Indian": "south_indian",
  "North Indian": "north_indian",
  Bowls: "bowls",
  Healthy: "healthy",
  Wraps: "wraps",
  Salads: "salads",
  Biryani: "biryani",
  Pizza: "pizza",
  "Street Food": "street_food",
  Beverages: "beverages",
  Chinese: "chinese",
  Sandwiches: "sandwiches",
};

const TIME_BUCKET_META: Record<string, { label: string; avgInr: number }> = {
  breakfast_08_10: { label: "08:00–10:00", avgInr: 85 },
  midday_10_12: { label: "10:00–12:00", avgInr: 105 },
  lunch_12_14: { label: "12:00–14:00", avgInr: 135 },
  afternoon_14_16: { label: "14:00–16:00", avgInr: 115 },
  evening_16_19: { label: "16:00–19:00", avgInr: 120 },
  dinner_19_22: { label: "19:00–22:00", avgInr: 175 },
  late_22_00: { label: "22:00–00:00", avgInr: 190 },
};

const REASON_LABELS: Record<string, string> = {
  fits_time_window: "Fits break window",
  within_budget: "Within budget",
  matches_cuisine: "Matches favorites",
  matches_dietary: "Matches dietary",
  near_campus_zone: "Near your zone",
  fresh_provider_data: "Live Campus Kitchen",
  cached_provider_data: "Recently Updated",
  demo_fallback_data: "Featured Pick",
};

const VENUE_TYPE_LABELS: Record<string, string> = {
  shop: "Campus Shop",
  canteen: "Campus Canteen",
  restaurant: "Campus Restaurant",
  food_booth: "Food Booth",
};

const SAMPLE_MENUS: Record<string, MenuItem[]> = {
  rest_123: [
    { id: "m3", name: "Ghee Roast Masala Dosa", price_inr: 90, is_veg: true, calories_approx: 410, prep_minutes: 8, tags: ["Under ₹100"] },
    { id: "m4", name: "Idli Vada Filter Combo", price_inr: 75, is_veg: true, calories_approx: 320, prep_minutes: 6, tags: ["Express"] },
  ],
  rest_456: [
    { id: "m1", name: "Peri-Peri Paneer Rice Bowl", price_inr: 160, is_veg: true, calories_approx: 540, prep_minutes: 10, tags: ["High Protein"] },
    { id: "m2", name: "Harvest Veg Quinoa Bowl", price_inr: 145, is_veg: true, calories_approx: 450, prep_minutes: 9, tags: ["Vegan"] },
  ],
  rest_789: [
    { id: "m_thali", name: "Campus Deluxe Veg Thali", price_inr: 140, is_veg: true, calories_approx: 620, prep_minutes: 8, tags: ["Balanced"] },
  ],
  cand_dosa_hub: [
    { id: "m3_hub", name: "Crispy Podi Masala Dosa", price_inr: 99, is_veg: true, calories_approx: 390, prep_minutes: 7, tags: ["7m Prep"] },
  ],
  cand_wrap_craft: [
    { id: "m5", name: "Smoky Paneer Tikka Roll", price_inr: 149, is_veg: true, calories_approx: 460, prep_minutes: 12, tags: ["Grab & Go"] },
  ],
  cand_salad_bar: [
    { id: "m7", name: "Crispy Falafel & Greens Bowl", price_inr: 175, is_veg: true, calories_approx: 430, prep_minutes: 10, tags: ["Fresh"] },
  ],
  rest_999: [
    { id: "m_pizza", name: "Margherita Wood-Fired 10\"", price_inr: 360, is_veg: true, calories_approx: 710, prep_minutes: 25, tags: ["Slow Bake"] },
  ],
  cand_biryani_slow: [
    { id: "m6", name: "Subz Dum Handi Biryani", price_inr: 229, is_veg: true, calories_approx: 640, prep_minutes: 24, tags: ["Slow Cook"] },
  ],
};

export function getTodayIstDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function getWeekdayFromIsoDate(isoDate: string): TimetableSlot["weekday"] {
  const dt = new Date(`${isoDate}T12:00:00+05:30`);
  const map: TimetableSlot["weekday"][] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return map[dt.getUTCDay()] ?? "TUE";
}

export function zoneToLabel(zone?: string | null): string {
  if (!zone) return "Campus Zone";
  return ZONE_LABELS[zone] ?? zone.replace(/_/g, " ");
}

export function cuisineSlugToLabel(slug: string): string {
  return CUISINE_SLUG_TO_LABEL[slug.toLowerCase()] ?? slug.replace(/_/g, " ");
}

export function cuisineLabelToSlug(label: string): string {
  return CUISINE_LABEL_TO_SLUG[label] ?? label.trim().toLowerCase().replace(/\s+/g, "_");
}

export function inrToBudgetBand(inr: number): "under_100" | "100_200" | "200_350" | "350_plus" {
  if (inr <= 100) return "under_100";
  if (inr <= 200) return "100_200";
  if (inr <= 350) return "200_350";
  return "350_plus";
}

export function budgetBandToInr(band: string, maxMinor?: number | null): number {
  if (maxMinor && maxMinor > 0) return Math.round(maxMinor / 100);
  switch (band) {
    case "under_100":
      return 100;
    case "100_200":
      return 180;
    case "200_350":
      return 300;
    default:
      return 360;
  }
}

export function dietaryTagsToMode(tags: string[]): DietaryPreference {
  const lower = new Set(tags.map((t) => t.toLowerCase()));
  if (lower.has("jain")) return "JAIN";
  if (lower.has("vegan")) return "VEGAN";
  if (lower.has("high_protein")) return "HIGH_PROTEIN";
  if (lower.has("veg")) return "VEG";
  return "ALL";
}

export function modeToDietaryTags(mode: DietaryPreference): string[] {
  switch (mode) {
    case "VEG":
      return ["veg"];
    case "VEGAN":
      return ["vegan"];
    case "HIGH_PROTEIN":
      return ["high_protein"];
    case "JAIN":
      return ["jain"];
    default:
      return [];
  }
}

export function mapCoreTimetableSlots(slots: CoreTimetableSlot[]): TimetableSlot[] {
  return slots.map((s) => ({
    id: s.id,
    weekday: s.weekday.toUpperCase() as TimetableSlot["weekday"],
    start_time: s.start_time,
    end_time: s.end_time,
    course_code: s.course_code ?? "CLASS",
    course_title: s.label,
    building_zone: zoneToLabel(s.campus_zone),
    campus_zone: s.campus_zone,
  }));
}

export function mapCoreMealWindows(res: CoreMealWindowsResponse): MealWindow[] {
  if (res.windows.length === 0) {
    const label =
      res.status === "no_timetable"
        ? "Add Classes to Unlock Smart Breaks"
        : res.status === "free_day"
        ? "Open Campus Day"
        : "Short Gaps Between Classes";
    return [
      {
        id: `mw_${res.status}_${res.date}`,
        label,
        start_time: "12:00",
        end_time: "14:00",
        total_gap_minutes: 120,
        safety_buffer_minutes: 15,
        usable_minutes: res.status === "calculated" ? 0 : 105,
        next_class_title:
          res.status === "calculated"
            ? "Quick bites only before next class"
            : "No classes scheduled for this day",
        next_class_time: res.status === "calculated" ? "Quick Window" : "Free Day",
        is_active: true,
      },
    ];
  }

  return res.windows.map((w, idx) => ({
    id: w.id,
    label: w.available_minutes >= 35 ? "Prime Meal Break" : "Quick Class Gap",
    start_time: w.start,
    end_time: w.end,
    total_gap_minutes: w.available_minutes + w.safety_buffer_minutes,
    safety_buffer_minutes: w.safety_buffer_minutes,
    usable_minutes: w.available_minutes,
    next_class_title: w.next_class_label ?? "Classes done for today",
    next_class_time: w.next_class_at ?? "22:00",
    is_active: idx === 0,
  }));
}

export function mapCoreDiscoveryItem(
  item: CoreDiscoveryItem,
  idx: number,
  usableMinutes: number,
  venueMatch?: { venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] },
  userRefCoord?: { lat: number; lng: number } | null
): RankedFoodCandidate {
  const prepMinutes = venueMatch
    ? venueMatch.venue.avg_prep_minutes
    : Math.max(5, Math.round(item.estimated_total_minutes * 0.45));
  const deliveryMinutes = venueMatch
    ? 4
    : Math.max(4, item.estimated_total_minutes - prepMinutes);
  const priceInr = Math.max(1, Math.round(item.estimated_price_minor / 100));
  const cuisines = item.cuisines.map(cuisineSlugToLabel);
  const distanceKm =
    venueMatch?.venue.map_lat && venueMatch?.venue.map_lng && userRefCoord
      ? Math.max(0.1, haversineKm(venueMatch.venue.map_lat, venueMatch.venue.map_lng, userRefCoord.lat, userRefCoord.lng))
      : item.area_id === "south_gate" || item.area_id === "central_canteen"
      ? 0.4
      : item.area_id === "hostel_zone"
      ? 2.6
      : 0.9;

  const shopStatus = venueMatch?.venue.shop_status ?? (item.is_available ? "open" : "temporarily_closed");
  const isTemporarilyClosed = shopStatus === "temporarily_closed";

  const freshnessLabel = venueMatch
    ? isTemporarilyClosed
      ? "Temporarily Closed"
      : `${VENUE_TYPE_LABELS[venueMatch.venue.venue_type] ?? "Campus Kitchen"} • Open Now`
    : item.freshness === "provider_live"
    ? "Live Campus Kitchen"
    : item.freshness === "provider_cached"
    ? "Recently Updated"
    : "Campus Featured";

  const scoreBand =
    item.score_band === "high"
      ? "HIGH"
      : item.score_band === "medium"
      ? "GOOD"
      : "TIGHT";

  const numericScore =
    item.score_band === "high" ? 92 - idx * 2 : item.score_band === "medium" ? 75 - idx * 2 : 50 - idx * 2;

  const liveMenuHighlights: MenuItem[] | undefined =
    venueMatch && venueMatch.menu_items.length > 0
      ? venueMatch.menu_items.map((m) => ({
          id: m.id,
          name: m.name,
          price_inr:
            m.discount_percent > 0
              ? Math.max(5, Math.round(m.price_inr * (1 - m.discount_percent / 100)))
              : m.price_inr,
          is_veg: m.is_veg,
          is_available: m.is_available,
          stock_quantity: m.stock_quantity ?? null,
          is_sold_out: Boolean(m.is_sold_out) || m.stock_quantity === 0 || !m.is_available,
          prep_minutes: m.prep_minutes,
          discount_percent: m.discount_percent,
          tags: [
            ...(m.is_sold_out || m.stock_quantity === 0 ? ["Sold Out"] : []),
            ...(m.stock_quantity && m.stock_quantity > 0 && m.stock_quantity <= 5 ? [`Only ${m.stock_quantity} left`] : []),
            ...(m.discount_percent > 0 ? [`${m.discount_percent}% OFF`] : []),
            m.category,
          ],
        }))
      : undefined;

  const fallbackDish: MenuItem = {
    id: `dish_${item.candidate_id}`,
    name: `${cuisines[0] ?? "Campus"} Express Combo`,
    price_inr: priceInr,
    is_veg: item.dietary_tags.includes("veg") || item.dietary_tags.includes("vegan"),
    is_available: item.is_available,
    is_sold_out: !item.is_available,
    prep_minutes: prepMinutes,
    tags: item.fits_meal_window ? ["Fits Break"] : ["Longer Prep"],
  };

  const spotText =
    venueMatch?.venue.campus_spot_name ||
    venueMatch?.venue.exact_landmark ||
    zoneToLabel(item.area_id);

  return {
    id: item.candidate_id,
    venue_id: venueMatch?.venue.id,
    restaurant_name: item.name,
    venue_type_label: venueMatch
      ? VENUE_TYPE_LABELS[venueMatch.venue.venue_type] ?? "Campus Kitchen"
      : undefined,
    area_zone: `${spotText} • ${distanceKm.toFixed(1)} km`,
    area_id: item.area_id,
    college_id: venueMatch?.venue.college_id ?? null,
    college_name: venueMatch?.venue.college_name ?? null,
    campus_spot_name: venueMatch?.venue.campus_spot_name ?? null,
    exact_landmark: venueMatch?.venue.exact_landmark ?? null,
    map_lat: venueMatch?.venue.map_lat ?? null,
    map_lng: venueMatch?.venue.map_lng ?? null,
    shop_status: shopStatus,
    closure_reason: venueMatch?.venue.closure_reason ?? null,
    cuisines,
    is_veg_friendly: item.dietary_tags.some((t) => ["veg", "vegan", "jain"].includes(t)),
    rating: item.score_band === "high" ? 4.7 : item.score_band === "medium" ? 4.4 : 4.2,
    prep_minutes: prepMinutes,
    delivery_minutes: deliveryMinutes,
    distance_km: distanceKm,
    price_for_one_inr: priceInr,
    budget_band: item.budget_band,
    is_available: item.is_available && !isTemporarilyClosed,
    unavailable_reason: isTemporarilyClosed
      ? venueMatch?.venue.closure_reason || "Temporarily Closed"
      : undefined,
    source_mode:
      item.freshness === "provider_live" || item.freshness === "provider_cached"
        ? "swiggy_mcp"
        : "demo_swiggy_adapter",
    freshness_label: freshnessLabel,
    fetched_at: item.provider_updated_at ?? new Date().toISOString(),
    swiggy_deeplink: item.provider_url ?? undefined,
    menu_highlights: liveMenuHighlights ?? SAMPLE_MENUS[item.candidate_id] ?? [fallbackDish],
    rank: idx + 1,
    score: Math.max(20, Math.min(98, numericScore)),
    score_band: scoreBand,
    fits_window: item.fits_meal_window,
    total_eta_minutes: item.estimated_total_minutes,
    buffer_remaining_minutes: usableMinutes - item.estimated_total_minutes,
    reason_codes: item.reason_codes,
    reason_labels: item.reason_codes.map((r) => REASON_LABELS[r] ?? r).slice(0, 3),
  };
}

export function mapCoreOpenTable(
  summary: CoreOpenTableSummary,
  detail?: CoreOpenTableDetail
): OpenTable {
  const startLabel = new Date(summary.start_at).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const zoneFallback = ZONE_COORDS[summary.area_id] ?? ZONE_COORDS.central_canteen;

  return {
    id: summary.id,
    host_user_id: summary.host_user_id,
    host_name: summary.host_display_name,
    host_badge: summary.viewer_is_host ? "You (Host)" : "Live Student Host",
    title: summary.title,
    meal_time_label: `${startLabel} IST`,
    cuisine: cuisineSlugToLabel(summary.cuisine),
    budget_band_inr: budgetBandToInr(summary.budget_band),
    budget_band: summary.budget_band,
    coarse_area: summary.custom_spot_name || summary.area_label || zoneToLabel(summary.area_id),
    area_id: summary.area_id,
    max_seats: summary.capacity,
    filled_seats: summary.seats_taken,
    status: summary.status.toUpperCase() as OpenTable["status"],
    is_mine: summary.viewer_is_host,
    viewer_request_status: summary.viewer_request_status,
    venue_note: detail?.venue_note ?? null,
    house_rules: summary.house_rules,
    show_on_map: summary.show_on_map ?? true,
    map_lat: summary.map_lat ?? zoneFallback.lat,
    map_lng: summary.map_lng ?? zoneFallback.lng,
    is_demo: summary.is_demo ?? false,
    college_id: summary.college_id ?? null,
    campus_spot_id: summary.campus_spot_id ?? null,
    custom_spot_name: summary.custom_spot_name ?? null,
    target_audience: summary.target_audience ?? "students_primary",
    partner_venue_id: summary.partner_venue_id ?? null,
    partner_venue_name: summary.partner_venue_name ?? null,
    partner_ack_status: summary.partner_ack_status ?? "none",
    partner_decline_reason: summary.partner_decline_reason ?? null,
    requests: (detail?.join_requests ?? []).map((jr) => ({
      id: jr.id,
      table_id: jr.open_table_id,
      requester_name: jr.requester_display_name,
      requester_note: jr.note ?? "Joining for this break!",
      status: jr.status.toUpperCase() as OpenTable["requests"][number]["status"],
      created_at: jr.created_at,
    })),
  };
}

function parseBandMidpoint(band: string): number {
  if (band === "10-24") return 17;
  if (band === "25-49") return 37;
  if (band === "50-99") return 72;
  if (band === "100+") return 120;
  return 10;
}

export function mapCoreCraveGraph(res: CoreCraveGraphResponse): CraveGraphInsight {
  const items = res.items;
  const totalWeight = items.reduce((sum, r) => sum + parseBandMidpoint(r.count_band), 0) || 1;

  const cuisineMap = new Map<string, number>();
  const bucketMap = new Map<string, number>();
  const budgetMap = new Map<string, number>();

  for (const row of items) {
    const w = parseBandMidpoint(row.count_band);
    const cuLabel = cuisineSlugToLabel(row.cuisine);
    cuisineMap.set(cuLabel, (cuisineMap.get(cuLabel) ?? 0) + w);
    bucketMap.set(row.time_bucket, (bucketMap.get(row.time_bucket) ?? 0) + w);
    budgetMap.set(row.budget_band, (budgetMap.get(row.budget_band) ?? 0) + w);
  }

  const topCuisines = Array.from(cuisineMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cuisine, w]) => {
      const sharePct = Math.round((w / totalWeight) * 100);
      return {
        cuisine,
        share_pct: sharePct,
        demand_band: sharePct >= 30 ? "Popular" : sharePct >= 15 ? "Steady" : "Growing",
      };
    });

  const maxBucketW = Math.max(...Array.from(bucketMap.values()), 1);
  const peakWindows = Array.from(bucketMap.entries()).map(([bucket, w]) => {
    const meta = TIME_BUCKET_META[bucket] ?? { label: bucket, avgInr: 130 };
    return {
      time_bucket: meta.label,
      order_index: Math.round((w / maxBucketW) * 95),
      avg_budget_inr: meta.avgInr,
    };
  });

  const bandLabels: Array<[string, string]> = [
    ["under_100", "Under ₹100"],
    ["100_200", "₹100 – ₹200"],
    ["200_350", "₹201 – ₹350"],
    ["350_plus", "₹350+"],
  ];
  const budgetBands = bandLabels
    .map(([key, label]) => ({
      label,
      pct: Math.round(((budgetMap.get(key) ?? 0) / totalWeight) * 100),
    }))
    .filter((b) => b.pct > 0);

  const first = items[0];
  const anySynthetic = items.some((i) => i.is_synthetic);

  return {
    period_label: first ? `Weekly Campus Snapshot (${first.period})` : "This Week on Campus",
    cohort_label: `Grouped in sets of ${res.suppression_summary.min_cohort_threshold}+ students for privacy`,
    min_cohort_threshold: res.suppression_summary.min_cohort_threshold,
    source_label: "Anonymous Campus Community Trends",
    is_synthetic_fixture: anySynthetic,
    limitations_note:
      "Small groups are automatically hidden so no individual student's cravings or timetable can ever be identified.",
    suppressed_cohorts_count: res.suppression_summary.suppressed_buckets_count,
    top_cuisines: topCuisines,
    peak_windows: peakWindows,
    budget_bands: budgetBands.length > 0 ? budgetBands : [{ label: "Gathering Campus Trends", pct: 0 }],
  };
}

export async function fetchRuntimeConfig(): Promise<{
  coreApiUrl: string;
  posthogKey: string;
  posthogHost: string;
}> {
  const envUrl = (
    process.env.NEXT_PUBLIC_CORE_API_URL ||
    "https://bell2bite-core-api-zd2i5ijpdq-uc.a.run.app"
  ).replace(/\/+$/, "");
  const envPhKey = (process.env.NEXT_PUBLIC_POSTHOG_KEY || "").trim();
  const envPhHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com")
    .trim()
    .replace(/\/+$/, "");

  try {
    const res = await fetch("/api/config", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.coreApiUrl) {
        return {
          coreApiUrl: String(data.coreApiUrl).replace(/\/+$/, ""),
          posthogKey: typeof data.posthogKey === "string" ? data.posthogKey.trim() : envPhKey,
          posthogHost:
            typeof data.posthogHost === "string" && data.posthogHost.trim()
              ? data.posthogHost.trim().replace(/\/+$/, "")
              : envPhHost,
        };
      }
    }
  } catch {
    // Fallback to configured URL
  }
  return { coreApiUrl: envUrl, posthogKey: envPhKey, posthogHost: envPhHost };
}

export async function coreApiFetch<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    token?: string | null;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs ?? 12000),
  });

  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const message =
      parsed?.error?.message || `Something went wrong (${res.status}). Please try again.`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = parsed?.error?.code;
    throw err;
  }

  return parsed as T;
}
