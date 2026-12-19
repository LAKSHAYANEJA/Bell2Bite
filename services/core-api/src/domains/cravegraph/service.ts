import {
  FoodInteractionEventInputSchema,
  type BudgetBand,
  type CampusZone,
  type CraveGraphInsightItem,
  type CraveGraphInsightsResponse,
  type EventIngestResponse,
  type TimeBucket,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import {
  computeDailyActorHash,
  isCohortSafe,
  mapTimestampToTimeBucket,
} from './privacy.js';
import { notifyCollegeUsers } from '../notifications/service.js';

export async function ingestFoodInteractionEvent(
  db: DbHandle,
  config: AppConfig,
  userId: string,
  rawInput: unknown
): Promise<EventIngestResponse> {
  const input = FoodInteractionEventInputSchema.parse(rawInput);

  // Explicit, revocable consent check from DB (never trust client flag)
  const prefRes = await db.query<{ analytics_consent: boolean }>(
    `SELECT analytics_consent FROM user_preferences WHERE user_id = $1`,
    [userId]
  );

  const hasConsent = prefRes.rows[0]?.analytics_consent === true;
  if (!hasConsent) {
    return {
      recorded: false,
      event_id: null,
      reason: 'analytics_consent_not_granted',
      time_bucket: null,
      coarse_area: input.coarse_area,
    };
  }

  const occurredAt = input.occurred_at ?? new Date().toISOString();
  const { timeBucket, eventDate } = mapTimestampToTimeBucket(
    occurredAt,
    config.DEFAULT_TIMEZONE
  );
  const actorBucketHash = computeDailyActorHash(
    userId,
    eventDate,
    config.CRAVEGRAPH_AGGREGATION_SALT
  );

  const ins = await db.query<{ event_id: string }>(
    `
    INSERT INTO food_interaction_events (
      event_type, coarse_area, time_bucket, event_date, cuisine, budget_band,
      actor_bucket_hash, consent_scope, is_synthetic, source, expires_at
    ) VALUES (
      $1::interaction_event_type, $2, $3::time_bucket_enum, $4::date, $5, $6::budget_band,
      $7, 'analytics_v1', false, 'consented_telemetry',
      now() + ($8 || ' days')::interval
    )
    RETURNING event_id
  `,
    [
      input.event_type,
      input.coarse_area,
      timeBucket,
      eventDate,
      input.cuisine ?? 'unspecified',
      input.budget_band ?? '100_200',
      actorBucketHash,
      String(config.EVENT_RETENTION_DAYS),
    ]
  );

  // Notify only on major campus cohort rush milestones (10, 25, 50, 100...)
  const countCheck = await db.query<{ cnt: number }>(
    `SELECT COUNT(DISTINCT actor_bucket_hash)::int AS cnt
     FROM food_interaction_events
     WHERE coarse_area = $1 AND event_date = $2::date`,
    [input.coarse_area, eventDate]
  );
  const distinctCount = countCheck.rows[0]?.cnt ?? 0;
  if (distinctCount === 10 || distinctCount === 25 || distinctCount === 50 || distinctCount === 100) {
    void notifyCollegeUsers(db, {
      category: 'cravegraph_major',
      title: `Major Campus Rush Alert (${distinctCount}+ peers active)`,
      body: `High food interest spotted around ${input.coarse_area.replace(/_/g, ' ')} — expect longer queues and order slightly early!`,
      payload: { coarse_area: input.coarse_area, distinct_actors: distinctCount },
    });
  }

  return {
    recorded: true,
    event_id: ins.rows[0].event_id,
    reason: 'recorded',
    time_bucket: timeBucket,
    coarse_area: input.coarse_area,
  };
}

export interface CraveGraphQueryFilters {
  period?: string;
  cohort_key?: string;
  area_id?: CampusZone;
  cuisine?: string;
  budget_band?: BudgetBand;
  time_bucket?: TimeBucket;
  include_synthetic: boolean;
  limit: number;
  offset: number;
}

interface AggregateRow {
  id: string;
  period: string;
  cohort_key: string;
  coarse_area: CampusZone;
  area_label: string;
  cuisine: string;
  time_bucket: TimeBucket;
  budget_band: BudgetBand;
  raw_event_count: number;
  distinct_actor_count: number;
  count_band: CraveGraphInsightItem['count_band'];
  cohort_size_band: CraveGraphInsightItem['cohort_size_band'];
  is_suppressed: boolean;
  source: CraveGraphInsightItem['source'];
  source_version: string;
  is_synthetic: boolean;
  freshness: CraveGraphInsightItem['freshness'];
  computed_at: Date;
  limitations: string;
}

export async function getCraveGraphInsights(
  db: DbHandle,
  cache: CacheHandle,
  config: AppConfig,
  filters: CraveGraphQueryFilters
): Promise<CraveGraphInsightsResponse> {
  const threshold = config.CRAVEGRAPH_MIN_COHORT_THRESHOLD;
  const cacheKey = `cravegraph:insights:${threshold}:${JSON.stringify(filters)}`;
  const cached = await cache.getJson<CraveGraphInsightsResponse>(
    'cravegraph_insights',
    cacheKey
  );
  if (cached) {
    return cached;
  }

  const baseConditions: string[] = [];
  const params: unknown[] = [threshold];
  let idx = 2;

  if (filters.period) {
    baseConditions.push(`period = $${idx}`);
    params.push(filters.period);
    idx += 1;
  }
  if (filters.cohort_key) {
    baseConditions.push(`cohort_key = $${idx}`);
    params.push(filters.cohort_key);
    idx += 1;
  }
  if (filters.area_id) {
    baseConditions.push(`coarse_area = $${idx}`);
    params.push(filters.area_id);
    idx += 1;
  }
  if (filters.cuisine) {
    baseConditions.push(`cuisine = $${idx}`);
    params.push(filters.cuisine);
    idx += 1;
  }
  if (filters.budget_band) {
    baseConditions.push(`budget_band = $${idx}::budget_band`);
    params.push(filters.budget_band);
    idx += 1;
  }
  if (filters.time_bucket) {
    baseConditions.push(`time_bucket = $${idx}::time_bucket_enum`);
    params.push(filters.time_bucket);
    idx += 1;
  }
  if (!filters.include_synthetic) {
    baseConditions.push(`is_synthetic = false`);
  }

  const filterSql = baseConditions.length > 0 ? `AND ${baseConditions.join(' AND ')}` : '';

  // Compute suppressed_buckets_count strictly at period/synthetic granularity
  // (ignoring narrow sub-filters like cuisine/area/budget/time_bucket) so attackers
  // cannot probe narrow slices as a presence-differencing oracle for <10 cohorts.
  const suppressedConditions: string[] = [];
  const suppressedParams: unknown[] = [threshold];
  let sIdx = 2;
  if (filters.period) {
    suppressedConditions.push(`period = $${sIdx}`);
    suppressedParams.push(filters.period);
    sIdx += 1;
  }
  if (!filters.include_synthetic) {
    suppressedConditions.push(`is_synthetic = false`);
  }
  const suppressedFilterSql =
    suppressedConditions.length > 0 ? `AND ${suppressedConditions.join(' AND ')}` : '';

  const visibleCountRes = await db.query<{ visible_total: number }>(
    `
    SELECT COUNT(*)::int AS visible_total
    FROM demand_aggregates
    WHERE is_suppressed = false
      AND distinct_actor_count >= $1
      AND raw_event_count >= $1
      ${filterSql}
  `,
    params
  );

  const suppressedCountRes = await db.query<{ suppressed_total: number }>(
    `
    SELECT COUNT(*)::int AS suppressed_total
    FROM demand_aggregates
    WHERE (
      is_suppressed = true
      OR distinct_actor_count < $1
      OR raw_event_count < $1
    )
    ${suppressedFilterSql}
  `,
    suppressedParams
  );

  const visibleTotal = visibleCountRes.rows[0]?.visible_total ?? 0;
  const suppressedTotal = suppressedCountRes.rows[0]?.suppressed_total ?? 0;

  const listParams = [...params, filters.limit, filters.offset];
  const rowsRes = await db.query<AggregateRow>(
    `
    SELECT
      id, period, cohort_key, coarse_area, area_label, cuisine, time_bucket,
      budget_band, raw_event_count, distinct_actor_count, count_band,
      cohort_size_band, is_suppressed, source, source_version, is_synthetic,
      freshness, computed_at, limitations
    FROM demand_aggregates
    WHERE is_suppressed = false
      AND distinct_actor_count >= $1
      AND raw_event_count >= $1
      ${filterSql}
    ORDER BY period DESC, cohort_key ASC, time_bucket ASC, id ASC
    LIMIT $${idx} OFFSET $${idx + 1}
  `,
    listParams
  );

  // Defense-in-depth projection: verify cohort safety in application memory & omit raw counts
  const items: CraveGraphInsightItem[] = rowsRes.rows
    .filter((row) => isCohortSafe(row, threshold))
    .map((row) => ({
      id: row.id,
      period: row.period,
      cohort_key: row.cohort_key,
      coarse_area: row.coarse_area,
      area_label: row.area_label,
      cuisine: row.cuisine,
      time_bucket: row.time_bucket,
      budget_band: row.budget_band,
      count_band: row.count_band,
      cohort_size_band: row.cohort_size_band,
      source: row.source,
      source_version: row.source_version,
      is_synthetic: row.is_synthetic,
      freshness: row.freshness,
      computed_at: row.computed_at.toISOString(),
      limitations: row.limitations,
    }));

  const response: CraveGraphInsightsResponse = {
    items,
    pagination: {
      limit: filters.limit,
      offset: filters.offset,
      total: visibleTotal,
      has_more: filters.offset + items.length < visibleTotal,
    },
    sort: 'period_desc_cohort_asc',
    suppression_summary: {
      min_cohort_threshold: threshold,
      suppressed_buckets_count: suppressedTotal,
      note: `Buckets with fewer than ${threshold} distinct actors or ${threshold} events are suppressed to prevent re-identification. Count is reported at period granularity only (invariant to narrow sub-filters to prevent presence differencing).`,
    },
  };

  await cache.setJson('cravegraph_insights', cacheKey, response, 60);
  return response;
}
