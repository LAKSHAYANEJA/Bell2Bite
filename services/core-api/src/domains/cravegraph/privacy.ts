import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import type { CountBand, TimeBucket } from '@bell2bite/contracts';

export function mapTimestampToTimeBucket(
  isoTimestamp: string,
  timezone = 'Asia/Kolkata'
): { timeBucket: TimeBucket; eventDate: string } {
  const dt = DateTime.fromISO(isoTimestamp, { setZone: true }).setZone(timezone);
  const effective = dt.isValid ? dt : DateTime.now().setZone(timezone);
  const hour = effective.hour;
  const eventDate = effective.toISODate()!;

  let timeBucket: TimeBucket;
  if (hour < 10) {
    timeBucket = 'breakfast_08_10';
  } else if (hour < 12) {
    timeBucket = 'midday_10_12';
  } else if (hour < 14) {
    timeBucket = 'lunch_12_14';
  } else if (hour < 16) {
    timeBucket = 'afternoon_14_16';
  } else if (hour < 19) {
    timeBucket = 'evening_16_19';
  } else if (hour < 22) {
    timeBucket = 'dinner_19_22';
  } else {
    timeBucket = 'late_22_00';
  }

  return { timeBucket, eventDate };
}

export function computeDailyActorHash(
  userId: string,
  eventDate: string,
  salt: string
): string {
  return crypto
    .createHmac('sha256', salt)
    .update(`${eventDate}:${userId}`)
    .digest('hex');
}

export function quantizeCountBand(
  count: number,
  minThreshold = 10
): CountBand | 'suppressed' {
  if (count < minThreshold) return 'suppressed';
  if (count <= 24) return '10-24';
  if (count <= 49) return '25-49';
  if (count <= 99) return '50-99';
  return '100+';
}

export interface RawAggregateBucket {
  raw_event_count: number;
  distinct_actor_count: number;
  is_suppressed: boolean;
}

export function isCohortSafe(
  bucket: RawAggregateBucket,
  minThreshold = 10
): boolean {
  return (
    !bucket.is_suppressed &&
    bucket.distinct_actor_count >= minThreshold &&
    bucket.raw_event_count >= minThreshold
  );
}
