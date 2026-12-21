import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../dist/config.js';
import { signJwt } from '../../dist/auth.js';
import {
  decryptToken,
  encryptToken,
  sanitizeReturnTarget,
} from '../../dist/domains/swiggy-mcp/service.js';
import { buildApp } from '../../dist/app.js';

function createMemoryMockDb() {
  const userId = '11111111-1111-4111-8111-111111111101';
  const queries = [];
  const row = {
    id: userId,
    auth_subject: 'email:test@example.com',
    display_name: 'Riya Sharma',
    campus_zone_id: 'central_canteen',
    role: 'student',
    status: 'active',
    email: 'riya@example.edu',
    email_verified: true,
    onboarding_completed: true,
    campus_name: 'Campus Main',
    campus_persona: 'student',
    primary_college_id: null,
    managed_college_id: null,
    selected_locations: [],
    department_or_batch: null,
    phone: null,
    created_at: new Date(),
  };

  return {
    queries,
    pool: { totalCount: 2, idleCount: 2, waitingCount: 0 },
    async ping() {
      return true;
    },
    async close() {},
    async withTransaction(fn) {
      return fn({
        async query(sql, params) {
          queries.push({ sql, params });
          return { rows: [], rowCount: 1 };
        },
      });
    },
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('FROM swiggy_mcp_connections')) {
        return {
          rows: [
            {
              user_id: userId,
              client_id: 'dyn_client',
              access_token_enc: 'SENSITIVE_CIPHERTEXT_SHOULD_NOT_LEAK',
              refresh_token_enc: 'SENSITIVE_REFRESH_CIPHERTEXT',
              scopes: 'mcp:tools',
              mcp_endpoint: 'https://mcp.swiggy.com/food',
              expires_at: new Date(Date.now() + 3600_000),
              status: 'connected',
              last_used_at: null,
            },
          ],
          rowCount: 1,
        };
      }
      if (/\bFROM\s+users\b/i.test(sql)) {
        return { rows: [row], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };
}

describe('Security, Encryption, Redirect Safety & No-Leakage Guarantees', () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    JWT_SECRET: 'security-test-secret-key-min-32-chars!!',
    REDIS_ENABLED: 'false',
    REDIS_URL: 'disabled',
    CORS_ALLOWED_ORIGINS: 'https://bell2bite-web.example.com',
    WEB_PUBLIC_BASE_URL: 'https://bell2bite-web.example.com',
  });

  const noopCache = {
    enabled: false,
    rawClient: null,
    async getJson() { return null; },
    async setJson() {},
    async del() {},
    async delPrefix() {},
    async ping() { return true; },
    async close() {},
  };

  let appInstance;
  let token;

  before(async () => {
    const db = createMemoryMockDb();
    const built = await buildApp({ config, db, cache: noopCache });
    appInstance = built.app;
    token = signJwt(
      { sub: '11111111-1111-4111-8111-111111111101', role: 'student' },
      config,
      3600
    );
  });

  after(async () => {
    if (appInstance) await appInstance.close();
  });

  it('encrypts Swiggy MCP OAuth tokens with AES-256-GCM and rejects tampered ciphertext', () => {
    const secretToken = 'swiggy_live_access_token_xyz_987';
    const enc = encryptToken(secretToken, config.JWT_SECRET);
    assert.ok(!enc.includes(secretToken), 'Ciphertext must never include plaintext token');
    assert.equal(decryptToken(enc, config.JWT_SECRET), secretToken);

    const parts = enc.split('.');
    parts[2] = `${parts[2].slice(0, -2)}AA`;
    assert.throws(() => decryptToken(parts.join('.'), config.JWT_SECRET));
  });

  it('blocks open redirects on Swiggy OAuth return_to while allowing Bell2Bite web & mobile deep links', () => {
    assert.equal(
      sanitizeReturnTarget('https://evil-phish.example.com/steal', 'web', config),
      'https://bell2bite-web.example.com/preferences?swiggy=connected'
    );
    assert.equal(
      sanitizeReturnTarget('//evil.example.com', 'web', config),
      'https://bell2bite-web.example.com/preferences?swiggy=connected'
    );
    assert.equal(
      sanitizeReturnTarget('javascript:alert(1)', 'mobile', config),
      'bell2bite:///profile?swiggy=connected'
    );
    assert.equal(
      sanitizeReturnTarget('https://bell2bite-web.example.com/preferences?swiggy=connected', 'web', config),
      'https://bell2bite-web.example.com/preferences?swiggy=connected'
    );
    assert.equal(
      sanitizeReturnTarget('bell2bite:///profile?swiggy=connected', 'mobile', config),
      'bell2bite:///profile?swiggy=connected'
    );
  });

  it('never leaks encrypted tokens or verifier fields in /v1/swiggy-mcp/status and sets security headers', async () => {
    const res = await appInstance.inject({
      method: 'GET',
      url: '/v1/swiggy-mcp/status',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.ok(res.headers['x-trace-id']);
    assert.ok(res.headers['traceparent']);

    const raw = res.body;
    assert.ok(!raw.includes('SENSITIVE_CIPHERTEXT'), 'Status must not leak encrypted access token');
    assert.ok(!raw.includes('access_token_enc'));
    assert.ok(!raw.includes('refresh_token_enc'));
    assert.ok(!raw.includes('code_verifier'));

    const body = res.json();
    assert.equal(body.connected, true);
    assert.equal(body.mcp_endpoint, 'https://mcp.swiggy.com/food');
  });

  it('ingests sanitized Web Vitals and rejects PII/query-bearing routes', async () => {
    const good = await appInstance.inject({
      method: 'POST',
      url: '/v1/telemetry/web-vitals',
      payload: { surface: 'web', metric: 'LCP', value_ms: 820, route: '/preferences' },
    });
    assert.equal(good.statusCode, 202);

    const badPii = await appInstance.inject({
      method: 'POST',
      url: '/v1/telemetry/web-vitals',
      payload: { surface: 'web', metric: 'LCP', value_ms: 820, route: '/users?email=riya@example.com' },
    });
    assert.equal(badPii.statusCode, 400);

    const metricsRes = await appInstance.inject({ method: 'GET', url: '/metrics' });
    assert.equal(metricsRes.statusCode, 200);
    assert.ok(metricsRes.body.includes('bell2bite_client_web_vitals_ms'));
    assert.ok(metricsRes.body.includes('bell2bite_sse_active_connections'));
    assert.ok(metricsRes.body.includes('bell2bite_orders_placed_total'));
  });

  it('supports /healthz operational endpoint and store-compliant DELETE /v1/me anonymization', async () => {
    const hz = await appInstance.inject({ method: 'GET', url: '/healthz' });
    assert.equal(hz.statusCode, 200);
    assert.equal(hz.json().status, 'ok');
    assert.equal(typeof hz.json().uptime_seconds, 'number');

    const del = await appInstance.inject({
      method: 'DELETE',
      url: '/v1/me',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(del.statusCode, 200);
    assert.equal(del.json().deleted, true);
  });
});
