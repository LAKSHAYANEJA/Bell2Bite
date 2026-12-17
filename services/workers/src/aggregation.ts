import type { WorkerDbHandle } from './db.js';

const AREA_LABELS: Record<string, string> = {
  north_quad: 'North Quad',
  south_gate: 'South Gate',
  central_canteen: 'Central Canteen',
  engineering_block: 'Engineering Block',
  hostel_zone: 'Hostel Zone',
  library_plaza: 'Library Plaza',
};

function toCountBand(count: number, minThreshold = 10): string {
  if (count < minThreshold) return 'suppressed';
  if (count <= 24) return '10-24';
  if (count <= 49) return '25-49';
  if (count <= 99) return '50-99';
  return '100+';
}

export function resolveIsoWeekPeriod(
  timezone = 'Asia/Kolkata',
  referenceDate: Date = new Date()
): { period: string; periodStart: string; periodEnd: string } {
  const isoDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);

  const utcDate = new Date(`${isoDate}T00:00:00Z`);
  const dayNum = utcDate.getUTCDay() || 7;
  const monday = new Date(utcDate);
  monday.setUTCDate(utcDate.getUTCDate() - (dayNum - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const thursday = new Date(utcDate);
  thursday.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  return {
    period: `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
    periodStart: monday.toISOString().slice(0, 10),
    periodEnd: sunday.toISOString().slice(0, 10),
  };
}

export interface AggregationJobResult {
  period: string;
  min_cohort_threshold: number;
  visible_buckets: number;
  suppressed_buckets: number;
  expired_events_purged: number;
  expired_tables_marked: number;
}

/**
 * Marks expired Open Tables, purges expired raw event telemetry, and recomputes
 * cohort-suppressed CRAVEGRAPH aggregates strictly enforcing >= 10 distinct actors & events.
 */
export async function runCraveGraphAggregationJob(
  db: WorkerDbHandle,
  opts: {
    period?: string;
    periodStart?: string;
    periodEnd?: string;
    minCohortThreshold?: number;
    timezone?: string;
  } = {}
): Promise<AggregationJobResult> {
  const threshold = Math.max(10, opts.minCohortThreshold ?? 10);
  const fallbackWeek = resolveIsoWeekPeriod(opts.timezone ?? 'Asia/Kolkata');
  const period = opts.period ?? fallbackWeek.period;
  const periodStart = opts.periodStart ?? fallbackWeek.periodStart;
  const periodEnd = opts.periodEnd ?? fallbackWeek.periodEnd;

  return db.withTransaction(async (client) => {
    const expiredTablesRes = await client.query<{ id: string }>(`
      UPDATE open_tables
      SET status = 'expired', updated_at = now()
      WHERE status IN ('open', 'full')
        AND expires_at < now()
      RETURNING id
    `);

    if ((expiredTablesRes.rowCount ?? 0) > 0) {
      const expiredIds = expiredTablesRes.rows.map((r) => r.id);
      await client.query(
        `
        UPDATE join_requests
        SET status = 'expired', decided_at = COALESCE(decided_at, now())
        WHERE open_table_id = ANY($1::uuid[])
          AND status = 'pending'
      `,
        [expiredIds]
      );
    }

    const purgedEventsRes = await client.query(`
      DELETE FROM food_interaction_events
      WHERE expires_at < now()
    `);

    const groupedRes = await client.query<{
      coarse_area: string;
      cuisine: string;
      time_bucket: string;
      budget_band: string;
      source: string;
      is_synthetic: boolean;
      raw_event_count: number;
      distinct_actor_count: number;
    }>(
      `
      SELECT
        coarse_area,
        cuisine,
        time_bucket,
        budget_band,
        source,
        bool_or(is_synthetic) AS is_synthetic,
        COUNT(*)::int AS raw_event_count,
        COUNT(DISTINCT actor_bucket_hash)::int AS distinct_actor_count
      FROM food_interaction_events
      WHERE event_date BETWEEN $1::date AND $2::date
      GROUP BY coarse_area, cuisine, time_bucket, budget_band, source
      ORDER BY coarse_area, cuisine, time_bucket, budget_band
      `,
      [periodStart, periodEnd]
    );

    await client.query('DELETE FROM demand_aggregates WHERE period = $1', [period]);

    let visibleBuckets = 0;
    let suppressedBuckets = 0;

    for (const row of groupedRes.rows) {
      const passesThreshold =
        row.distinct_actor_count >= threshold && row.raw_event_count >= threshold;
      const isSuppressed = !passesThreshold;
      const countBand = isSuppressed
        ? 'suppressed'
        : toCountBand(row.raw_event_count, threshold);
      const cohortSizeBand = isSuppressed
        ? 'suppressed'
        : toCountBand(row.distinct_actor_count, threshold);

      if (isSuppressed) {
        suppressedBuckets += 1;
      } else {
        visibleBuckets += 1;
      }

      const freshness =
        row.source === 'synthetic_demo' ? 'synthetic_fixture' : 'recent_aggregate';
      const limitations =
        row.source === 'synthetic_demo'
          ? `Synthetic demo aggregate seeded for MVP demonstration. Cohorts under ${threshold} distinct actors are suppressed.`
          : `Consented campus telemetry only; excludes non-consented users and suppresses cohorts under ${threshold} distinct actors.`;

      await client.query(
        `
        INSERT INTO demand_aggregates (
          period, period_start, period_end, cohort_key, coarse_area, area_label,
          cuisine, time_bucket, budget_band, raw_event_count, distinct_actor_count,
          count_band, cohort_size_band, is_suppressed, source, source_version,
          is_synthetic, freshness, limitations, computed_at
        ) VALUES (
          $1, $2::date, $3::date, $4, $5, $6,
          $7, $8, $9, $10, $11,
          $12, $13, $14, $15, $16,
          $17, $18, $19, now()
        )
        `,
        [
          period,
          periodStart,
          periodEnd,
          row.coarse_area,
          row.coarse_area,
          AREA_LABELS[row.coarse_area] ?? row.coarse_area,
          row.cuisine,
          row.time_bucket,
          row.budget_band,
          row.raw_event_count,
          row.distinct_actor_count,
          countBand,
          cohortSizeBand,
          isSuppressed,
          row.source,
          'cravegraph-agg-v1',
          row.is_synthetic,
          freshness,
          limitations,
        ]
      );
    }

    await client.query(
      `
      INSERT INTO aggregation_runs (
        period,
        min_cohort_threshold,
        visible_buckets,
        suppressed_buckets,
        expired_events_purged,
        expired_tables_marked
      ) VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [
        period,
        threshold,
        visibleBuckets,
        suppressedBuckets,
        purgedEventsRes.rowCount ?? 0,
        expiredTablesRes.rowCount ?? 0,
      ]
    );

    return {
      period,
      min_cohort_threshold: threshold,
      visible_buckets: visibleBuckets,
      suppressed_buckets: suppressedBuckets,
      expired_events_purged: purgedEventsRes.rowCount ?? 0,
      expired_tables_marked: expiredTablesRes.rowCount ?? 0,
    };
  });
}
