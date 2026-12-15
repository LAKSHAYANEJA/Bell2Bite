import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../../services/core-api/dist/app.js';
import { loadConfig } from '../../services/core-api/dist/config.js';
import { resetDemoDatabase } from '../../database/scripts/reset-demo.mjs';

describe('End-to-End Core Platform Journeys (Real HTTP + PostgreSQL + Redis)', () => {
  let ctx;
  let baseUrl;

  before(async () => {
    await resetDemoDatabase();
    const config = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_MAX: '5000',
    });
    ctx = await buildApp({ config });
    baseUrl = await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  });

  after(async () => {
    if (ctx) await ctx.app.close();
  });

  async function api(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    return { status: res.status, data };
  }

  it('completes full 3-module journey: BELL2BITE -> AFTERCLASS -> CRAVEGRAPH', async () => {
    // Login Maya & Arjun
    const mayaLogin = await api('/v1/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ account: 'maya' }),
    });
    assert.equal(mayaLogin.status, 200);
    const mayaHeaders = { Authorization: `Bearer ${mayaLogin.data.access_token}` };

    const arjunLogin = await api('/v1/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ account: 'arjun' }),
    });
    assert.equal(arjunLogin.status, 200);
    const arjunHeaders = { Authorization: `Bearer ${arjunLogin.data.access_token}` };

    // 1. BELL2BITE: Timetable -> Meal Window -> Discovery
    const windows = await api('/v1/meal-windows?date=2026-12-15', {
      headers: mayaHeaders,
    });
    assert.equal(windows.status, 200);
    assert.equal(windows.data.windows[1].available_minutes, 35);

    const discovery = await api('/v1/discovery/restaurants?date=2026-12-15', {
      headers: mayaHeaders,
    });
    assert.equal(discovery.status, 200);
    assert.ok(discovery.data.items.length >= 1);
    assert.equal(discovery.data.items[0].currency, 'INR');

    // 2. AFTERCLASS: Create -> List -> Request -> Host Accept -> Venue Note Revealed
    const createTable = await api('/v1/open-tables', {
      method: 'POST',
      headers: mayaHeaders,
      body: JSON.stringify({
        title: 'E2E South Gate Lunch',
        start_at: new Date(Date.now() + 7200 * 1000).toISOString(),
        area_id: 'south_gate',
        cuisine: 'south_indian',
        budget_band: 'under_100',
        capacity: 3,
        venue_note: 'Meet near South Gate Filter Coffee kiosk',
      }),
    });
    assert.equal(createTable.status, 201);
    const tableId = createTable.data.id;

    const listRes = await api('/v1/open-tables?area_id=south_gate', {
      headers: arjunHeaders,
    });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.items.some((t) => t.id === tableId));

    const joinReq = await api(`/v1/open-tables/${tableId}/requests`, {
      method: 'POST',
      headers: arjunHeaders,
      body: JSON.stringify({ note: 'Heading there right after ME302!' }),
    });
    assert.equal(joinReq.status, 201);

    const acceptReq = await api(
      `/v1/open-tables/${tableId}/requests/${joinReq.data.id}`,
      {
        method: 'PATCH',
        headers: mayaHeaders,
        body: JSON.stringify({ decision: 'accept' }),
      }
    );
    assert.equal(acceptReq.status, 200);
    assert.equal(acceptReq.data.status, 'accepted');

    const arjunDetail = await api(`/v1/open-tables/${tableId}`, {
      headers: arjunHeaders,
    });
    assert.equal(arjunDetail.status, 200);
    assert.equal(
      arjunDetail.data.venue_note,
      'Meet near South Gate Filter Coffee kiosk'
    );
    assert.equal(arjunDetail.data.accepted_participants.length, 2);

    // 3. CRAVEGRAPH: Insight + Consent
    const insights = await api('/v1/cravegraph/insights?period=2026-W51', {
      headers: mayaHeaders,
    });
    assert.equal(insights.status, 200);
    assert.ok(insights.data.items.length >= 2);
    assert.equal(insights.data.suppression_summary.min_cohort_threshold, 10);
  });
});
