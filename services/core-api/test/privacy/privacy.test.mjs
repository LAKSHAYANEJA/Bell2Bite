import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../../dist/app.js';
import { loadConfig } from '../../dist/config.js';
import { resetDemoDatabase } from '../../../../database/scripts/reset-demo.mjs';

describe('Privacy, PII Minimisation & Security Boundary Audit', () => {
  let ctx;
  let mayaToken;
  let arjunToken;

  before(async () => {
    await resetDemoDatabase();
    const config = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
    });
    ctx = await buildApp({ config });
    await ctx.app.ready();

    const m = await ctx.app.inject({
      method: 'POST',
      url: '/v1/auth/demo-session',
      payload: { account: 'maya' },
    });
    mayaToken = m.json().access_token;

    const a = await ctx.app.inject({
      method: 'POST',
      url: '/v1/auth/demo-session',
      payload: { account: 'arjun' },
    });
    arjunToken = a.json().access_token;
  });

  after(async () => {
    if (ctx) await ctx.app.close();
  });

  it('guarantees food_interaction_events table schema contains zero direct PII or GPS columns', async () => {
    const colRes = await ctx.db.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'food_interaction_events'
    `);
    const cols = colRes.rows.map((r) => r.column_name);
    const forbidden = [
      'user_id',
      'auth_subject',
      'display_name',
      'email',
      'phone',
      'gps_lat',
      'gps_lng',
      'latitude',
      'longitude',
      'timetable_slot_id',
      'raw_text',
    ];
    for (const f of forbidden) {
      assert.equal(cols.includes(f), false, `Forbidden column ${f} found in analytics table`);
    }
  });

  it('never leaks auth_subject, raw event counts, or gated venue_note to unauthorized callers', async () => {
    const me = await ctx.app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.body.includes('auth_subject'), false);
    assert.equal(me.body.includes('demo:maya'), false);

    // Arjun views Maya's Open Table BEFORE requesting/getting accepted -> venue_note MUST be null
    const detail = await ctx.app.inject({
      method: 'GET',
      url: '/v1/open-tables/33333333-3333-4333-8333-333333333301',
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().venue_note, null);
    assert.deepEqual(detail.json().accepted_participants, []);
    assert.equal(detail.body.includes('green awning'), false);

    // CRAVEGRAPH insights never leak raw_event_count or distinct_actor_count
    const cg = await ctx.app.inject({
      method: 'GET',
      url: '/v1/cravegraph/insights?period=2026-W51',
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(cg.statusCode, 200);
    assert.equal(cg.body.includes('raw_event_count'), false);
    assert.equal(cg.body.includes('distinct_actor_count'), false);
  });

  it('blocks /v1/auth/demo-session when ALLOW_DEMO_AUTH=false', async () => {
    const prodConfig = loadConfig({
      ...process.env,
      NODE_ENV: 'production',
      JWT_SECRET: 'production-test-secret-key-over-32-chars',
      ALLOW_DEMO_AUTH: 'false',
      AUTH_MODE: 'jwt',
      LOG_LEVEL: 'silent',
    });
    const prodCtx = await buildApp({ config: prodConfig, db: ctx.db, cache: ctx.cache });
    await prodCtx.app.ready();
    try {
      const res = await prodCtx.app.inject({
        method: 'POST',
        url: '/v1/auth/demo-session',
        payload: { account: 'maya' },
      });
      assert.equal(res.statusCode, 403);
      assert.equal(res.json().error.code, 'FORBIDDEN');
    } finally {
      await prodCtx.app.close();
    }
  });

  it('prevents CRAVEGRAPH query differencing on narrow sub-filters and enforces DB-level consent revocation', async () => {
    // 1. Probing a known suppressed cell vs a nonexistent cell must yield identical
    //    items ([]), total (0), and period-level suppressed_buckets_count (zero oracle leakage).
    const probeSuppressed = await ctx.app.inject({
      method: 'GET',
      url: '/v1/cravegraph/insights?period=2026-W51&area_id=hostel_zone&cuisine=pizza&budget_band=350_plus&time_bucket=dinner_19_22',
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    const probeNonexistent = await ctx.app.inject({
      method: 'GET',
      url: '/v1/cravegraph/insights?period=2026-W51&area_id=north_quad&cuisine=nonexistent_cuisine&budget_band=350_plus&time_bucket=dinner_19_22',
      headers: { authorization: `Bearer ${arjunToken}` },
    });

    assert.equal(probeSuppressed.statusCode, 200);
    assert.equal(probeNonexistent.statusCode, 200);
    assert.deepEqual(probeSuppressed.json().items, []);
    assert.deepEqual(probeNonexistent.json().items, []);
    assert.equal(probeSuppressed.json().pagination.total, 0);
    assert.equal(probeNonexistent.json().pagination.total, 0);
    assert.equal(
      probeSuppressed.json().suppression_summary.suppressed_buckets_count,
      probeNonexistent.json().suppression_summary.suppressed_buckets_count
    );

    // 2. Verify consent revocation immediately prevents DB writes to food_interaction_events
    const beforeCountRes = await ctx.db.query(
      'SELECT COUNT(*)::int AS c FROM food_interaction_events'
    );
    const beforeCount = beforeCountRes.rows[0].c;

    const revokeRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/v1/me/consent',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: { analytics_consent: false },
    });
    assert.equal(revokeRes.statusCode, 200);

    const postRevoke = await ctx.app.inject({
      method: 'POST',
      url: '/v1/events',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: {
        event_type: 'restaurant_clicked',
        coarse_area: 'hostel_zone',
        cuisine: 'north_indian',
      },
    });
    assert.equal(postRevoke.statusCode, 202);
    assert.equal(postRevoke.json().recorded, false);

    const afterRevokeCountRes = await ctx.db.query(
      'SELECT COUNT(*)::int AS c FROM food_interaction_events'
    );
    assert.equal(afterRevokeCountRes.rows[0].c, beforeCount);

    // Re-granting consent resumes capture and writes an audit row
    const grantRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/v1/me/consent',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: { analytics_consent: true },
    });
    assert.equal(grantRes.statusCode, 200);

    const postGrant = await ctx.app.inject({
      method: 'POST',
      url: '/v1/events',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: {
        event_type: 'restaurant_clicked',
        coarse_area: 'hostel_zone',
        cuisine: 'north_indian',
      },
    });
    assert.equal(postGrant.statusCode, 202);
    assert.equal(postGrant.json().recorded, true);

    const afterGrantCountRes = await ctx.db.query(
      'SELECT COUNT(*)::int AS c FROM food_interaction_events'
    );
    assert.equal(afterGrantCountRes.rows[0].c, beforeCount + 1);
  });
});
