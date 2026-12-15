import { DateTime } from 'luxon';
import {
  PutTimetableRequestSchema,
  type MealWindowsResponse,
  type PutTimetableRequest,
  type TimetableResponse,
  type Weekday,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import { conflictError } from '../../errors.js';
import {
  assertValidIanaTimezone,
  calculateMealWindows,
  type TimetableSlotRecord,
} from './calculator.js';

interface TimetableMetaRow {
  user_id: string;
  timezone: string;
  safety_buffer_minutes: number;
  min_window_minutes: number;
  version: number;
  updated_at: Date;
}

interface SlotRow {
  id: string;
  weekday: Weekday;
  start_time: string;
  end_time: string;
  label: string;
  course_code: string | null;
  campus_zone: string | null;
  is_active: boolean;
}

function normalizeDbTime(timeStr: string): string {
  return timeStr.slice(0, 5);
}

export async function getTimetable(
  db: DbHandle,
  cache: CacheHandle,
  config: AppConfig,
  userId: string
): Promise<TimetableResponse & { timetable_exists: boolean }> {
  const cacheKey = `timetable:${userId}`;
  const cached = await cache.getJson<TimetableResponse & { timetable_exists: boolean }>(
    'timetable',
    cacheKey
  );
  if (cached) {
    return cached;
  }

  const metaRes = await db.query<TimetableMetaRow>(
    `SELECT user_id, timezone, safety_buffer_minutes, min_window_minutes, version, updated_at
     FROM user_timetables
     WHERE user_id = $1`,
    [userId]
  );

  if (!metaRes.rows[0]) {
    const empty: TimetableResponse & { timetable_exists: boolean } = {
      user_id: userId,
      timezone: config.DEFAULT_TIMEZONE,
      safety_buffer_minutes: config.DEFAULT_SAFETY_BUFFER_MINUTES,
      min_window_minutes: config.MIN_USABLE_MEAL_WINDOW_MINUTES,
      timetable_version: 0,
      updated_at: null,
      slots: [],
      timetable_exists: false,
    };
    return empty;
  }

  const meta = metaRes.rows[0];
  const slotsRes = await db.query<SlotRow>(
    `SELECT id, weekday, start_time::text, end_time::text, label, course_code, campus_zone, is_active
     FROM timetable_slots
     WHERE user_id = $1
     ORDER BY
       CASE weekday
         WHEN 'mon' THEN 1 WHEN 'tue' THEN 2 WHEN 'wed' THEN 3
         WHEN 'thu' THEN 4 WHEN 'fri' THEN 5 WHEN 'sat' THEN 6 ELSE 7
       END,
       start_time ASC,
       id ASC`,
    [userId]
  );

  const response: TimetableResponse & { timetable_exists: boolean } = {
    user_id: userId,
    timezone: meta.timezone,
    safety_buffer_minutes: meta.safety_buffer_minutes,
    min_window_minutes: meta.min_window_minutes,
    timetable_version: meta.version,
    updated_at: meta.updated_at.toISOString(),
    slots: slotsRes.rows.map((s) => ({
      id: s.id,
      weekday: s.weekday,
      start_time: normalizeDbTime(s.start_time),
      end_time: normalizeDbTime(s.end_time),
      label: s.label,
      course_code: s.course_code,
      campus_zone: s.campus_zone as TimetableResponse['slots'][number]['campus_zone'],
      is_active: s.is_active,
    })),
    timetable_exists: true,
  };

  await cache.setJson('timetable', cacheKey, response, 120);
  return response;
}

export async function putTimetable(
  db: DbHandle,
  cache: CacheHandle,
  config: AppConfig,
  userId: string,
  rawInput: unknown
): Promise<TimetableResponse> {
  const input: PutTimetableRequest = PutTimetableRequestSchema.parse(rawInput);
  assertValidIanaTimezone(input.timezone);

  await db.withTransaction(async (client) => {
    const existingRes = await client.query<{ version: number; safety_buffer_minutes: number; min_window_minutes: number }>(
      `SELECT version, safety_buffer_minutes, min_window_minutes
       FROM user_timetables
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    const existing = existingRes.rows[0];
    if (
      input.expected_version !== undefined &&
      existing &&
      existing.version !== input.expected_version
    ) {
      throw conflictError(
        `Timetable version mismatch: expected ${input.expected_version}, current ${existing.version}.`,
        [{ field: 'expected_version', issue: 'stale_timetable_version' }]
      );
    }

    const buffer =
      input.safety_buffer_minutes ??
      existing?.safety_buffer_minutes ??
      config.DEFAULT_SAFETY_BUFFER_MINUTES;
    const minWindow =
      input.min_window_minutes ??
      existing?.min_window_minutes ??
      config.MIN_USABLE_MEAL_WINDOW_MINUTES;

    if (!existing) {
      await client.query(
        `INSERT INTO user_timetables (user_id, timezone, safety_buffer_minutes, min_window_minutes, version)
         VALUES ($1, $2, $3, $4, 1)`,
        [userId, input.timezone, buffer, minWindow]
      );
    } else {
      await client.query(
        `UPDATE user_timetables
         SET timezone = $2,
             safety_buffer_minutes = $3,
             min_window_minutes = $4,
             version = version + 1,
             updated_at = now()
         WHERE user_id = $1`,
        [userId, input.timezone, buffer, minWindow]
      );
    }

    await client.query('DELETE FROM timetable_slots WHERE user_id = $1', [userId]);

    for (const slot of input.slots) {
      await client.query(
        `INSERT INTO timetable_slots (user_id, weekday, start_time, end_time, label, course_code, campus_zone, is_active)
         VALUES ($1, $2, $3::time, $4::time, $5, $6, $7, $8)`,
        [
          userId,
          slot.weekday,
          slot.start_time,
          slot.end_time,
          slot.label,
          slot.course_code ?? null,
          slot.campus_zone ?? null,
          slot.is_active ?? true,
        ]
      );
    }
  });

  await cache.del(`timetable:${userId}`);
  await cache.delPrefix(`meal_windows:${userId}:`);

  const saved = await getTimetable(db, cache, config, userId);
  const { timetable_exists: _ignored, ...clean } = saved;
  return clean;
}

export async function getMealWindows(
  db: DbHandle,
  cache: CacheHandle,
  telemetry: TelemetryRegistry,
  config: AppConfig,
  userId: string,
  query: {
    date?: string;
    safety_buffer_minutes?: number;
    day_start?: string;
    day_end?: string;
  }
): Promise<MealWindowsResponse> {
  const timetable = await getTimetable(db, cache, config, userId);
  const targetDate =
    query.date ??
    DateTime.now().setZone(timetable.timezone).toISODate()!;
  const buffer = query.safety_buffer_minutes ?? timetable.safety_buffer_minutes;
  const dayStart = query.day_start ?? '07:30';
  const dayEnd = query.day_end ?? '22:30';

  const cacheKey = `meal_windows:${userId}:${timetable.timetable_version}:${targetDate}:${buffer}:${dayStart}:${dayEnd}`;
  const cached = await cache.getJson<MealWindowsResponse>('meal_windows', cacheKey);
  if (cached) {
    return { ...cached, cache_hit: true };
  }

  const startHr = process.hrtime.bigint();
  const result = calculateMealWindows({
    date: targetDate,
    timezone: timetable.timezone,
    timetableExists: timetable.timetable_exists,
    timetableVersion: timetable.timetable_version,
    safetyBufferMinutes: buffer,
    minWindowMinutes: timetable.min_window_minutes,
    slots: timetable.slots as TimetableSlotRecord[],
    dayStartHHMM: dayStart,
    dayEndHHMM: dayEnd,
  });
  const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
  telemetry.timetableCalcDurationMs.observe(elapsedMs);

  await cache.setJson('meal_windows', cacheKey, result, 120);
  return result;
}
