#!/usr/bin/env node
import { AREA_LABELS, createPgPool, loadDotEnv, toCountBand } from './db-env.mjs';

export async function runCraveGraphAggregation(
  externalPool,
  {
    period = '2026-W51',
    periodStart = '2026-12-14',
    periodEnd = '2026-12-20',
    minCohortThreshold,
  } = {}
) {
  loadDotEnv();
  const threshold = Number(
    minCohortThreshold ?? process.env.CRAVEGRAPH_MIN_COHORT_THRESHOLD ?? 10
  );
  const pool = externalPool ?? (await createPgPool());
  const ownsPool = !externalPool;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Retention & expiry enforcement: mark expired Open Tables & pending JoinRequests
    const expiredTablesRes = await client.query(`
      UPDATE open_tables
      SET status = 'expired', updated_at = now()
      WHERE status IN ('open', 'full')
        AND expires_at < now()
      RETURNING id
    `);

    if (expiredTablesRes.rowCount > 0) {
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

    // 2. Purge expired event-level rows past retention window
    const purgedEventsRes = await client.query(`
      DELETE FROM food_interaction_events
      WHERE expires_at < now()
    `);

    // 3. Group events into coarse demand buckets and check BOTH distinct actors and event count
    const groupedRes = await client.query(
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

    await client.query('DELETE FROM demand_aggregates WHERE period = $1', [
      period,
    ]);

    let visibleBuckets = 0;
    let suppressedBuckets = 0;

    for (const row of groupedRes.rows) {
      const passesThreshold =
        row.distinct_actor_count >= threshold &&
        row.raw_event_count >= threshold;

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
        row.source === 'synthetic_demo'
          ? 'synthetic_fixture'
          : 'recent_aggregate';

      const limitations =
        row.source === 'synthetic_demo'
          ? `Synthetic demo aggregate seeded for MVP demonstration. Cohorts under ${threshold} distinct actors are suppressed.`
          : `Consented campus telemetry only; excludes non-consented users and suppresses cohorts under ${threshold} distinct actors.`;

      await client.query(
        `
        INSERT INTO demand_aggregates (
          period,
          period_start,
          period_end,
          cohort_key,
          coarse_area,
          area_label,
          cuisine,
          time_bucket,
          budget_band,
          raw_event_count,
          distinct_actor_count,
          count_band,
          cohort_size_band,
          is_suppressed,
          source,
          source_version,
          is_synthetic,
          freshness,
          limitations,
          computed_at
        ) VALUES (
          $1, $2::date, $3::date, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, now()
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

    await client.query('COMMIT');
    return {
      period,
      min_cohort_threshold: threshold,
      visible_buckets: visibleBuckets,
      suppressed_buckets: suppressedBuckets,
      expired_events_purged: purgedEventsRes.rowCount ?? 0,
      expired_tables_marked: expiredTablesRes.rowCount ?? 0,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    if (ownsPool) {
      await pool.end();
    }
  }
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('aggregate-cravegraph.mjs')
) {
  runCraveGraphAggregation()
    .then((res) => {
      console.log('[cravegraph:aggregate] Completed:', JSON.stringify(res));
    })
    .catch((err) => {
      console.error('[cravegraph:aggregate] Failed:', err);
      process.exit(1);
    });
}
