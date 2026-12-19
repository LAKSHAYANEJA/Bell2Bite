import { z } from 'zod';
import { IsoTimestampWithOffsetSchema } from './common.js';

export const CampusSpotCategoryEnum = z.enum([
  'gate',
  'canteen_hub',
  'academic_block',
  'hostel_hub',
  'landmark',
]);
export type CampusSpotCategory = z.infer<typeof CampusSpotCategoryEnum>;

export const CampusSpotSchema = z.object({
  id: z.string().uuid(),
  college_id: z.string().uuid(),
  name: z.string().min(2).max(120),
  category: CampusSpotCategoryEnum,
  map_lat: z.number().min(-90).max(90),
  map_lng: z.number().min(-180).max(180),
  description: z.string().nullable(),
  is_official: z.boolean(),
  created_at: IsoTimestampWithOffsetSchema,
});
export type CampusSpot = z.infer<typeof CampusSpotSchema>;

export const CreateCampusSpotRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: CampusSpotCategoryEnum.default('landmark'),
  map_lat: z.number().min(-90).max(90),
  map_lng: z.number().min(-180).max(180),
  description: z.string().trim().max(240).nullable().optional(),
});
export type CreateCampusSpotRequest = z.infer<typeof CreateCampusSpotRequestSchema>;

export const CollegeSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(160),
  short_name: z.string().nullable().optional(),
  place_label: z.string().min(2).max(240),
  osm_place_id: z.string().nullable().optional(),
  city_or_village: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  pincode: z.string().nullable().optional(),
  country: z.string().default('India'),
  lat: z.number(),
  lng: z.number(),
  admin_user_id: z.string().uuid().nullable().optional(),
  admin_verified: z.boolean().default(false),
  spots_count: z.number().int().min(0).optional(),
  venues_count: z.number().int().min(0).optional(),
  spots: z.array(CampusSpotSchema).optional(),
});
export type CollegeSummary = z.infer<typeof CollegeSummarySchema>;

export const ResolveCollegeRequestSchema = z.object({
  name: z.string().trim().min(2).max(160),
  short_name: z.string().trim().max(60).nullable().optional(),
  place_label: z.string().trim().min(2).max(240),
  osm_place_id: z.string().trim().max(120).nullable().optional(),
  city_or_village: z.string().trim().max(120).nullable().optional(),
  district: z.string().trim().max(120).nullable().optional(),
  state: z.string().trim().max(120).nullable().optional(),
  pincode: z.string().trim().max(20).nullable().optional(),
  country: z.string().trim().max(80).default('India'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  claim_as_admin: z.boolean().optional().default(false),
});
export type ResolveCollegeRequest = z.infer<typeof ResolveCollegeRequestSchema>;

export const PlaceSearchCandidateSchema = z.object({
  source: z.enum(['bell2bite_college', 'elasticsearch', 'photon_osm', 'nominatim_osm']),
  college_id: z.string().uuid().nullable().optional(),
  osm_place_id: z.string().nullable().optional(),
  name: z.string().min(1),
  place_label: z.string().min(1),
  city_or_village: z.string().nullable().optional(),
  district: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  pincode: z.string().nullable().optional(),
  country: z.string().default('India'),
  lat: z.number(),
  lng: z.number(),
  spots_count: z.number().int().min(0).optional(),
  venues_count: z.number().int().min(0).optional(),
});
export type PlaceSearchCandidate = z.infer<typeof PlaceSearchCandidateSchema>;

export const NotificationCategoryEnum = z.enum([
  'order_placed',
  'order_status',
  'afterclass_request',
  'afterclass_decision',
  'afterclass_invitation',
  'afterclass_venue_response',
  'cravegraph_major',
  'new_restaurant',
  'campus_spot_update',
  'system_notice',
]);
export type NotificationCategory = z.infer<typeof NotificationCategoryEnum>;

export const NotificationItemSchema = z.object({
  id: z.string().uuid(),
  recipient_user_id: z.string().uuid(),
  category: NotificationCategoryEnum,
  title: z.string(),
  body: z.string(),
  payload: z.record(z.unknown()).default({}),
  is_read: z.boolean(),
  created_at: IsoTimestampWithOffsetSchema,
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationsListResponseSchema = z.object({
  items: z.array(NotificationItemSchema),
  unread_count: z.number().int().min(0),
});
export type NotificationsListResponse = z.infer<typeof NotificationsListResponseSchema>;
