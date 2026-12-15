import { z } from 'zod';
import {
  IsoTimestampWithOffsetSchema,
  PaginationMetaSchema,
} from './common.js';
import {
  AggregateFreshnessEnum,
  BudgetBandEnum,
  CampusZoneEnum,
  CountBandEnum,
  DataSourceTypeEnum,
  InteractionEventTypeEnum,
  TimeBucketEnum,
} from './enums.js';
import { CuisineSlugSchema } from './user.js';

export const FoodInteractionEventInputSchema = z
  .object({
    event_type: InteractionEventTypeEnum,
    coarse_area: CampusZoneEnum,
    occurred_at: IsoTimestampWithOffsetSchema.optional(),
    cuisine: CuisineSlugSchema.optional().default('unspecified'),
    budget_band: BudgetBandEnum.nullable().optional(),
  })
  .strict();
export type FoodInteractionEventInput = z.infer<
  typeof FoodInteractionEventInputSchema
>;

export const EventIngestResponseSchema = z.object({
  recorded: z.boolean(),
  event_id: z.string().uuid().nullable(),
  reason: z.enum(['recorded', 'analytics_consent_not_granted']),
  time_bucket: TimeBucketEnum.nullable(),
  coarse_area: CampusZoneEnum,
});
export type EventIngestResponse = z.infer<typeof EventIngestResponseSchema>;

export const CraveGraphInsightItemSchema = z.object({
  id: z.string().uuid(),
  period: z.string().min(1),
  cohort_key: z.string().min(1),
  coarse_area: CampusZoneEnum,
  area_label: z.string().min(1),
  cuisine: z.string().min(1),
  time_bucket: TimeBucketEnum,
  budget_band: BudgetBandEnum,
  count_band: CountBandEnum,
  cohort_size_band: CountBandEnum,
  source: DataSourceTypeEnum,
  source_version: z.string().min(1),
  is_synthetic: z.boolean(),
  freshness: AggregateFreshnessEnum,
  computed_at: IsoTimestampWithOffsetSchema,
  limitations: z.string().min(1),
});
export type CraveGraphInsightItem = z.infer<typeof CraveGraphInsightItemSchema>;

export const CraveGraphInsightsResponseSchema = z.object({
  items: z.array(CraveGraphInsightItemSchema),
  pagination: PaginationMetaSchema,
  sort: z.literal('period_desc_cohort_asc'),
  suppression_summary: z.object({
    min_cohort_threshold: z.number().int().min(10),
    suppressed_buckets_count: z.number().int().nonnegative(),
    note: z.string().min(1),
  }),
});
export type CraveGraphInsightsResponse = z.infer<
  typeof CraveGraphInsightsResponseSchema
>;
