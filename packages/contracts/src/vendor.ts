import { z } from 'zod';
import { IsoTimestampWithOffsetSchema } from './common.js';
import { BudgetBandEnum, CampusZoneEnum } from './enums.js';
import {
  CampusPersonaEnum,
  CuisineSlugSchema,
  DietaryTagSchema,
  SelectedLocationSchema,
  UserProfileSchema,
} from './user.js';
import { CampusSpotSchema, CollegeSummarySchema } from './campus.js';
import { OpenTablePublicSummarySchema } from './open-table.js';

export const OtpPurposeEnum = z.enum(['signup_verify', 'password_reset', 'vendor_verify']);
export type OtpPurpose = z.infer<typeof OtpPurposeEnum>;

export const RegisterAccountRequestSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  account_type: z.enum(['student', 'teacher', 'staff', 'vendor', 'university_admin']).default('student'),
});
export type RegisterAccountRequest = z.infer<typeof RegisterAccountRequestSchema>;

export const RegisterAccountResponseSchema = z.object({
  status: z.enum(['verification_sent']),
  email: z.string().email(),
  delivery_channel: z.enum(['smtp', 'preview_fallback']),
  preview_otp: z.string().optional(),
  message: z.string(),
});
export type RegisterAccountResponse = z.infer<typeof RegisterAccountResponseSchema>;

export const ResendOtpRequestSchema = z.object({
  email: z.string().trim().email(),
  purpose: OtpPurposeEnum.default('signup_verify'),
});

export const VerifyEmailOtpRequestSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  account_type: z.enum(['student', 'teacher', 'staff', 'vendor', 'university_admin']).optional(),
});
export type VerifyEmailOtpRequest = z.infer<typeof VerifyEmailOtpRequestSchema>;

export const LoginPasswordRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
  portal: z.enum(['student', 'vendor']).default('student'),
});
export type LoginPasswordRequest = z.infer<typeof LoginPasswordRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email(),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordWithOtpRequestSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your email'),
  new_password: z.string().min(8).max(128),
});
export type ResetPasswordWithOtpRequest = z.infer<typeof ResetPasswordWithOtpRequestSchema>;

export const AuthSessionResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.literal('Bearer'),
  expires_in_seconds: z.number().int().positive(),
  user: UserProfileSchema,
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const CompleteOnboardingRequestSchema = z.object({
  campus_name: z.string().trim().min(2).max(160),
  campus_persona: CampusPersonaEnum.default('student'),
  primary_college_id: z.string().uuid().nullable().optional(),
  selected_locations: z.array(SelectedLocationSchema).max(12).optional().default([]),
  campus_zone_id: CampusZoneEnum.default('central_canteen'),
  department_or_batch: z.string().trim().min(2).max(80).optional().nullable(),
  phone: z.string().trim().min(7).max(20).optional().nullable(),
  budget_band: BudgetBandEnum,
  max_budget_minor: z.number().int().min(3000).max(200000).optional().nullable(),
  dietary_preferences: z.array(DietaryTagSchema).max(10).default([]),
  cuisine_preferences: z.array(CuisineSlugSchema).max(15).default([]),
  default_safety_buffer_minutes: z.number().int().min(5).max(45).default(15),
  default_min_window_minutes: z.number().int().min(10).max(120).default(20),
  social_visibility_opt_in: z.boolean().default(true),
  analytics_consent: z.boolean().default(true),
  ai_assist_consent: z.boolean().default(true),
});
export type CompleteOnboardingRequest = z.infer<typeof CompleteOnboardingRequestSchema>;

export const VendorTypeEnum = z.enum(['shop', 'canteen', 'restaurant', 'food_booth']);
export type VendorType = z.infer<typeof VendorTypeEnum>;

export const VendorBusyModeEnum = z.enum(['normal', 'busy', 'paused']);
export type VendorBusyMode = z.infer<typeof VendorBusyModeEnum>;

export const VendorStaffRoleEnum = z.enum(['owner', 'manager', 'cashier', 'viewer']);
export type VendorStaffRole = z.infer<typeof VendorStaffRoleEnum>;

export const CampusOrderStatusEnum = z.enum([
  'placed',
  'preparing',
  'ready_for_pickup',
  'picked_up',
  'cancelled',
]);
export type CampusOrderStatus = z.infer<typeof CampusOrderStatusEnum>;

export const VendorRightsSchema = z.object({
  can_edit_menu: z.boolean().default(true),
  can_manage_orders: z.boolean().default(true),
  can_toggle_store: z.boolean().default(true),
  can_view_insights: z.boolean().default(true),
});
export type VendorRights = z.infer<typeof VendorRightsSchema>;

export const VendorShopStatusEnum = z.enum([
  'open',
  'temporarily_closed',
  'permanently_closed',
]);
export type VendorShopStatus = z.infer<typeof VendorShopStatusEnum>;

export const VendorMenuItemSchema = z.object({
  id: z.string().uuid(),
  venue_id: z.string().uuid(),
  name: z.string().min(2).max(90),
  category: z.string().min(1).max(50),
  cuisine: CuisineSlugSchema,
  price_inr: z.number().int().min(5).max(5000),
  prep_minutes: z.number().int().min(1).max(90),
  is_veg: z.boolean(),
  is_available: z.boolean(),
  stock_quantity: z.number().int().min(0).max(9999).nullable().optional(),
  is_sold_out: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  discount_percent: z.number().int().min(0).max(80),
  description: z.string().nullable(),
  image_key: z.string().nullable(),
  created_at: IsoTimestampWithOffsetSchema,
  updated_at: IsoTimestampWithOffsetSchema,
});
export type VendorMenuItem = z.infer<typeof VendorMenuItemSchema>;

export const UpsertVendorMenuItemRequestSchema = z.object({
  name: z.string().trim().min(2).max(90),
  category: z.string().trim().min(2).max(50).default('Quick Bites'),
  cuisine: CuisineSlugSchema.default('south_indian'),
  price_inr: z.number().int().min(5).max(5000),
  prep_minutes: z.number().int().min(1).max(90).default(8),
  is_veg: z.boolean().default(true),
  is_available: z.boolean().default(true),
  stock_quantity: z.number().int().min(0).max(9999).nullable().optional(),
  is_sold_out: z.boolean().optional().default(false),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).optional().default([]),
  discount_percent: z.number().int().min(0).max(80).default(0),
  description: z.string().trim().max(260).nullable().optional(),
  image_key: z.string().trim().max(40).nullable().optional(),
});
export type UpsertVendorMenuItemRequest = z.infer<typeof UpsertVendorMenuItemRequestSchema>;

export const VendorVenueSchema = z.object({
  id: z.string().uuid(),
  owner_user_id: z.string().uuid(),
  name: z.string().min(2).max(100),
  venue_type: VendorTypeEnum,
  campus_zone_id: CampusZoneEnum,
  college_id: z.string().uuid().nullable().optional(),
  college_name: z.string().nullable().optional(),
  campus_spot_id: z.string().uuid().nullable().optional(),
  campus_spot_name: z.string().nullable().optional(),
  exact_landmark: z.string().nullable().optional(),
  service_areas: z.array(SelectedLocationSchema).optional(),
  shop_status: VendorShopStatusEnum.optional(),
  closure_reason: z.string().nullable().optional(),
  address_line: z.string().min(2).max(180),
  map_lat: z.number().nullable(),
  map_lng: z.number().nullable(),
  opening_time: z.string(),
  closing_time: z.string(),
  avg_prep_minutes: z.number().int().min(2).max(90),
  is_open_now: z.boolean(),
  busy_mode: VendorBusyModeEnum,
  veg_friendly: z.boolean(),
  contact_phone: z.string().nullable(),
  banner_tagline: z.string().nullable(),
  description: z.string().nullable(),
  rights: VendorRightsSchema,
  created_at: IsoTimestampWithOffsetSchema,
  updated_at: IsoTimestampWithOffsetSchema,
});
export type VendorVenue = z.infer<typeof VendorVenueSchema>;

export const UpsertVendorVenueRequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  venue_type: VendorTypeEnum,
  campus_zone_id: CampusZoneEnum.default('central_canteen'),
  college_id: z.string().uuid().nullable().optional(),
  college_name: z.string().trim().max(160).nullable().optional(),
  campus_spot_id: z.string().uuid().nullable().optional(),
  campus_spot_name: z.string().trim().max(120).nullable().optional(),
  exact_landmark: z.string().trim().max(180).nullable().optional(),
  service_areas: z.array(SelectedLocationSchema).max(12).optional().default([]),
  shop_status: VendorShopStatusEnum.optional().default('open'),
  closure_reason: z.string().trim().max(240).nullable().optional(),
  address_line: z.string().trim().min(2).max(180),
  map_lat: z.number().min(-90).max(90).nullable().optional(),
  map_lng: z.number().min(-180).max(180).nullable().optional(),
  opening_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('08:00'),
  closing_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('22:00'),
  avg_prep_minutes: z.number().int().min(2).max(90).default(10),
  is_open_now: z.boolean().default(true),
  busy_mode: VendorBusyModeEnum.default('normal'),
  veg_friendly: z.boolean().default(true),
  contact_phone: z.string().trim().max(24).nullable().optional(),
  banner_tagline: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(400).nullable().optional(),
});
export type UpsertVendorVenueRequest = z.infer<typeof UpsertVendorVenueRequestSchema>;

export const VendorStaffMemberSchema = z.object({
  id: z.string().uuid(),
  venue_id: z.string().uuid(),
  user_id: z.string().uuid().nullable(),
  staff_email: z.string().email(),
  staff_name: z.string().min(2).max(60),
  staff_role: VendorStaffRoleEnum,
  can_manage_menu: z.boolean(),
  can_manage_orders: z.boolean(),
  can_toggle_store: z.boolean(),
  can_view_insights: z.boolean(),
  created_at: IsoTimestampWithOffsetSchema,
});
export type VendorStaffMember = z.infer<typeof VendorStaffMemberSchema>;

export const InviteVendorStaffRequestSchema = z.object({
  staff_name: z.string().trim().min(2).max(60),
  staff_email: z.string().trim().email(),
  staff_role: VendorStaffRoleEnum.default('manager'),
  can_manage_menu: z.boolean().default(true),
  can_manage_orders: z.boolean().default(true),
  can_toggle_store: z.boolean().default(true),
  can_view_insights: z.boolean().default(true),
});

export const CampusOrderItemSchema = z.object({
  item_id: z.string().min(1),
  name: z.string().min(1),
  qty: z.number().int().min(1).max(30),
  unit_price_inr: z.number().int().min(0),
});

export const CampusOrderSchema = z.object({
  id: z.string().uuid(),
  order_number: z.string().optional(),
  student_user_id: z.string().uuid(),
  student_name: z.string().optional(),
  student_persona: z.string().nullable().optional(),
  venue_id: z.string().uuid().nullable(),
  venue_name: z.string(),
  items: z.array(CampusOrderItemSchema),
  total_inr: z.number().int().min(0),
  pickup_window_label: z.string(),
  pickup_code: z.string(),
  status: CampusOrderStatusEnum,
  note: z.string().nullable(),
  created_at: IsoTimestampWithOffsetSchema,
  updated_at: IsoTimestampWithOffsetSchema,
});
export type CampusOrder = z.infer<typeof CampusOrderSchema>;

export const CreateCampusOrderRequestSchema = z.object({
  venue_id: z.string().uuid().nullable().optional(),
  venue_name: z.string().trim().min(2).max(100),
  items: z.array(CampusOrderItemSchema).min(1).max(30),
  total_inr: z.number().int().min(1),
  pickup_window_label: z.string().trim().min(2).max(80),
  note: z.string().trim().max(200).nullable().optional(),
});

export const UpdateCampusOrderStatusRequestSchema = z.object({
  status: CampusOrderStatusEnum,
});

export const PartnerTableReservationDecisionRequestSchema = z.object({
  decision: z.enum(['acknowledge', 'accept', 'decline']),
  decline_reason: z.string().trim().min(4).max(280).nullable().optional(),
});
export type PartnerTableReservationDecisionRequest = z.infer<
  typeof PartnerTableReservationDecisionRequestSchema
>;

export const VendorDashboardResponseSchema = z.object({
  user: UserProfileSchema,
  venue: VendorVenueSchema.nullable(),
  menu_items: z.array(VendorMenuItemSchema),
  orders: z.array(CampusOrderSchema),
  staff: z.array(VendorStaffMemberSchema),
  reservations: z.array(OpenTablePublicSummarySchema).optional(),
  managed_college: CollegeSummarySchema.nullable().optional(),
  college_spots: z.array(CampusSpotSchema).optional(),
  unread_notifications_count: z.number().int().min(0).optional(),
  my_rights: VendorRightsSchema.extend({
    staff_role: VendorStaffRoleEnum,
  }),
  summary: z.object({
    today_orders_count: z.number().int().min(0),
    active_orders_count: z.number().int().min(0),
    today_revenue_inr: z.number().int().min(0),
    active_menu_count: z.number().int().min(0),
  }),
});
export type VendorDashboardResponse = z.infer<typeof VendorDashboardResponseSchema>;
