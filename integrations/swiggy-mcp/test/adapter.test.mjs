import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  createSwiggyFoodProviderClient,
  DemoSwiggyAdapter,
  generatePkcePair,
  mapUpstreamError,
  SwiggyMcpJsonRpcClient,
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

  it('speaks Streamable HTTP JSON-RPC 2.0 MCP (SSE & JSON) and generates S256 PKCE pairs cleanly', async () => {
    const pkce = generatePkcePair();
    assert.ok(pkce.codeVerifier.length >= 43);
    assert.ok(pkce.codeChallenge.length >= 43);
    assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);
    assert.ok(pkce.state.length >= 20);

    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const rpc = JSON.parse(body);
        assert.equal(req.headers.authorization, 'Bearer oauth-live-token');
        if (rpc.method === 'initialize') {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Mcp-Session-Id': 'sess_123',
          });
          return res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: rpc.id,
              result: { protocolVersion: '2025-03-26', serverInfo: { name: 'swiggy-food' } },
            })
          );
        }
        if (rpc.method === 'tools/list') {
          assert.equal(req.headers['mcp-session-id'], 'sess_123');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: rpc.id,
              result: {
                tools: [
                  {
                    name: 'search_restaurants',
                    inputSchema: {
                      type: 'object',
                      properties: { query: { type: 'string' }, location: { type: 'string' } },
                    },
                  },
                ],
              },
            })
          );
        }
        if (rpc.method === 'tools/call') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          const payload = {
            jsonrpc: '2.0',
            id: rpc.id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    restaurants: [
                      {
                        id: 'swg_901',
                        name: 'MTR 1924 Express',
                        cuisines: ['South Indian'],
                        costForTwoINR: 240,
                        delivery_time_minutes: 18,
                        pureVeg: true,
                      },
                    ],
                  }),
                },
              ],
            },
          };
          return res.end(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
        }
        res.writeHead(400);
        res.end();
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const mcp = new SwiggyMcpJsonRpcClient({
      endpointUrl: `http://127.0.0.1:${addr.port}/food`,
      accessToken: 'oauth-live-token',
      timeoutMs: 1200,
    });

    try {
      const res = await mcp.searchFoodCandidates({
        query: 'dosa',
        locationLabel: 'Bengaluru',
        areaId: 'south_gate',
      });
      assert.equal(res.provider_mode, 'live_mcp');
      assert.equal(res.freshness, 'provider_live');
      assert.equal(res.tool_used, 'search_restaurants');
      assert.equal(res.candidates.length, 1);
      assert.equal(res.candidates[0].candidate_id, 'swiggy_mcp_swg_901');
      assert.equal(res.candidates[0].estimated_total_minutes, 18);
      assert.ok(res.candidates[0].dietary_tags.includes('veg'));
    } finally {
      server.close();
    }
  });
});
