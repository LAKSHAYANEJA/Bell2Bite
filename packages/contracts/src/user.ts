import { z } from 'zod';
import {
  CurrencyCodeSchema,
  IsoTimestampWithOffsetSchema,
  MinorCurrencyUnitsSchema,
} from './common.js';
import {
  BudgetBandEnum,
  CampusZoneEnum,
  UserRoleEnum,
  UserStatusEnum,
} from './enums.js';

export const CuisineSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9_]+$/, 'Cuisine must be lowercase alphanumeric/underscore slug');

export const DietaryTagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9_]+$/, 'Dietary tag must be lowercase alphanumeric/underscore slug');

export const UserPreferencesSchema = z.object({
  cuisine_preferences: z.array(CuisineSlugSchema).max(15),
  budget_band: BudgetBandEnum,
  max_budget_minor: MinorCurrencyUnitsSchema.nullable(),
  currency: CurrencyCodeSchema,
  dietary_preferences: z.array(DietaryTagSchema).max(15),
  default_safety_buffer_minutes: z.number().int().min(5).max(60),
  default_min_window_minutes: z.number().int().min(10).max(120),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const ConsentStateSchema = z.object({
  analytics_consent: z.boolean(),
  analytics_consent_updated_at: IsoTimestampWithOffsetSchema.nullable(),
  social_visibility_opt_in: z.boolean(),
  ai_assist_consent: z.boolean(),
  consent_version: z.string().min(1),
});
export type ConsentState = z.infer<typeof ConsentStateSchema>;

export const CampusPersonaEnum = z.enum(['student', 'teacher', 'staff']);
export type CampusPersona = z.infer<typeof CampusPersonaEnum>;

export const SelectedLocationSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(180),
  college_id: z.string().uuid().nullable().optional(),
  college_name: z.string().max(160).nullable().optional(),
  spot_id: z.string().uuid().nullable().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type SelectedLocation = z.infer<typeof SelectedLocationSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string().min(2).max(60),
  email: z.string().email().nullable().optional(),
  email_verified: z.boolean().optional(),
  onboarding_completed: z.boolean().optional(),
  campus_name: z.string().nullable().optional(),
  campus_persona: CampusPersonaEnum.optional(),
  primary_college_id: z.string().uuid().nullable().optional(),
  selected_locations: z.array(SelectedLocationSchema).optional(),
  managed_college_id: z.string().uuid().nullable().optional(),
  department_or_batch: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  campus_zone_id: CampusZoneEnum.nullable(),
  role: UserRoleEnum,
  status: UserStatusEnum,
  created_at: IsoTimestampWithOffsetSchema,
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const MeResponseSchema = z.object({
  user: UserProfileSchema,
  preferences: UserPreferencesSchema,
  consent: ConsentStateSchema,
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const UpdatePreferencesRequestSchema = z.object({
  display_name: z.string().trim().min(2).max(60).optional(),
  campus_name: z.string().trim().min(2).max(160).nullable().optional(),
  campus_persona: CampusPersonaEnum.optional(),
  department_or_batch: z.string().trim().max(80).nullable().optional(),
  primary_college_id: z.string().uuid().nullable().optional(),
  selected_locations: z.array(SelectedLocationSchema).max(12).optional(),
  campus_zone_id: CampusZoneEnum.nullable().optional(),
  cuisine_preferences: z.array(CuisineSlugSchema).max(15).optional(),
  budget_band: BudgetBandEnum.optional(),
  max_budget_minor: MinorCurrencyUnitsSchema.nullable().optional(),
  dietary_preferences: z.array(DietaryTagSchema).max(15).optional(),
  default_safety_buffer_minutes: z.number().int().min(5).max(60).optional(),
  default_min_window_minutes: z.number().int().min(10).max(120).optional(),
});
export type UpdatePreferencesRequest = z.infer<typeof UpdatePreferencesRequestSchema>;

export const UpdateConsentRequestSchema = z
  .object({
    analytics_consent: z.boolean().optional(),
    social_visibility_opt_in: z.boolean().optional(),
    ai_assist_consent: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.analytics_consent !== undefined ||
      v.social_visibility_opt_in !== undefined ||
      v.ai_assist_consent !== undefined,
    { message: 'At least one consent flag must be specified' }
  );
export type UpdateConsentRequest = z.infer<typeof UpdateConsentRequestSchema>;

export const DemoAccountKeyEnum = z.enum([
  'maya',
  'arjun',
  'rohan',
  'canteen_partner',
]);
export type DemoAccountKey = z.infer<typeof DemoAccountKeyEnum>;

export const DemoSessionRequestSchema = z.object({
  account: DemoAccountKeyEnum,
});

export const DemoSessionResponseSchema = z.object({
  access_token: z.string().min(10),
  token_type: z.literal('Bearer'),
  expires_in_seconds: z.number().int().positive(),
  user: UserProfileSchema,
});
export type DemoSessionResponse = z.infer<typeof DemoSessionResponseSchema>;
