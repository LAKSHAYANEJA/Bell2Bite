import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../../dist/app.js';
import { loadConfig } from '../../dist/config.js';
import { resetDemoDatabase } from '../../../../database/scripts/reset-demo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
void __dirname;

describe('Core API PostgreSQL + Redis Integration Tests', () => {
  let ctx;
  let mayaToken;
  let arjunToken;
  let rohanToken;

  before(async () => {
    await resetDemoDatabase();
    const config = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_MAX: '5000',
    });
    ctx = await buildApp({ config });
    await ctx.app.ready();

    const issue = async (account) => {
      const res = await ctx.app.inject({
        method: 'POST',
        url: '/v1/auth/demo-session',
        payload: { account },
      });
      assert.equal(res.statusCode, 200);
      return res.json().access_token;
    };

    mayaToken = await issue('maya');
    arjunToken = await issue('arjun');
    rohanToken = await issue('rohan');
  });

  after(async () => {
    if (ctx) {
      await ctx.app.close();
    }
  });

  it('serves /health, /ready, /openapi.json, and /metrics', async () => {
    const h = await ctx.app.inject({ method: 'GET', url: '/health' });
    assert.equal(h.statusCode, 200);
    assert.equal(h.json().status, 'ok');
    assert.ok(h.headers['x-request-id']);

    const r = await ctx.app.inject({ method: 'GET', url: '/ready' });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().checks.postgres, 'ok');

    const oas = await ctx.app.inject({ method: 'GET', url: '/openapi.json' });
    assert.equal(oas.statusCode, 200);
    assert.equal(oas.json().openapi, '3.1.0');

    const metrics = await ctx.app.inject({ method: 'GET', url: '/metrics' });
    assert.equal(metrics.statusCode, 200);
    assert.ok(metrics.body.includes('bell2bite_http_request_duration_ms'));
  });

  it('rejects unauthenticated requests to /v1/me and supports timetable cache-aside + optimistic versioning', async () => {
    const unauth = await ctx.app.inject({ method: 'GET', url: '/v1/me' });
    assert.equal(unauth.statusCode, 401);
    assert.equal(unauth.json().error.code, 'UNAUTHENTICATED');

    // First meal-window calculation populates cache
    const mw1 = await ctx.app.inject({
      method: 'GET',
      url: '/v1/meal-windows?date=2026-12-15',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(mw1.statusCode, 200);
    assert.equal(mw1.json().windows[1].available_minutes, 35);

    // Second request hits Redis cache if Redis is connected
    const mw2 = await ctx.app.inject({
      method: 'GET',
      url: '/v1/meal-windows?date=2026-12-15',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(mw2.statusCode, 200);

    // Stale expected_version fails with 409 CONFLICT
    const stale = await ctx.app.inject({
      method: 'PUT',
      url: '/v1/timetable',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        timezone: 'Asia/Kolkata',
        expected_version: 999,
        slots: [],
      },
    });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().error.code, 'CONFLICT');

    // Valid PUT increments version and invalidates meal-window cache
    const ttRes = await ctx.app.inject({
      method: 'GET',
      url: '/v1/timetable',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    const currentVersion = ttRes.json().timetable_version;

    const updated = await ctx.app.inject({
      method: 'PUT',
      url: '/v1/timetable',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        timezone: 'Asia/Kolkata',
        expected_version: currentVersion,
        slots: [
          {
            weekday: 'tue',
            start_time: '09:00',
            end_time: '12:00',
            label: 'Morning Studio',
          },
          {
            weekday: 'tue',
            start_time: '13:30',
            end_time: '15:00',
            label: 'Afternoon Lecture',
          },
        ],
      },
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.json().timetable_version, currentVersion + 1);

    const mw3 = await ctx.app.inject({
      method: 'GET',
      url: '/v1/meal-windows?date=2026-12-15',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(mw3.statusCode, 200);
    assert.equal(mw3.json().cache_hit, false);
    assert.equal(mw3.json().windows[1].start, '12:00');
    assert.equal(mw3.json().windows[1].end, '13:15');
    assert.equal(mw3.json().windows[1].available_minutes, 75);
  });

  it('enforces atomic Open Table capacity under concurrent host acceptances', async () => {
    const startAt = new Date(Date.now() + 3600 * 1000).toISOString();
    const createRes = await ctx.app.inject({
      method: 'POST',
      url: '/v1/open-tables',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        title: 'Concurrency Test Table (2 seats total)',
        start_at: startAt,
        area_id: 'south_gate',
        cuisine: 'south_indian',
        budget_band: 'under_100',
        capacity: 2,
        venue_note: 'Hidden Counter #7',
      },
    });
    assert.equal(createRes.statusCode, 201);
    const tableId = createRes.json().id;

    // Two students submit pending join requests
    const reqArjun = await ctx.app.inject({
      method: 'POST',
      url: `/v1/open-tables/${tableId}/requests`,
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: { note: 'Arjun joining' },
    });
    assert.equal(reqArjun.statusCode, 201);

    const reqRohan = await ctx.app.inject({
      method: 'POST',
      url: `/v1/open-tables/${tableId}/requests`,
      headers: { authorization: `Bearer ${rohanToken}` },
      payload: { note: 'Rohan joining' },
    });
    assert.equal(reqRohan.statusCode, 201);

    // Host concurrently attempts to accept BOTH requests for 1 remaining seat!
    const [acc1, acc2] = await Promise.all([
      ctx.app.inject({
        method: 'PATCH',
        url: `/v1/open-tables/${tableId}/requests/${reqArjun.json().id}`,
        headers: { authorization: `Bearer ${mayaToken}` },
        payload: { decision: 'accept' },
      }),
      ctx.app.inject({
        method: 'PATCH',
        url: `/v1/open-tables/${tableId}/requests/${reqRohan.json().id}`,
        headers: { authorization: `Bearer ${mayaToken}` },
        payload: { decision: 'accept' },
      }),
    ]);

    const statuses = [acc1.statusCode, acc2.statusCode].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const detail = await ctx.app.inject({
      method: 'GET',
      url: `/v1/open-tables/${tableId}`,
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(detail.json().status, 'full');
    assert.equal(detail.json().remaining_seats, 0);
    assert.equal(detail.json().seats_taken, 2);

    // Winner cancels -> seat reopens to 'open'
    const winnerReqId = acc1.statusCode === 200 ? reqArjun.json().id : reqRohan.json().id;
    const winnerToken = acc1.statusCode === 200 ? arjunToken : rohanToken;

    const cancelReq = await ctx.app.inject({
      method: 'PATCH',
      url: `/v1/open-tables/${tableId}/requests/${winnerReqId}`,
      headers: { authorization: `Bearer ${winnerToken}` },
      payload: { decision: 'cancel' },
    });
    assert.equal(cancelReq.statusCode, 200);
    assert.equal(cancelReq.json().status, 'cancelled');

    const reopened = await ctx.app.inject({
      method: 'GET',
      url: `/v1/open-tables/${tableId}`,
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(reopened.json().status, 'open');
    assert.equal(reopened.json().remaining_seats, 1);

    // Host cancels entire table
    const hostCancel = await ctx.app.inject({
      method: 'POST',
      url: `/v1/open-tables/${tableId}/cancel`,
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(hostCancel.statusCode, 200);
    assert.equal(hostCancel.json().status, 'cancelled');
  });

  it('enforces moderation blocklist and abuse reporting', async () => {
    const startAt = new Date(Date.now() + 5400 * 1000).toISOString();
    const tbl = await ctx.app.inject({
      method: 'POST',
      url: '/v1/open-tables',
      headers: { authorization: `Bearer ${rohanToken}` },
      payload: {
        title: 'Blocklist Isolation Test Table',
        start_at: startAt,
        area_id: 'north_quad',
        cuisine: 'bowls',
        budget_band: '100_200',
        capacity: 3,
      },
    });
    const tblId = tbl.json().id;
    const rohanUserId = tbl.json().host_user_id;

    // Arjun blocks Rohan
    const blk = await ctx.app.inject({
      method: 'POST',
      url: '/v1/moderation/blocks',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: { blocked_user_id: rohanUserId },
    });
    assert.equal(blk.statusCode, 201);

    // Rohan's table disappears from Arjun's feed and detail/join return 403
    const listRes = await ctx.app.inject({
      method: 'GET',
      url: '/v1/open-tables',
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(
      listRes.json().items.some((i) => i.id === tblId),
      false
    );

    const detailBlocked = await ctx.app.inject({
      method: 'GET',
      url: `/v1/open-tables/${tblId}`,
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(detailBlocked.statusCode, 403);

    // Arjun files an abuse report
    const rep = await ctx.app.inject({
      method: 'POST',
      url: '/v1/moderation/reports',
      headers: { authorization: `Bearer ${arjunToken}` },
      payload: {
        target_type: 'open_table',
        target_id: tblId,
        reason_code: 'spam',
        details: 'Test moderation report',
      },
    });
    assert.equal(rep.statusCode, 201);

    // Clean up block
    const unblk = await ctx.app.inject({
      method: 'DELETE',
      url: `/v1/moderation/blocks/${rohanUserId}`,
      headers: { authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(unblk.statusCode, 204);
  });

  it('enforces revocable analytics consent and suppresses small CRAVEGRAPH cohorts', async () => {
    // Rohan has analytics_consent = false by default -> event is NOT persisted
    const deniedEvt = await ctx.app.inject({
      method: 'POST',
      url: '/v1/events',
      headers: { authorization: `Bearer ${rohanToken}` },
      payload: {
        event_type: 'restaurant_clicked',
        coarse_area: 'engineering_block',
        cuisine: 'south_indian',
        budget_band: 'under_100',
      },
    });
    assert.equal(deniedEvt.statusCode, 202);
    assert.equal(deniedEvt.json().recorded, false);
    assert.equal(deniedEvt.json().reason, 'analytics_consent_not_granted');

    // Maya has analytics_consent = true -> event IS recorded
    const allowedEvt = await ctx.app.inject({
      method: 'POST',
      url: '/v1/events',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        event_type: 'recommendation_viewed',
        coarse_area: 'north_quad',
        cuisine: 'south_indian',
        budget_band: '100_200',
      },
    });
    assert.equal(allowedEvt.statusCode, 202);
    assert.equal(allowedEvt.json().recorded, true);

    // Maya revokes consent -> subsequent event is NOT recorded
    const revoke = await ctx.app.inject({
      method: 'PATCH',
      url: '/v1/me/consent',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: { analytics_consent: false },
    });
    assert.equal(revoke.statusCode, 200);
    assert.equal(revoke.json().consent.analytics_consent, false);

    const postRevokeEvt = await ctx.app.inject({
      method: 'POST',
      url: '/v1/events',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        event_type: 'restaurant_clicked',
        coarse_area: 'north_quad',
      },
    });
    assert.equal(postRevokeEvt.statusCode, 202);
    assert.equal(postRevokeEvt.json().recorded, false);

    // Insights suppress the 4-actor hostel_zone/pizza and 6-actor library_plaza cohorts
    const insights = await ctx.app.inject({
      method: 'GET',
      url: '/v1/cravegraph/insights?period=2026-W51',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(insights.statusCode, 200);
    const body = insights.json();
    assert.equal(body.items.length, 2);
    assert.equal(body.suppression_summary.min_cohort_threshold, 10);
    assert.equal(body.suppression_summary.suppressed_buckets_count, 2);
    assert.equal(body.items.some((i) => i.cuisine === 'pizza'), false);
  });

  it('degrades gracefully on /v1/discovery/restaurants when Intelligence service is offline', async () => {
    const disc = await ctx.app.inject({
      method: 'GET',
      url: '/v1/discovery/restaurants?date=2026-12-15',
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(disc.statusCode, 200);
    const body = disc.json();
    assert.equal(body.fallback_used, true);
    assert.equal(body.freshness, 'demo_fixture');
    assert.ok(body.items.length >= 1);
    assert.ok(Array.isArray(body.items[0].reason_codes));
  });
});
