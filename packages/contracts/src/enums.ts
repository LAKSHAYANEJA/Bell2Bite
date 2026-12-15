import { z } from 'zod';

export const ContractVersion = '1.0.0' as const;

export const BudgetBandEnum = z.enum([
  'under_100',
  '100_200',
  '200_350',
  '350_plus',
]);
export type BudgetBand = z.infer<typeof BudgetBandEnum>;

export const WeekdayEnum = z.enum([
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
]);
export type Weekday = z.infer<typeof WeekdayEnum>;

export const CampusZoneEnum = z.enum([
  'north_quad',
  'south_gate',
  'central_canteen',
  'engineering_block',
  'hostel_zone',
  'library_plaza',
]);
export type CampusZone = z.infer<typeof CampusZoneEnum>;

export const UserRoleEnum = z.enum(['student', 'partner_viewer', 'admin']);
export type UserRole = z.infer<typeof UserRoleEnum>;

export const UserStatusEnum = z.enum(['active', 'suspended', 'deleted']);
export type UserStatus = z.infer<typeof UserStatusEnum>;

export const MealWindowStatusEnum = z.enum([
  'calculated',
  'free_day',
  'no_timetable',
]);
export type MealWindowStatus = z.infer<typeof MealWindowStatusEnum>;

export const ShortGapReasonEnum = z.enum([
  'below_safety_buffer',
  'too_short_for_meal',
]);
export type ShortGapReason = z.infer<typeof ShortGapReasonEnum>;

export const OpenTableStatusEnum = z.enum([
  'open',
  'full',
  'cancelled',
  'expired',
  'completed',
]);
export type OpenTableStatus = z.infer<typeof OpenTableStatusEnum>;

export const OpenTableVisibilityEnum = z.enum([
  'campus_opt_in',
  'invite_only',
]);
export type OpenTableVisibility = z.infer<typeof OpenTableVisibilityEnum>;

export const JoinRequestStatusEnum = z.enum([
  'pending',
  'accepted',
  'declined',
  'cancelled',
  'expired',
]);
export type JoinRequestStatus = z.infer<typeof JoinRequestStatusEnum>;

export const JoinRequestDecisionEnum = z.enum(['accept', 'decline', 'cancel']);
export type JoinRequestDecision = z.infer<typeof JoinRequestDecisionEnum>;

export const ReportTargetTypeEnum = z.enum([
  'open_table',
  'user',
  'join_request',
]);
export type ReportTargetType = z.infer<typeof ReportTargetTypeEnum>;

export const ReportReasonCodeEnum = z.enum([
  'harassment',
  'spam',
  'unsafe_meetup',
  'misleading_info',
  'privacy_violation',
  'other',
]);
export type ReportReasonCode = z.infer<typeof ReportReasonCodeEnum>;

export const InteractionEventTypeEnum = z.enum([
  'recommendation_viewed',
  'restaurant_clicked',
  'filter_applied',
  'open_table_created',
  'join_request_created',
  'join_request_accepted',
  'dining_intent_completed',
]);
export type InteractionEventType = z.infer<typeof InteractionEventTypeEnum>;

export const TimeBucketEnum = z.enum([
  'breakfast_08_10',
  'midday_10_12',
  'lunch_12_14',
  'afternoon_14_16',
  'evening_16_19',
  'dinner_19_22',
  'late_22_00',
]);
export type TimeBucket = z.infer<typeof TimeBucketEnum>;

export const DataSourceTypeEnum = z.enum([
  'consented_telemetry',
  'synthetic_demo',
  'campus_survey',
]);
export type DataSourceType = z.infer<typeof DataSourceTypeEnum>;

export const AggregateFreshnessEnum = z.enum([
  'recent_aggregate',
  'stale_aggregate',
  'synthetic_fixture',
]);
export type AggregateFreshness = z.infer<typeof AggregateFreshnessEnum>;

export const CountBandEnum = z.enum([
  '10-24',
  '25-49',
  '50-99',
  '100+',
]);
export type CountBand = z.infer<typeof CountBandEnum>;

export const ProviderFreshnessEnum = z.enum([
  'provider_live',
  'provider_cached',
  'demo_fixture',
  'provider_unavailable',
]);
export type ProviderFreshness = z.infer<typeof ProviderFreshnessEnum>;

export const ScoreBandEnum = z.enum(['high', 'medium', 'low']);
export type ScoreBand = z.infer<typeof ScoreBandEnum>;

export const ReasonCodeEnum = z.enum([
  'fits_time_window',
  'within_budget',
  'matches_cuisine',
  'matches_dietary',
  'near_campus_zone',
  'fresh_provider_data',
  'cached_provider_data',
  'demo_fallback_data',
]);
export type ReasonCode = z.infer<typeof ReasonCodeEnum>;

export const ErrorCodeEnum = z.enum([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'INTERNAL_ERROR',
]);
export type ErrorCode = z.infer<typeof ErrorCodeEnum>;

export const CAMPUS_ZONE_METADATA: Record<
  CampusZone,
  { label: string; approx_walk_minutes: number }
> = {
  north_quad: { label: 'North Quad', approx_walk_minutes: 5 },
  south_gate: { label: 'South Gate', approx_walk_minutes: 6 },
  central_canteen: { label: 'Central Canteen', approx_walk_minutes: 3 },
  engineering_block: { label: 'Engineering Block', approx_walk_minutes: 4 },
  hostel_zone: { label: 'Hostel Zone', approx_walk_minutes: 8 },
  library_plaza: { label: 'Library Plaza', approx_walk_minutes: 4 },
};

export const BUDGET_BAND_PAISE_RANGES: Record<
  BudgetBand,
  { min_paise: number; max_paise: number | null; label: string }
> = {
  under_100: { min_paise: 0, max_paise: 10000, label: 'Under ₹100' },
  '100_200': { min_paise: 10001, max_paise: 20000, label: '₹101–₹200' },
  '200_350': { min_paise: 20001, max_paise: 35000, label: '₹201–₹350' },
  '350_plus': { min_paise: 35001, max_paise: null, label: '₹350+' },
};
