import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  createSwiggyFoodProviderClient,
  DemoSwiggyAdapter,
  mapUpstreamError,
} from '../dist/adapter.js';

describe('@bell2bite/swiggy-mcp adapter boundary', () => {
  it('serves honestly labelled demo fixtures when live MCP is not configured', async () => {
    const adapter = new DemoSwiggyAdapter();
    const invalid = await adapter.searchRestaurants({ area: '' });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error?.code, 'invalid_request');

    const normalized = await adapter.searchNormalized({
      area_id: 'south_gate',
      cuisine: 'south_indian',
    });
    assert.equal(normalized.provider_mode, 'demo_adapter');
    assert.equal(normalized.freshness, 'demo_fixture');
    assert.ok(normalized.candidates.length >= 2);
    assert.ok(normalized.candidates.every((c) => c.cuisines.includes('south_indian')));
    assert.ok(normalized.candidates.every((c) => c.provider_url === null));
  });

  it('calls configured HTTP Swiggy MCP bridge and degrades safely on error', async () => {
    let failMode = false;
    const server = http.createServer((req, res) => {
      if (failMode) {
        res.writeHead(429);
        return res.end('rate limited');
      }
      assert.equal(req.headers.authorization, 'Bearer test-token');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          provider_mode: 'live_mcp',
          freshness: 'provider_live',
          items: [
            {
              candidate_id: 'swiggy_live_1',
              name: 'Live Swiggy Kitchen',
              cuisines: ['south_indian'],
              dietary_tags: ['veg'],
              estimated_price_minor: 9500,
              currency: 'INR',
              budget_band: 'under_100',
              estimated_total_minutes: 19,
              area_id: 'south_gate',
              is_available: true,
              freshness: 'provider_live',
              provider_updated_at: new Date().toISOString(),
              provider_url: 'https://www.swiggy.com/restaurants/live-kitchen',
            },
          ],
        })
      );
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const client = createSwiggyFoodProviderClient({
      adapterUrl: `http://127.0.0.1:${addr.port}`,
      authToken: 'test-token',
      timeoutMs: 500,
    });

    try {
      const live = await client.searchNormalized({ area_id: 'south_gate' });
      assert.equal(live.provider_mode, 'live_mcp');
      assert.equal(live.freshness, 'provider_live');
      assert.equal(live.candidates[0].candidate_id, 'swiggy_live_1');

      failMode = true;
      const degraded = await client.searchNormalized({ area_id: 'south_gate' });
      assert.equal(degraded.provider_mode, 'unavailable');
      assert.equal(degraded.freshness, 'provider_unavailable');
      assert.equal(degraded.error_code, 'rate_limited');
      assert.equal(mapUpstreamError(401), 'unauthorised');
    } finally {
      server.close();
    }
  });
});
