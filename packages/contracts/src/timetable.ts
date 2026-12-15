import { z } from 'zod';
import {
  IsoDateSchema,
  IsoTimestampWithOffsetSchema,
  LocalTimeHHMMSchema,
} from './common.js';
import {
  CampusZoneEnum,
  MealWindowStatusEnum,
  ShortGapReasonEnum,
  WeekdayEnum,
} from './enums.js';

export const TimetableSlotInputSchema = z
  .object({
    weekday: WeekdayEnum,
    start_time: LocalTimeHHMMSchema,
    end_time: LocalTimeHHMMSchema,
    label: z.string().trim().min(1).max(80),
    course_code: z.string().trim().max(24).nullable().optional(),
    campus_zone: CampusZoneEnum.nullable().optional(),
    is_active: z.boolean().optional().default(true),
  })
  .refine((slot) => slot.end_time > slot.start_time, {
    message: 'end_time must be strictly after start_time',
    path: ['end_time'],
  });
export type TimetableSlotInput = z.infer<typeof TimetableSlotInputSchema>;

export const TimetableSlotSchema = z.object({
  id: z.string().uuid(),
  weekday: WeekdayEnum,
  start_time: LocalTimeHHMMSchema,
  end_time: LocalTimeHHMMSchema,
  label: z.string().min(1).max(80),
  course_code: z.string().nullable(),
  campus_zone: CampusZoneEnum.nullable(),
  is_active: z.boolean(),
});
export type TimetableSlot = z.infer<typeof TimetableSlotSchema>;

export const TimetableResponseSchema = z.object({
  user_id: z.string().uuid(),
  timezone: z.string().min(1),
  safety_buffer_minutes: z.number().int().min(5).max(60),
  min_window_minutes: z.number().int().min(10).max(120),
  timetable_version: z.number().int().min(0),
  updated_at: IsoTimestampWithOffsetSchema.nullable(),
  slots: z.array(TimetableSlotSchema),
});
export type TimetableResponse = z.infer<typeof TimetableResponseSchema>;

export const PutTimetableRequestSchema = z.object({
  timezone: z.string().min(1).max(64),
  safety_buffer_minutes: z.number().int().min(5).max(60).optional(),
  min_window_minutes: z.number().int().min(10).max(120).optional(),
  expected_version: z.number().int().min(0).optional(),
  slots: z.array(TimetableSlotInputSchema).max(120),
});
export type PutTimetableRequest = z.infer<typeof PutTimetableRequestSchema>;

export const MealWindowSchema = z.object({
  id: z.string().min(1),
  start: LocalTimeHHMMSchema,
  end: LocalTimeHHMMSchema,
  start_at: IsoTimestampWithOffsetSchema,
  end_at: IsoTimestampWithOffsetSchema,
  available_minutes: z.number().int().nonnegative(),
  next_class_at: LocalTimeHHMMSchema.nullable(),
  next_class_start_at: IsoTimestampWithOffsetSchema.nullable(),
  next_class_label: z.string().nullable(),
  safety_buffer_minutes: z.number().int().nonnegative(),
  calculation_version: z.literal('1.0'),
});
export type MealWindow = z.infer<typeof MealWindowSchema>;

export const ShortGapSchema = z.object({
  start: LocalTimeHHMMSchema,
  end: LocalTimeHHMMSchema,
  raw_minutes: z.number().int().nonnegative(),
  usable_minutes: z.number().int().nonnegative(),
  next_class_at: LocalTimeHHMMSchema,
  reason: ShortGapReasonEnum,
});
export type ShortGap = z.infer<typeof ShortGapSchema>;

export const MealWindowsResponseSchema = z.object({
  date: IsoDateSchema,
  timezone: z.string().min(1),
  weekday: WeekdayEnum,
  status: MealWindowStatusEnum,
  calculation_version: z.literal('1.0'),
  timetable_version: z.number().int().min(0),
  cache_hit: z.boolean(),
  computed_at: IsoTimestampWithOffsetSchema,
  windows: z.array(MealWindowSchema),
  short_gaps: z.array(ShortGapSchema),
});
export type MealWindowsResponse = z.infer<typeof MealWindowsResponseSchema>;
