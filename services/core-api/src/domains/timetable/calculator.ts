import { DateTime } from 'luxon';
import type {
  MealWindow,
  MealWindowsResponse,
  ShortGap,
  Weekday,
} from '@bell2bite/contracts';
import { validationError } from '../../errors.js';

export interface TimetableSlotRecord {
  id: string;
  weekday: Weekday;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  label: string;
  course_code: string | null;
  campus_zone: string | null;
  is_active: boolean;
}

export interface CalculateMealWindowsInput {
  date: string; // YYYY-MM-DD
  timezone: string;
  timetableExists: boolean;
  timetableVersion: number;
  safetyBufferMinutes: number;
  minWindowMinutes: number;
  slots: TimetableSlotRecord[];
  dayStartHHMM?: string;
  dayEndHHMM?: string;
  nowIso?: string;
}

const WEEKDAY_BY_LUXON: Record<number, Weekday> = {
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
  7: 'sun',
};

export function assertValidIanaTimezone(timezone: string): void {
  const probe = DateTime.now().setZone(timezone);
  if (!probe.isValid) {
    throw validationError(`Invalid IANA timezone: ${timezone}`, [
      { field: 'timezone', issue: 'must be a valid IANA timezone identifier' },
    ]);
  }
}

export function hhmmToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) {
    throw validationError(`Invalid HH:MM time string: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function localMinutesToIsoWithOffset(
  baseDate: DateTime,
  minutesFromMidnight: number
): string {
  const hour = Math.floor(minutesFromMidnight / 60);
  const minute = minutesFromMidnight % 60;
  const dt = baseDate.set({ hour, minute, second: 0, millisecond: 0 });
  const iso = dt.toISO({ suppressMilliseconds: true });
  if (!iso) {
    throw validationError('Failed to resolve localized timestamp.');
  }
  return iso;
}

interface BusyInterval {
  startMin: number;
  endMin: number;
  firstClassLabel: string;
}

/**
 * Deterministic meal-window calculation engine.
 * Handles overlapping classes, back-to-back lectures, short gaps below buffer,
 * IANA timezone/DST offsets, and missing/free-day timetables.
 */
export function calculateMealWindows(
  input: CalculateMealWindowsInput
): MealWindowsResponse {
  assertValidIanaTimezone(input.timezone);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw validationError('Query parameter "date" must be formatted as YYYY-MM-DD.', [
      { field: 'date', issue: 'invalid_date_format' },
    ]);
  }

  const baseDate = DateTime.fromISO(input.date, { zone: input.timezone });
  if (!baseDate.isValid) {
    throw validationError(`Invalid calendar date: ${input.date}`, [
      { field: 'date', issue: 'invalid_calendar_date' },
    ]);
  }

  const weekday = WEEKDAY_BY_LUXON[baseDate.weekday];
  const computedAt = input.nowIso ?? new Date().toISOString();

  if (!input.timetableExists) {
    return {
      date: input.date,
      timezone: input.timezone,
      weekday,
      status: 'no_timetable',
      calculation_version: '1.0',
      timetable_version: input.timetableVersion,
      cache_hit: false,
      computed_at: computedAt,
      windows: [],
      short_gaps: [],
    };
  }

  const dayStartHHMM = input.dayStartHHMM ?? '07:30';
  const dayEndHHMM = input.dayEndHHMM ?? '22:30';
  const dayStartMin = hhmmToMinutes(dayStartHHMM);
  const dayEndMin = hhmmToMinutes(dayEndHHMM);

  if (dayEndMin <= dayStartMin) {
    throw validationError('day_end must be strictly after day_start.');
  }

  const activeDaySlots = input.slots
    .filter((s) => s.is_active && s.weekday === weekday)
    .map((s) => ({
      startMin: hhmmToMinutes(s.start_time.slice(0, 5)),
      endMin: hhmmToMinutes(s.end_time.slice(0, 5)),
      label: s.label,
    }))
    .filter((s) => s.endMin > s.startMin)
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  if (activeDaySlots.length === 0) {
    const startAt = localMinutesToIsoWithOffset(baseDate, dayStartMin);
    const endAt = localMinutesToIsoWithOffset(baseDate, dayEndMin);
    return {
      date: input.date,
      timezone: input.timezone,
      weekday,
      status: 'free_day',
      calculation_version: '1.0',
      timetable_version: input.timetableVersion,
      cache_hit: false,
      computed_at: computedAt,
      windows: [
        {
          id: `win_${input.date}_${dayStartHHMM.replace(':', '')}_${dayEndHHMM.replace(':', '')}`,
          start: dayStartHHMM,
          end: dayEndHHMM,
          start_at: startAt,
          end_at: endAt,
          available_minutes: dayEndMin - dayStartMin,
          next_class_at: null,
          next_class_start_at: null,
          next_class_label: null,
          safety_buffer_minutes: 0,
          calculation_version: '1.0',
        },
      ],
      short_gaps: [],
    };
  }

  // Merge overlapping or adjacent busy class intervals
  const mergedBusy: BusyInterval[] = [];
  for (const slot of activeDaySlots) {
    const last = mergedBusy[mergedBusy.length - 1];
    if (!last || slot.startMin > last.endMin) {
      mergedBusy.push({
        startMin: slot.startMin,
        endMin: slot.endMin,
        firstClassLabel: slot.label,
      });
    } else {
      last.endMin = Math.max(last.endMin, slot.endMin);
      if (slot.startMin === last.startMin && !last.firstClassLabel.includes(slot.label)) {
        last.firstClassLabel = `${last.firstClassLabel} / ${slot.label}`;
      }
    }
  }

  const windows: MealWindow[] = [];
  const shortGaps: ShortGap[] = [];

  const evaluateGap = (
    gapStartMin: number,
    gapEndMin: number,
    nextClass: BusyInterval | null
  ) => {
    const clampedStart = Math.max(gapStartMin, dayStartMin);
    const clampedEnd = Math.min(gapEndMin, dayEndMin);
    if (clampedEnd <= clampedStart) return;

    const rawMinutes = clampedEnd - clampedStart;
    const buffer = nextClass ? input.safetyBufferMinutes : 0;
    const safeEndMin = clampedEnd - buffer;
    const usableMinutes = safeEndMin - clampedStart;

    if (nextClass && usableMinutes <= 0) {
      shortGaps.push({
        start: minutesToHHMM(clampedStart),
        end: minutesToHHMM(clampedEnd),
        raw_minutes: rawMinutes,
        usable_minutes: 0,
        next_class_at: minutesToHHMM(nextClass.startMin),
        reason: 'below_safety_buffer',
      });
      return;
    }

    if (usableMinutes < input.minWindowMinutes) {
      if (nextClass) {
        shortGaps.push({
          start: minutesToHHMM(clampedStart),
          end: minutesToHHMM(safeEndMin),
          raw_minutes: rawMinutes,
          usable_minutes: usableMinutes,
          next_class_at: minutesToHHMM(nextClass.startMin),
          reason: 'too_short_for_meal',
        });
      }
      return;
    }

    const startHHMM = minutesToHHMM(clampedStart);
    const endHHMM = minutesToHHMM(safeEndMin);

    windows.push({
      id: `win_${input.date}_${startHHMM.replace(':', '')}_${endHHMM.replace(':', '')}`,
      start: startHHMM,
      end: endHHMM,
      start_at: localMinutesToIsoWithOffset(baseDate, clampedStart),
      end_at: localMinutesToIsoWithOffset(baseDate, safeEndMin),
      available_minutes: usableMinutes,
      next_class_at: nextClass ? minutesToHHMM(nextClass.startMin) : null,
      next_class_start_at: nextClass
        ? localMinutesToIsoWithOffset(baseDate, nextClass.startMin)
        : null,
      next_class_label: nextClass ? nextClass.firstClassLabel : null,
      safety_buffer_minutes: buffer,
      calculation_version: '1.0',
    });
  };

  // Before first class
  evaluateGap(dayStartMin, mergedBusy[0].startMin, mergedBusy[0]);

  // Between merged busy intervals
  for (let i = 0; i < mergedBusy.length - 1; i += 1) {
    evaluateGap(mergedBusy[i].endMin, mergedBusy[i + 1].startMin, mergedBusy[i + 1]);
  }

  // After last class
  evaluateGap(mergedBusy[mergedBusy.length - 1].endMin, dayEndMin, null);

  return {
    date: input.date,
    timezone: input.timezone,
    weekday,
    status: 'calculated',
    calculation_version: '1.0',
    timetable_version: input.timetableVersion,
    cache_hit: false,
    computed_at: computedAt,
    windows,
    short_gaps: shortGaps,
  };
}
