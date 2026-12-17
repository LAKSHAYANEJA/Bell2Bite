#!/usr/bin/env node
import { createPgPool, loadDotEnv } from './db-env.mjs';
import { runMigrations } from './migrate.mjs';
import { runSeeds } from './seed.mjs';

export async function resetDemoDatabase(externalPool) {
  loadDotEnv();
  const pool = externalPool ?? (await createPgPool());
  const ownsPool = !externalPool;

  try {
    await runMigrations(pool);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        TRUNCATE TABLE
          processed_pubsub_events,
          domain_outbox_events,
          aggregation_runs,
          demand_aggregates,
          food_interaction_events,
          abuse_reports,
          user_blocks,
          join_requests,
          open_tables,
          timetable_slots,
          user_timetables,
          consent_audit_log,
          user_preferences,
          users
        RESTART IDENTITY CASCADE
      `);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const seedRes = await runSeeds(pool);

    // Best-effort clear Redis cache prefix if REDIS_URL is configured
    if (process.env.REDIS_URL) {
      try {
        const { Redis } = await import('ioredis');
        const redis = new Redis(process.env.REDIS_URL, {
          lazyConnect: true,
          connectTimeout: 1500,
          maxRetriesPerRequest: 1,
        });
        await redis.connect();
        const prefix = process.env.REDIS_KEY_PREFIX || 'b2b:dev:';
        const keys = await redis.keys(`${prefix}*`);
        if (keys.length > 0) {
          await redis.del(keys);
        }
        await redis.quit();
      } catch {
        // Redis flush is non-fatal during offline DB reset
      }
    }

    return seedRes;
  } finally {
    if (ownsPool) {
      await pool.end();
    }
  }
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('reset-demo.mjs')
) {
  resetDemoDatabase()
    .then((res) => {
      console.log('[db:reset] Demo database reset complete:', JSON.stringify(res));
    })
    .catch((err) => {
      console.error('[db:reset] Failed:', err);
      process.exit(1);
    });
}
