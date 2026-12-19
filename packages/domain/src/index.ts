import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type AggregateFreshness,
  type BudgetBand,
  type CampusZone,
  type DataSourceType,
  type JoinRequestStatus,
  type MealWindowStatus,
  type OpenTableStatus,
  type ProviderFreshness,
  type ReasonCode,
  type ReportReasonCode,
  type ScoreBand,
  type ShortGapReason,
  type TimeBucket,
  type TimetableSlot,
  type Weekday,
} from '@bell2bite/contracts';
import type { ToneVariant } from '@bell2bite/design-tokens';

export const WEEKDAY_ORDER: readonly Weekday[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
] as const;

export const WEEKDAY_LABELS: Record<Weekday, { short: string; full: string }> = {
  mon: { short: 'Mon', full: 'Monday' },
  tue: { short: 'Tue', full: 'Tuesday' },
  wed: { short: 'Wed', full: 'Wednesday' },
  thu: { short: 'Thu', full: 'Thursday' },
  fri: { short: 'Fri', full: 'Friday' },
  sat: { short: 'Sat', full: 'Saturday' },
  sun: { short: 'Sun', full: 'Sunday' },
};

export const CUISINE_OPTIONS: ReadonlyArray<{ slug: string; label: string }> = [
  { slug: 'south_indian', label: 'South Indian' },
  { slug: 'north_indian', label: 'North Indian' },
  { slug: 'bowls', label: 'Bowls' },
  { slug: 'healthy', label: 'Healthy' },
  { slug: 'chinese', label: 'Chinese' },
  { slug: 'street_food', label: 'Street Food' },
  { slug: 'pizza', label: 'Pizza' },
  { slug: 'sandwiches', label: 'Sandwiches' },
  { slug: 'beverages', label: 'Beverages' },
];

export const DIETARY_OPTIONS: ReadonlyArray<{ slug: string; label: string }> = [
  { slug: 'veg', label: 'Veg' },
  { slug: 'vegan', label: 'Vegan' },
  { slug: 'eggetarian', label: 'Eggetarian' },
  { slug: 'jain', label: 'Jain' },
  { slug: 'high_protein', label: 'High Protein' },
  { slug: 'halal', label: 'Halal' },
];

export const TIME_BUCKET_LABELS: Record<TimeBucket, string> = {
  breakfast_08_10: 'Breakfast (08:00–10:00)',
  midday_10_12: 'Midday (10:00–12:00)',
  lunch_12_14: 'Lunch (12:00–14:00)',
  afternoon_14_16: 'Afternoon (14:00–16:00)',
  evening_16_19: 'Evening (16:00–19:00)',
  dinner_19_22: 'Dinner (19:00–22:00)',
  late_22_00: 'Late (22:00–00:00)',
};

export const REASON_CODE_LABELS: Record<ReasonCode, string> = {
  fits_time_window: 'Fits break window',
  within_budget: 'Within budget',
  matches_cuisine: 'Matches craving',
  matches_dietary: 'Matches diet',
  near_campus_zone: 'Near your campus zone',
  fresh_provider_data: 'Live kitchen menu',
  cached_provider_data: 'Recently updated menu',
  demo_fallback_data: 'Featured campus pick',
};

export const SHORT_GAP_REASON_LABELS: Record<ShortGapReason, string> = {
  below_safety_buffer: 'Shorter than next-class safety buffer',
  too_short_for_meal: 'Too short for minimum meal duration',
};

export const REPORT_REASON_LABELS: Record<ReportReasonCode, string> = {
  harassment: 'Harassment or abusive behaviour',
  spam: 'Spam or repeated unwanted requests',
  unsafe_meetup: 'Unsafe meetup location or instructions',
  misleading_info: 'Misleading time, price, or details',
  privacy_violation: 'Privacy or personal info violation',
  other: 'Other safety concern',
};

export function formatPaiseToInr(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const rupees = safe / 100;
  if (safe % 100 === 0) {
    return `₹${rupees.toFixed(0)}`;
  }
  return `₹${rupees.toFixed(2)}`;
}

export function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function formatBudgetBand(band: BudgetBand): string {
  return BUDGET_BAND_PAISE_RANGES[band].label;
}

export const CAMPUS_ZONE_COORDS: Record<
  CampusZone,
  { lat: number; lng: number; label: string; shortTag: string }
> = {
  central_canteen: { lat: 28.5450, lng: 77.1926, label: 'Central Canteen', shortTag: 'Canteen Hub' },
  north_quad: { lat: 28.5473, lng: 77.1918, label: 'North Quad', shortTag: 'North Lawn' },
  south_gate: { lat: 28.5426, lng: 77.1932, label: 'South Gate', shortTag: 'South Gate' },
  engineering_block: { lat: 28.5462, lng: 77.1955, label: 'Engineering Block', shortTag: 'Engg Block' },
  hostel_zone: { lat: 28.5435, lng: 77.1889, label: 'Hostel Zone', shortTag: 'Hostels' },
  library_plaza: { lat: 28.5457, lng: 77.1904, label: 'Library Plaza', shortTag: 'Library' },
};

export function formatCampusZone(zone: CampusZone): string {
  return CAMPUS_ZONE_METADATA[zone].label;
}

export function formatSlugLabel(slug: string): string {
  const knownCuisine = CUISINE_OPTIONS.find((c) => c.slug === slug);
  if (knownCuisine) return knownCuisine.label;
  const knownDietary = DIETARY_OPTIONS.find((d) => d.slug === slug);
  if (knownDietary) return knownDietary.label;
  return slug
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getProviderFreshnessPresentation(
  freshness: ProviderFreshness,
  fallbackUsed = false
): { label: string; detail: string; tone: ToneVariant } {
  switch (freshness) {
    case 'provider_live':
      return {
        label: fallbackUsed ? 'Live · Quick Match' : 'Live Kitchen',
        detail: 'Prep times and prices updated directly by campus kitchens.',
        tone: fallbackUsed ? 'info' : 'success',
      };
    case 'provider_cached':
      return {
        label: 'Recently Updated',
        detail: 'Quickly refreshed wait times for your break.',
        tone: 'warning',
      };
    case 'demo_fixture':
      return {
        label: 'Campus Featured',
        detail: 'Popular campus meals tuned for your free class break.',
        tone: 'info',
      };
    case 'provider_unavailable':
      return {
        label: 'Offline Menu',
        detail: 'Showing saved favorites while kitchens reconnect.',
        tone: 'danger',
      };
  }
}

export function getAggregateFreshnessPresentation(
  freshness: AggregateFreshness,
  source: DataSourceType
): { label: string; tone: ToneVariant } {
  if (freshness === 'synthetic_fixture' || source === 'synthetic_demo') {
    return { label: 'Campus Trends', tone: 'info' };
  }
  if (freshness === 'stale_aggregate') {
    return { label: 'Earlier Today', tone: 'warning' };
  }
  return { label: 'Live Campus Pulse', tone: 'success' };
}

export function getOpenTableStatusPresentation(status: OpenTableStatus): {
  label: string;
  tone: ToneVariant;
} {
  switch (status) {
    case 'open':
      return { label: 'Open', tone: 'success' };
    case 'full':
      return { label: 'Full', tone: 'warning' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'danger' };
    case 'expired':
      return { label: 'Expired', tone: 'neutral' };
    case 'completed':
      return { label: 'Completed', tone: 'info' };
  }
}

export function getJoinRequestStatusPresentation(status: JoinRequestStatus): {
  label: string;
  tone: ToneVariant;
} {
  switch (status) {
    case 'pending':
      return { label: 'Pending host review', tone: 'warning' };
    case 'accepted':
      return { label: 'Accepted', tone: 'success' };
    case 'declined':
      return { label: 'Declined', tone: 'danger' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'neutral' };
    case 'expired':
      return { label: 'Expired', tone: 'neutral' };
  }
}

export function getScoreBandPresentation(score: ScoreBand): {
  label: string;
  tone: ToneVariant;
} {
  switch (score) {
    case 'high':
      return { label: 'Top match', tone: 'success' };
    case 'medium':
      return { label: 'Good fit', tone: 'info' };
    case 'low':
      return { label: 'Tight fit', tone: 'warning' };
  }
}

export function getMealWindowStatusLabel(status: MealWindowStatus): string {
  switch (status) {
    case 'calculated':
      return 'Schedule calculated';
    case 'free_day':
      return 'No classes scheduled today';
    case 'no_timetable':
      return 'No timetable saved yet';
  }
}

export interface DataHonestyBannerState {
  isOfflineOrStale: boolean;
  label: string;
  tone: ToneVariant;
}

/**
 * Ensures cached data is never presented as live price, ETA, or availability.
 */
export function describeClientCacheState(params: {
  isConnected: boolean;
  dataUpdatedAtMs: number;
  nowMs?: number;
  staleAfterMs?: number;
}): DataHonestyBannerState {
  const now = params.nowMs ?? Date.now();
  const staleAfter = params.staleAfterMs ?? 5 * 60 * 1000;
  const hasTimestamp = params.dataUpdatedAtMs > 0;
  const formattedTime = hasTimestamp
    ? new Date(params.dataUpdatedAtMs).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'earlier';

  if (!params.isConnected) {
    return {
      isOfflineOrStale: true,
      label: hasTimestamp
        ? `Offline · Showing cached snapshot from ${formattedTime} (prices/ETAs may be stale)`
        : 'Offline · Connect to internet to sync live schedule and tables',
      tone: 'warning',
    };
  }

  if (hasTimestamp && now - params.dataUpdatedAtMs > staleAfter) {
    return {
      isOfflineOrStale: true,
      label: `Saved view from ${formattedTime} · Pull to refresh for live updates`,
      tone: 'info',
    };
  }

  return {
    isOfflineOrStale: false,
    label: 'Live campus updates connected',
    tone: 'success',
  };
}

/**
 * Pure visual hint helper: identifies overlapping active timetable slots on a weekday
 * so the UI can remind the user that overlapping classes merge automatically.
 */
export function findOverlappingSlotIds(
  slots: ReadonlyArray<Pick<TimetableSlot, 'id' | 'weekday' | 'start_time' | 'end_time' | 'is_active'>>,
  weekday: Weekday
): Set<string> {
  const active = slots
    .filter((s) => s.weekday === weekday && s.is_active)
    .slice()
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const overlapping = new Set<string>();
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      if (active[j].start_time < active[i].end_time) {
        overlapping.add(active[i].id);
        overlapping.add(active[j].id);
      }
    }
  }
  return overlapping;
}

export function getTodayIsoDateInTimezone(timezone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to UTC ISO date if invalid timezone
  }
  return now.toISOString().slice(0, 10);
}

export function getWeekdayForIsoDate(isoDate: string): Weekday {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const map: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[utc.getUTCDay()] ?? 'mon';
}

export function formatIsoTimeInTimezone(isoTimestamp: string, timezone = 'Asia/Kolkata'): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

export function formatIsoDateTimeShort(isoTimestamp: string, timezone = 'Asia/Kolkata'): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return isoTimestamp;
  }
}

export function getTimezoneOffsetString(timezone: string, referenceDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'longOffset',
    }).formatToParts(referenceDate);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    const match = tzName.match(/GMT([+-]\d{2}:\d{2})/);
    if (match) return match[1];
    if (tzName === 'GMT' || tzName === 'UTC') return '+00:00';
  } catch {
    // fallback below
  }
  return '+05:30';
}

/**
 * Builds an explicit offset ISO-8601 timestamp matching IsoTimestampWithOffsetSchema.
 */
export function buildIsoTimestampWithTimezone(
  isoDate: string,
  hhmm: string,
  timezone = 'Asia/Kolkata'
): string {
  const normalizedTime = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
  const approxUtc = new Date(`${isoDate}T${normalizedTime}Z`);
  const offset = getTimezoneOffsetString(
    timezone,
    Number.isNaN(approxUtc.getTime()) ? new Date() : approxUtc
  );
  return `${isoDate}T${normalizedTime}${offset}`;
}

export function formatDurationCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export type AppEnvironment = 'development' | 'staging' | 'production';

export function isLocalhostUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('://localhost') ||
    lower.includes('://127.0.0.1') ||
    lower.includes('://10.0.2.2') ||
    lower.includes('://0.0.0.0')
  );
}

export function validateApiBaseUrl(url: string, env: AppEnvironment): {
  valid: boolean;
  reason?: string;
} {
  const trimmed = url.trim();
  if (!trimmed) {
    return { valid: false, reason: 'API base URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'API base URL must be a valid HTTP(S) URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'API base URL must use http:// or https://.' };
  }
  if ((env === 'production' || env === 'staging') && isLocalhostUrl(trimmed)) {
    return {
      valid: false,
      reason: `Localhost URLs are prohibited in ${env} builds.`,
    };
  }
  if (env === 'production' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'Production builds require HTTPS.',
    };
  }
  return { valid: true };
}
