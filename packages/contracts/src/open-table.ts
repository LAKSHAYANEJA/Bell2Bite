import { z } from 'zod';
import {
  IsoTimestampWithOffsetSchema,
  PaginationMetaSchema,
} from './common.js';
import {
  BudgetBandEnum,
  CampusZoneEnum,
  JoinRequestDecisionEnum,
  JoinRequestStatusEnum,
  OpenTableStatusEnum,
  OpenTableVisibilityEnum,
  ReportReasonCodeEnum,
  ReportTargetTypeEnum,
} from './enums.js';
import { CuisineSlugSchema } from './user.js';

export const OpenTablePublicSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(3).max(100),
  host_user_id: z.string().uuid(),
  host_display_name: z.string().min(2).max(60),
  start_at: IsoTimestampWithOffsetSchema,
  end_at: IsoTimestampWithOffsetSchema.nullable(),
  expires_at: IsoTimestampWithOffsetSchema,
  area_id: CampusZoneEnum,
  area_label: z.string().min(1),
  cuisine: CuisineSlugSchema,
  budget_band: BudgetBandEnum,
  capacity: z.number().int().min(2).max(12),
  seats_taken: z.number().int().min(1).max(12),
  remaining_seats: z.number().int().min(0).max(11),
  visibility: OpenTableVisibilityEnum,
  house_rules: z.string().nullable(),
  status: OpenTableStatusEnum,
  viewer_is_host: z.boolean(),
  viewer_request_status: JoinRequestStatusEnum.nullable(),
  show_on_map: z.boolean().optional(),
  map_lat: z.number().nullable().optional(),
  map_lng: z.number().nullable().optional(),
  is_demo: z.boolean().optional(),
  college_id: z.string().uuid().nullable().optional(),
  campus_spot_id: z.string().uuid().nullable().optional(),
  custom_spot_name: z.string().nullable().optional(),
  target_audience: z.enum(['students_primary', 'all_campus']).optional(),
  partner_venue_id: z.string().uuid().nullable().optional(),
  partner_venue_name: z.string().nullable().optional(),
  partner_ack_status: z.enum(['none', 'pending', 'acknowledged', 'accepted', 'declined']).optional(),
  partner_decline_reason: z.string().nullable().optional(),
  created_at: IsoTimestampWithOffsetSchema,
});
export type OpenTablePublicSummary = z.infer<typeof OpenTablePublicSummarySchema>;

export const JoinRequestSchema = z.object({
  id: z.string().uuid(),
  open_table_id: z.string().uuid(),
  requester_id: z.string().uuid(),
  requester_display_name: z.string().min(2).max(60),
  status: JoinRequestStatusEnum,
  note: z.string().nullable(),
  created_at: IsoTimestampWithOffsetSchema,
  decided_at: IsoTimestampWithOffsetSchema.nullable(),
});
export type JoinRequest = z.infer<typeof JoinRequestSchema>;

export const OpenTableParticipantSchema = z.object({
  user_id: z.string().uuid(),
  display_name: z.string().min(2).max(60),
  role: z.enum(['host', 'guest']),
});

export const OpenTableDetailSchema = OpenTablePublicSummarySchema.extend({
  venue_note: z.string().nullable(),
  accepted_participants: z.array(OpenTableParticipantSchema),
  join_requests: z.array(JoinRequestSchema),
});
export type OpenTableDetail = z.infer<typeof OpenTableDetailSchema>;

export const OpenTableListResponseSchema = z.object({
  items: z.array(OpenTablePublicSummarySchema),
  pagination: PaginationMetaSchema,
  sort: z.literal('start_at_asc_id_asc'),
});
export type OpenTableListResponse = z.infer<typeof OpenTableListResponseSchema>;

export const CreateOpenTableRequestSchema = z.object({
  title: z.string().trim().min(3).max(100),
  start_at: IsoTimestampWithOffsetSchema,
  end_at: IsoTimestampWithOffsetSchema.nullable().optional(),
  area_id: CampusZoneEnum.default('central_canteen'),
  cuisine: CuisineSlugSchema,
  budget_band: BudgetBandEnum,
  capacity: z.number().int().min(2).max(12),
  visibility: OpenTableVisibilityEnum.default('campus_opt_in'),
  house_rules: z.string().trim().max(280).nullable().optional(),
  venue_note: z.string().trim().max(280).nullable().optional(),
  show_on_map: z.boolean().optional().default(true),
  map_lat: z.number().min(-90).max(90).nullable().optional(),
  map_lng: z.number().min(-180).max(180).nullable().optional(),
  college_id: z.string().uuid().nullable().optional(),
  campus_spot_id: z.string().uuid().nullable().optional(),
  custom_spot_name: z.string().trim().max(120).nullable().optional(),
  target_audience: z.enum(['students_primary', 'all_campus']).optional().default('students_primary'),
  partner_venue_id: z.string().uuid().nullable().optional(),
});
export type CreateOpenTableRequest = z.infer<typeof CreateOpenTableRequestSchema>;

export const CreateJoinRequestSchema = z.object({
  note: z.string().trim().max(200).nullable().optional(),
});

export const DecideJoinRequestSchema = z.object({
  decision: JoinRequestDecisionEnum,
});

export const CreateBlockRequestSchema = z.object({
  blocked_user_id: z.string().uuid(),
});

export const BlockEntrySchema = z.object({
  blocked_user_id: z.string().uuid(),
  display_name: z.string().min(2).max(60),
  created_at: IsoTimestampWithOffsetSchema,
});

export const CreateReportRequestSchema = z.object({
  target_type: ReportTargetTypeEnum,
  target_id: z.string().uuid(),
  reason_code: ReportReasonCodeEnum,
  details: z.string().trim().max(500).nullable().optional(),
});

export const AbuseReportResponseSchema = z.object({
  id: z.string().uuid(),
  target_type: ReportTargetTypeEnum,
  target_id: z.string().uuid(),
  reason_code: ReportReasonCodeEnum,
  status: z.enum(['submitted', 'reviewing', 'resolved', 'dismissed']),
  created_at: IsoTimestampWithOffsetSchema,
});
