import { z } from 'zod';
import {
  CurrencyCodeSchema,
  IsoTimestampWithOffsetSchema,
  MinorCurrencyUnitsSchema,
} from './common.js';
import {
  BudgetBandEnum,
  CampusZoneEnum,
  ProviderFreshnessEnum,
  ReasonCodeEnum,
  ScoreBandEnum,
} from './enums.js';
import { MealWindowSchema } from './timetable.js';
import { CuisineSlugSchema, DietaryTagSchema } from './user.js';

export const RestaurantCandidateSchema = z.object({
  candidate_id: z.string().min(1),
  name: z.string().min(1),
  cuisines: z.array(CuisineSlugSchema).min(1),
  dietary_tags: z.array(DietaryTagSchema),
  estimated_price_minor: MinorCurrencyUnitsSchema,
  currency: CurrencyCodeSchema,
  budget_band: BudgetBandEnum,
  estimated_total_minutes: z.number().int().positive(),
  area_id: CampusZoneEnum,
  is_available: z.boolean(),
  freshness: ProviderFreshnessEnum,
  provider_updated_at: IsoTimestampWithOffsetSchema.nullable(),
  provider_url: z.string().url().nullable().optional(),
});
export type RestaurantCandidate = z.infer<typeof RestaurantCandidateSchema>;

export const DiscoveryFilterInputSchema = z.object({
  budget_band: BudgetBandEnum.nullable().optional(),
  max_budget_minor: MinorCurrencyUnitsSchema.nullable().optional(),
  cuisines: z.array(CuisineSlugSchema).default([]),
  dietary_tags: z.array(DietaryTagSchema).default([]),
  area_id: CampusZoneEnum.nullable().optional(),
});

export const RankRecommendationsRequestSchema = z.object({
  meal_window: MealWindowSchema,
  filters: DiscoveryFilterInputSchema,
  candidates: z.array(RestaurantCandidateSchema),
  freshness_context: z.object({
    provider_mode: z.enum(['live_mcp', 'demo_adapter', 'unavailable']),
    fetched_at: IsoTimestampWithOffsetSchema,
  }),
});
export type RankRecommendationsRequest = z.infer<
  typeof RankRecommendationsRequestSchema
>;

export const RankedCandidateSchema = z.object({
  candidate_id: z.string().min(1),
  score_band: ScoreBandEnum,
  reason_codes: z.array(ReasonCodeEnum).min(1),
  estimated_total_minutes: z.number().int().positive(),
  freshness: ProviderFreshnessEnum,
});
export type RankedCandidate = z.infer<typeof RankedCandidateSchema>;

export const RankRecommendationsResponseSchema = z.object({
  ranked_candidates: z.array(RankedCandidateSchema),
  model_version: z.string().min(1),
  fallback_used: z.boolean(),
  generated_at: IsoTimestampWithOffsetSchema,
});
export type RankRecommendationsResponse = z.infer<
  typeof RankRecommendationsResponseSchema
>;

export const AssistantIntentEnum = z.enum([
  'filter_cuisine',
  'filter_budget',
  'filter_dietary',
  'clarify_time_window',
  'unsupported',
]);
export type AssistantIntent = z.infer<typeof AssistantIntentEnum>;

export const AssistantInterpretRequestSchema = z.object({
  user_text: z.string().trim().min(1).max(400),
  allowed_context: z.object({
    available_minutes: z.number().int().nonnegative().nullable(),
    campus_zone: CampusZoneEnum.nullable(),
  }),
  allowed_intents: z.array(AssistantIntentEnum).min(1),
});
export type AssistantInterpretRequest = z.infer<
  typeof AssistantInterpretRequestSchema
>;

export const AssistantInterpretResponseSchema = z.object({
  intent: AssistantIntentEnum,
  structured_filters: DiscoveryFilterInputSchema,
  clarification_needed: z.boolean(),
  safe_response: z.string().min(1),
});
export type AssistantInterpretResponse = z.infer<
  typeof AssistantInterpretResponseSchema
>;

export const DiscoveryRestaurantItemSchema = RestaurantCandidateSchema.extend({
  score_band: ScoreBandEnum,
  reason_codes: z.array(ReasonCodeEnum).min(1),
  fits_meal_window: z.boolean(),
});
export type DiscoveryRestaurantItem = z.infer<
  typeof DiscoveryRestaurantItemSchema
>;

export const DiscoveryRestaurantsResponseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meal_window: MealWindowSchema.nullable(),
  items: z.array(DiscoveryRestaurantItemSchema),
  freshness: ProviderFreshnessEnum,
  provider_mode: z.enum(['live_mcp', 'demo_adapter', 'unavailable']),
  model_version: z.string().min(1),
  fallback_used: z.boolean(),
  generated_at: IsoTimestampWithOffsetSchema,
});
export type DiscoveryRestaurantsResponse = z.infer<
  typeof DiscoveryRestaurantsResponseSchema
>;

/**
 * Proposed Swiggy / FoodDiscoveryAdapter boundary contract (Person 2 owns implementation).
 */
export interface FoodDiscoveryAdapter {
  searchRestaurants(input: {
    area_id?: string | null;
    cuisine?: string | null;
    max_budget_minor?: number | null;
  }): Promise<RestaurantCandidate[]>;
  getMenu?(input: { candidate_id: string }): Promise<unknown>;
  getAvailability?(input: { candidate_id: string }): Promise<{
    is_available: boolean;
    estimated_total_minutes: number;
    freshness: z.infer<typeof ProviderFreshnessEnum>;
  }>;
}
