import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { buildApp } from '../../dist/app.js';
import { loadConfig } from '../../dist/config.js';
import { signJwt } from '../../dist/auth.js';
import { resetDemoDatabase } from '../../../../database/scripts/reset-demo.mjs';

describe('Concurrency, Infrastructure Outage, Rate-Limit & Circuit-Breaker Resilience', () => {
  let ctx;
  let mayaToken;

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

    const m = await ctx.app.inject({
      method: 'POST',
      url: '/v1/auth/demo-session',
      payload: { account: 'maya' },
    });
    mayaToken = m.json().access_token;
  });

  after(async () => {
    if (ctx) await ctx.app.close();
  });

  it('prevents overbooking under 10-way concurrent host acceptances on capacity=3', async () => {
    // Seed 10 synthetic requester users directly in DB for a 10-way concurrency race
    const requesterTokens = [];
    for (let i = 0; i < 10; i += 1) {
      const uid = crypto.randomUUID();
      await ctx.db.query(
        `INSERT INTO users (id, auth_subject, display_name, role, status)
         VALUES ($1, $2, $3, 'student', 'active')`,
        [uid, `race:user:${uid}`, `Race Student ${i}`]
      );
      await ctx.db.query(
        `INSERT INTO user_preferences (user_id) VALUES ($1)`,
        [uid]
      );
      requesterTokens.push(signJwt({ sub: uid, role: 'student' }, ctx.config, 3600));
    }

    const createRes = await ctx.app.inject({
      method: 'POST',
      url: '/v1/open-tables',
      headers: { authorization: `Bearer ${mayaToken}` },
      payload: {
        title: '10-Way Concurrency Capacity=3 Table',
        start_at: new Date(Date.now() + 7200 * 1000).toISOString(),
        area_id: 'central_canteen',
        cuisine: 'bowls',
        budget_band: '100_200',
        capacity: 3, // Host + 2 guests max
      },
    });
    assert.equal(createRes.statusCode, 201);
    const tableId = createRes.json().id;

    // Submit 10 pending requests sequentially
    const requestIds = [];
    for (const tok of requesterTokens) {
      const jr = await ctx.app.inject({
        method: 'POST',
        url: `/v1/open-tables/${tableId}/requests`,
        headers: { authorization: `Bearer ${tok}` },
        payload: { note: 'Race join' },
      });
      assert.equal(jr.statusCode, 201);
      requestIds.push(jr.json().id);
    }

    // Fire 10 simultaneous acceptances for only 2 guest seats
    const responses = await Promise.all(
      requestIds.map((rid) =>
        ctx.app.inject({
          method: 'PATCH',
          url: `/v1/open-tables/${tableId}/requests/${rid}`,
          headers: { authorization: `Bearer ${mayaToken}` },
          payload: { decision: 'accept' },
        })
      )
    );

    const statusCodes = responses.map((r) => r.statusCode);
    const okCount = statusCodes.filter((s) => s === 200).length;
    const conflictCount = statusCodes.filter((s) => s === 409).length;
    assert.equal(okCount, 2, `Expected exactly 2 accepted, got ${okCount}`);
    assert.equal(conflictCount, 8, `Expected exactly 8 rejected with 409, got ${conflictCount}`);

    const detail = await ctx.app.inject({
      method: 'GET',
      url: `/v1/open-tables/${tableId}`,
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    assert.equal(detail.json().status, 'full');
    assert.equal(detail.json().seats_taken, 3);
    assert.equal(detail.json().remaining_seats, 0);
  });

  it('survives Redis outage gracefully while reporting 503 on /ready', async () => {
    const failingRedisCache = {
      rawClient: null,
      async getJson() {
        return null;
      },
      async setJson() {},
      async del() {},
      async delPrefix() {},
      async ping() {
        throw new Error('ECONNREFUSED redis');
      },
      async close() {},
    };

    const outageCtx = await buildApp({
      config: ctx.config,
      db: ctx.db,
      cache: failingRedisCache,
    });
    await outageCtx.app.ready();

    try {
      const health = await outageCtx.app.inject({ method: 'GET', url: '/health' });
      assert.equal(health.statusCode, 200);

      const ready = await outageCtx.app.inject({ method: 'GET', url: '/ready' });
      assert.equal(ready.statusCode, 503);
      assert.equal(ready.json().checks.postgres, 'ok');
      assert.equal(ready.json().checks.redis, 'unavailable');

      // Core DB-backed endpoints remain operational even when Redis is down
      const mw = await outageCtx.app.inject({
        method: 'GET',
        url: '/v1/meal-windows?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(mw.statusCode, 200);
      assert.equal(mw.json().cache_hit, false);

      const ot = await outageCtx.app.inject({
        method: 'GET',
        url: '/v1/open-tables',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(ot.statusCode, 200);
    } finally {
      await outageCtx.app.close();
    }
  });

  it('reports 503 on PostgreSQL outage and hides DB credentials on 500 errors', async () => {
    const failingDb = {
      pool: { totalCount: 0, idleCount: 0, waitingCount: 0 },
      async query() {
        throw new Error('FATAL: connection refused postgresql://secret_user:secret_pass@db:5432');
      },
      async withTransaction() {
        throw new Error('DB down');
      },
      async ping() {
        throw new Error('DB down');
      },
      async close() {},
    };

    const dbOutageCtx = await buildApp({
      config: ctx.config,
      db: failingDb,
      cache: ctx.cache,
    });
    await dbOutageCtx.app.ready();

    try {
      const health = await dbOutageCtx.app.inject({ method: 'GET', url: '/health' });
      assert.equal(health.statusCode, 200);

      const ready = await dbOutageCtx.app.inject({ method: 'GET', url: '/ready' });
      assert.equal(ready.statusCode, 503);
      assert.equal(ready.json().checks.postgres, 'unavailable');

      const meErr = await dbOutageCtx.app.inject({
        method: 'GET',
        url: '/v1/me',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(meErr.statusCode, 500);
      assert.equal(meErr.json().error.code, 'INTERNAL_ERROR');
      assert.ok(meErr.json().error.request_id);
      assert.equal(meErr.body.includes('secret_pass'), false);
    } finally {
      await dbOutageCtx.app.close();
    }
  });

  it('exercises live downstream Intelligence/Provider HTTP, timeout fallback, circuit breaker, and separate metrics', async () => {
    let mode = 'healthy';
    let intelligenceHitCount = 0;

    const stubServer = http.createServer(async (req, res) => {
      if (req.url?.startsWith('/v1/provider/restaurants')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            provider_mode: 'live_mcp',
            freshness: 'provider_live',
            items: [
              {
                candidate_id: 'rest_live_1',
                name: 'Live MCP Dosa Counter',
                cuisines: ['south_indian'],
                dietary_tags: ['veg'],
                estimated_price_minor: 8500,
                currency: 'INR',
                budget_band: 'under_100',
                estimated_total_minutes: 18,
                area_id: 'south_gate',
                is_available: true,
                freshness: 'provider_live',
                provider_updated_at: new Date().toISOString(),
                provider_url: null,
              },
            ],
          })
        );
      }

      if (req.url === '/v1/recommendations/rank') {
        intelligenceHitCount += 1;
        if (mode === 'slow') {
          await new Promise((r) => setTimeout(r, 450));
        }
        if (mode === 'error') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'simulated intelligence 500' }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            ranked_candidates: [
              {
                candidate_id: 'rest_live_1',
                score_band: 'high',
                reason_codes: ['fits_time_window', 'within_budget', 'fresh_provider_data'],
                estimated_total_minutes: 18,
                freshness: 'provider_live',
              },
            ],
            model_version: 'baseline-rules-v1',
            fallback_used: false,
            generated_at: new Date().toISOString(),
          })
        );
      }

      res.writeHead(404);
      return res.end();
    });

    await new Promise((resolve) => stubServer.listen(0, '127.0.0.1', resolve));
    const addr = stubServer.address();
    const stubBase = `http://127.0.0.1:${addr.port}`;

    const discConfig = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_MAX: '5000',
      INTELLIGENCE_BASE_URL: stubBase,
      FOOD_PROVIDER_ADAPTER_URL: stubBase,
      INTELLIGENCE_TIMEOUT_MS: '200',
      FOOD_PROVIDER_TIMEOUT_MS: '500',
      INTELLIGENCE_CIRCUIT_BREAKER_THRESHOLD: '3',
      INTELLIGENCE_CIRCUIT_BREAKER_RESET_MS: '30000',
    });

    const discCtx = await buildApp({
      config: discConfig,
      db: ctx.db,
      cache: ctx.cache,
    });
    await discCtx.app.ready();

    try {
      // 1. Healthy live downstream call
      const okRes = await discCtx.app.inject({
        method: 'GET',
        url: '/v1/discovery/restaurants?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(okRes.statusCode, 200);
      assert.equal(okRes.json().fallback_used, false);
      assert.equal(okRes.json().provider_mode, 'live_mcp');
      assert.equal(okRes.json().freshness, 'provider_live');
      assert.equal(okRes.json().model_version, 'baseline-rules-v1');

      // 2. Timeout (450ms > 200ms deadline) triggers deterministic fallback
      mode = 'slow';
      const timeoutRes = await discCtx.app.inject({
        method: 'GET',
        url: '/v1/discovery/restaurants?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(timeoutRes.statusCode, 200);
      assert.equal(timeoutRes.json().fallback_used, true);

      // 3. Two more consecutive failures hit threshold=3 and OPEN the circuit breaker
      mode = 'error';
      await discCtx.app.inject({
        method: 'GET',
        url: '/v1/discovery/restaurants?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      await discCtx.app.inject({
        method: 'GET',
        url: '/v1/discovery/restaurants?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });

      const hitsBeforeOpenCall = intelligenceHitCount;
      const openBreakerRes = await discCtx.app.inject({
        method: 'GET',
        url: '/v1/discovery/restaurants?date=2026-12-15',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(openBreakerRes.statusCode, 200);
      assert.equal(openBreakerRes.json().fallback_used, true);
      // Circuit open must NOT send an HTTP request to downstream Intelligence!
      assert.equal(intelligenceHitCount, hitsBeforeOpenCall);

      // 4. Separate Prometheus metrics recorded
      const metricsRes = await discCtx.app.inject({ method: 'GET', url: '/metrics' });
      assert.ok(
        metricsRes.body.includes('bell2bite_intelligence_call_duration_ms_count{outcome="success"}')
      );
      assert.ok(
        metricsRes.body.includes('bell2bite_intelligence_call_duration_ms_count{outcome="circuit_open"}')
      );
      assert.ok(
        metricsRes.body.includes('bell2bite_provider_call_duration_ms_count{mode="live_mcp",outcome="success"}')
      );
    } finally {
      await discCtx.app.close();
      stubServer.close();
    }
  });

  it('enforces realistic HTTP 429 RATE_LIMITED with canonical error envelope', async () => {
    const rlConfig = loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_MAX: '5',
      RATE_LIMIT_WINDOW_MS: '60000',
      REDIS_KEY_PREFIX: `b2b:rl:${Date.now()}:`,
    });
    const rlCtx = await buildApp({ config: rlConfig, db: ctx.db });
    await rlCtx.app.ready();

    try {
      for (let i = 0; i < 5; i += 1) {
        const ok = await rlCtx.app.inject({
          method: 'GET',
          url: '/v1/me',
          headers: { authorization: `Bearer ${mayaToken}` },
        });
        assert.equal(ok.statusCode, 200);
      }

      const limited = await rlCtx.app.inject({
        method: 'GET',
        url: '/v1/me',
        headers: { authorization: `Bearer ${mayaToken}` },
      });
      assert.equal(limited.statusCode, 429);
      assert.equal(limited.json().error.code, 'RATE_LIMITED');
      assert.ok(limited.json().error.request_id);
    } finally {
      await rlCtx.app.close();
    }
  });
});
