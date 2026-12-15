#!/usr/bin/env node
/**
 * BELL2BITE Mock Core API Server (Person 1 -> Person 2 Contract Stub)
 * Zero external dependencies. Serves frozen JSON fixtures so Person 2 can build
 * Next.js screens and FastAPI integration without waiting for PostgreSQL/Core API.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.MOCK_API_PORT ?? 4010);

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
}

const state = {
  me: readFixture('me.json'),
  timetable: readFixture('timetable.json'),
  mealWindows: readFixture('meal-windows.json'),
  openTables: readFixture('open-tables-list.json').items,
  openTableDetail: readFixture('open-table-detail.json'),
  cravegraph: readFixture('cravegraph-insights.json'),
  discovery: readFixture('discovery-restaurants.json'),
  errors: readFixture('errors.json'),
};

function sendJson(res, status, body, requestId) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Request-Id',
    'X-Request-Id': requestId,
    'X-Bell2Bite-Mock': 'true',
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const requestId = req.headers['x-request-id']?.toString() || `mock_${crypto.randomUUID()}`;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Request-Id',
      'X-Request-Id': requestId,
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const simError = url.searchParams.get('simulate_error');
  if (simError && state.errors[simError]) {
    const statusMap = {
      validation_error: 400,
      unauthenticated: 401,
      forbidden: 403,
      not_found: 404,
      conflict: 409,
      rate_limited: 429,
      upstream_timeout: 504,
    };
    return sendJson(res, statusMap[simError] ?? 400, state.errors[simError], requestId);
  }

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { status: 'ok', service: 'core-api-mock', version: '1.0.0', timestamp: new Date().toISOString() }, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/ready') {
      return sendJson(res, 200, { status: 'ready', mode: 'mock_fixtures', checks: { fixtures: 'ok' } }, requestId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/demo-session') {
      const body = await readBody(req);
      return sendJson(res, 200, {
        access_token: `mock.demo.jwt.${body.account || 'maya'}`,
        token_type: 'Bearer',
        expires_in_seconds: 86400,
        user: state.me.user,
      }, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/me') {
      return sendJson(res, 200, state.me, requestId);
    }

    if (req.method === 'PUT' && url.pathname === '/v1/me/preferences') {
      const body = await readBody(req);
      state.me = {
        ...state.me,
        preferences: { ...state.me.preferences, ...body },
      };
      return sendJson(res, 200, state.me, requestId);
    }

    if (req.method === 'PATCH' && url.pathname === '/v1/me/consent') {
      const body = await readBody(req);
      state.me = {
        ...state.me,
        consent: {
          ...state.me.consent,
          ...body,
          analytics_consent_updated_at: new Date().toISOString(),
        },
      };
      return sendJson(res, 200, state.me, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/timetable') {
      return sendJson(res, 200, state.timetable, requestId);
    }

    if (req.method === 'PUT' && url.pathname === '/v1/timetable') {
      const body = await readBody(req);
      state.timetable = {
        ...state.timetable,
        timezone: body.timezone || state.timetable.timezone,
        timetable_version: state.timetable.timetable_version + 1,
        updated_at: new Date().toISOString(),
        slots: (body.slots || []).map((slot) => ({
          id: crypto.randomUUID(),
          course_code: null,
          campus_zone: null,
          is_active: true,
          ...slot,
        })),
      };
      return sendJson(res, 200, state.timetable, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/meal-windows') {
      const date = url.searchParams.get('date') || state.mealWindows.date;
      return sendJson(res, 200, { ...state.mealWindows, date, computed_at: new Date().toISOString() }, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/discovery/restaurants') {
      return sendJson(res, 200, state.discovery, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/open-tables') {
      const cuisine = url.searchParams.get('cuisine');
      const areaId = url.searchParams.get('area_id');
      let filtered = state.openTables;
      if (cuisine) filtered = filtered.filter((t) => t.cuisine === cuisine);
      if (areaId) filtered = filtered.filter((t) => t.area_id === areaId);
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const pageItems = filtered.slice(offset, offset + limit);
      return sendJson(res, 200, {
        items: pageItems,
        pagination: {
          limit,
          offset,
          total: filtered.length,
          has_more: offset + pageItems.length < filtered.length,
        },
        sort: 'start_at_asc_id_asc',
      }, requestId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/open-tables') {
      const body = await readBody(req);
      const created = {
        id: crypto.randomUUID(),
        title: body.title || 'New Campus Table',
        host_user_id: state.me.user.id,
        host_display_name: state.me.user.display_name,
        start_at: body.start_at || '2026-12-15T13:00:00+05:30',
        end_at: body.end_at || null,
        expires_at: '2026-12-15T15:00:00+05:30',
        area_id: body.area_id || 'south_gate',
        area_label: body.area_id || 'South Gate',
        cuisine: body.cuisine || 'south_indian',
        budget_band: body.budget_band || '100_200',
        capacity: body.capacity || 4,
        seats_taken: 1,
        remaining_seats: (body.capacity || 4) - 1,
        visibility: body.visibility || 'campus_opt_in',
        house_rules: body.house_rules || null,
        status: 'open',
        viewer_is_host: true,
        viewer_request_status: null,
        created_at: new Date().toISOString(),
        venue_note: body.venue_note || null,
        accepted_participants: [
          { user_id: state.me.user.id, display_name: state.me.user.display_name, role: 'host' },
        ],
        join_requests: [],
      };
      state.openTables.push(created);
      return sendJson(res, 201, created, requestId);
    }

    const detailMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)$/);
    if (req.method === 'GET' && detailMatch) {
      return sendJson(res, 200, { ...state.openTableDetail, id: detailMatch[1] }, requestId);
    }

    const reqMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)\/requests$/);
    if (req.method === 'POST' && reqMatch) {
      const body = await readBody(req);
      return sendJson(res, 201, {
        id: crypto.randomUUID(),
        open_table_id: reqMatch[1],
        requester_id: state.me.user.id,
        requester_display_name: state.me.user.display_name,
        status: 'pending',
        note: body.note || null,
        created_at: new Date().toISOString(),
        decided_at: null,
      }, requestId);
    }

    const decideMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)\/requests\/([^/]+)$/);
    if (req.method === 'PATCH' && decideMatch) {
      const body = await readBody(req);
      const statusMap = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' };
      return sendJson(res, 200, {
        id: decideMatch[2],
        open_table_id: decideMatch[1],
        requester_id: '11111111-1111-4111-8111-111111111102',
        requester_display_name: 'Arjun R.',
        status: statusMap[body.decision] || 'accepted',
        note: null,
        created_at: '2026-12-15T06:00:00Z',
        decided_at: new Date().toISOString(),
      }, requestId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/events') {
      const body = await readBody(req);
      if (!state.me.consent.analytics_consent) {
        return sendJson(res, 202, {
          recorded: false,
          event_id: null,
          reason: 'analytics_consent_not_granted',
          time_bucket: null,
          coarse_area: body.coarse_area || 'north_quad',
        }, requestId);
      }
      return sendJson(res, 202, {
        recorded: true,
        event_id: crypto.randomUUID(),
        reason: 'recorded',
        time_bucket: 'lunch_12_14',
        coarse_area: body.coarse_area || 'north_quad',
      }, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/cravegraph/insights') {
      return sendJson(res, 200, state.cravegraph, requestId);
    }

    return sendJson(res, 404, state.errors.not_found, requestId);
  } catch (err) {
    return sendJson(res, 400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'Invalid JSON payload',
        request_id: requestId,
        details: [],
      },
    }, requestId);
  }
});

server.listen(PORT, () => {
  console.log(`[mock-server] BELL2BITE contract mock API listening on http://localhost:${PORT}`);
});
