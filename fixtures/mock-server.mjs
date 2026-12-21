#!/usr/bin/env node
/**
 * BELL2BITE Mock Core API Server (Contract Stub for Web & Mobile Development)
 * Zero external dependencies. Serves frozen JSON fixtures and mirrors Core API
 * authorization, privacy gating, optimistic concurrency, and moderation rules.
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

const AREA_LABELS = {
  north_quad: 'North Quad',
  south_gate: 'South Gate',
  central_canteen: 'Central Canteen',
  engineering_block: 'Engineering Block',
  hostel_zone: 'Hostel Zone',
  library_plaza: 'Library Plaza',
};

const baseMe = readFixture('me.json');
const baseDiscovery = readFixture('discovery-restaurants.json');
const baseOpenTables = readFixture('open-tables-list.json').items;
const baseDetail = readFixture('open-table-detail.json');

const demoAccounts = {
  maya: structuredClone(baseMe),
  arjun: {
    user: {
      id: '11111111-1111-4111-8111-111111111102',
      display_name: 'Arjun R.',
      campus_zone_id: 'hostel_zone',
      role: 'student',
      status: 'active',
      created_at: '2026-12-15T06:00:00Z',
    },
    preferences: {
      cuisine_preferences: ['north_indian', 'rolls'],
      budget_band: '100_200',
      max_budget_minor: 20000,
      currency: 'INR',
      dietary_preferences: ['eggetarian'],
      default_safety_buffer_minutes: 15,
      default_min_window_minutes: 15,
    },
    consent: {
      analytics_consent: true,
      analytics_consent_updated_at: '2026-12-15T06:05:00Z',
      social_visibility_opt_in: true,
      ai_assist_consent: false,
      consent_version: 'v1',
    },
  },
  rohan: {
    user: {
      id: '11111111-1111-4111-8111-111111111103',
      display_name: 'Rohan S.',
      campus_zone_id: 'engineering_block',
      role: 'student',
      status: 'active',
      created_at: '2026-12-15T06:00:00Z',
    },
    preferences: {
      cuisine_preferences: ['bowls', 'south_indian'],
      budget_band: 'under_100',
      max_budget_minor: 10000,
      currency: 'INR',
      dietary_preferences: [],
      default_safety_buffer_minutes: 15,
      default_min_window_minutes: 15,
    },
    consent: {
      analytics_consent: false,
      analytics_consent_updated_at: null,
      social_visibility_opt_in: true,
      ai_assist_consent: false,
      consent_version: 'v1',
    },
  },
  canteen_partner: {
    user: {
      id: '11111111-1111-4111-8111-111111111104',
      display_name: 'Campus Dining Insights',
      campus_zone_id: 'central_canteen',
      role: 'partner_viewer',
      status: 'active',
      created_at: '2026-12-15T06:00:00Z',
    },
    preferences: {
      cuisine_preferences: [],
      budget_band: '100_200',
      max_budget_minor: null,
      currency: 'INR',
      dietary_preferences: [],
      default_safety_buffer_minutes: 15,
      default_min_window_minutes: 15,
    },
    consent: {
      analytics_consent: false,
      analytics_consent_updated_at: null,
      social_visibility_opt_in: false,
      ai_assist_consent: false,
      consent_version: 'v1',
    },
  },
};

const state = {
  accounts: demoAccounts,
  timetable: readFixture('timetable.json'),
  mealWindows: readFixture('meal-windows.json'),
  openTables: baseOpenTables.map((t) => ({
    ...t,
    venue_note:
      t.id === baseDetail.id
        ? baseDetail.venue_note
        : 'Meet near the main counter 5 mins early.',
    accepted_participants:
      t.id === baseDetail.id
        ? structuredClone(baseDetail.accepted_participants)
        : [{ user_id: t.host_user_id, display_name: t.host_display_name, role: 'host' }],
    join_requests:
      t.id === baseDetail.id
        ? structuredClone(baseDetail.join_requests)
        : [],
  })),
  blocks: [],
  reports: [],
  cravegraph: readFixture('cravegraph-insights.json'),
  discovery: baseDiscovery,
  errors: readFixture('errors.json'),
};

function resolveViewerAccount(req) {
  const auth = req.headers.authorization?.toString() ?? '';
  const match = auth.match(/^Bearer\s+mock\.demo\.jwt\.([a-z0-9_]+)$/i);
  const key = match?.[1] && state.accounts[match[1]] ? match[1] : 'maya';
  return { key, account: state.accounts[key] };
}

function isBlockedBetween(userA, userB) {
  return state.blocks.some(
    (b) =>
      (b.blocker_user_id === userA && b.blocked_user_id === userB) ||
      (b.blocker_user_id === userB && b.blocked_user_id === userA)
  );
}

function projectSummary(table, viewerId) {
  const viewerIsHost = table.host_user_id === viewerId;
  const viewerReq = table.join_requests.find((r) => r.requester_id === viewerId) ?? null;
  const { venue_note: _vn, accepted_participants: _ap, join_requests: _jr, ...summary } = table;
  return {
    ...summary,
    viewer_is_host: viewerIsHost,
    viewer_request_status: viewerReq ? viewerReq.status : null,
  };
}

function projectDetail(table, viewerId) {
  const summary = projectSummary(table, viewerId);
  const viewerAccepted = table.accepted_participants.some((p) => p.user_id === viewerId);
  const canSeePrivate = summary.viewer_is_host || viewerAccepted;
  return {
    ...summary,
    venue_note: canSeePrivate ? table.venue_note : null,
    accepted_participants: canSeePrivate ? table.accepted_participants : [],
    join_requests: summary.viewer_is_host
      ? table.join_requests
      : table.join_requests.filter((r) => r.requester_id === viewerId),
  };
}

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

  const { account: viewerAccount } = resolveViewerAccount(req);
  const viewerId = viewerAccount.user.id;

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(
        res,
        200,
        { status: 'ok', service: 'core-api-mock', version: '1.0.0', timestamp: new Date().toISOString() },
        requestId
      );
    }

    if (req.method === 'GET' && url.pathname === '/ready') {
      return sendJson(
        res,
        200,
        { status: 'ready', mode: 'mock_fixtures', checks: { fixtures: 'ok' }, timestamp: new Date().toISOString() },
        requestId
      );
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/demo-session') {
      const body = await readBody(req);
      const accountKey = typeof body.account === 'string' && state.accounts[body.account]
        ? body.account
        : null;
      if (!accountKey) {
        return sendJson(res, 404, state.errors.not_found, requestId);
      }
      return sendJson(
        res,
        200,
        {
          access_token: `mock.demo.jwt.${accountKey}`,
          token_type: 'Bearer',
          expires_in_seconds: 86400,
          user: state.accounts[accountKey].user,
        },
        requestId
      );
    }

    if (req.method === 'GET' && url.pathname === '/v1/me') {
      return sendJson(res, 200, viewerAccount, requestId);
    }

    if (req.method === 'PUT' && url.pathname === '/v1/me/preferences') {
      const body = await readBody(req);
      if (typeof body.display_name === 'string') {
        viewerAccount.user.display_name = body.display_name;
      }
      if ('campus_zone_id' in body) {
        viewerAccount.user.campus_zone_id = body.campus_zone_id ?? null;
      }
      const { display_name: _dn, campus_zone_id: _cz, ...prefUpdates } = body;
      viewerAccount.preferences = { ...viewerAccount.preferences, ...prefUpdates };
      return sendJson(res, 200, viewerAccount, requestId);
    }

    if (req.method === 'PATCH' && url.pathname === '/v1/me/consent') {
      const body = await readBody(req);
      viewerAccount.consent = {
        ...viewerAccount.consent,
        ...body,
        analytics_consent_updated_at:
          body.analytics_consent !== undefined
            ? new Date().toISOString()
            : viewerAccount.consent.analytics_consent_updated_at,
      };
      return sendJson(res, 200, viewerAccount, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/timetable') {
      return sendJson(res, 200, { ...state.timetable, user_id: viewerId }, requestId);
    }

    if (req.method === 'PUT' && url.pathname === '/v1/timetable') {
      const body = await readBody(req);
      if (
        body.expected_version !== undefined &&
        body.expected_version !== state.timetable.timetable_version
      ) {
        return sendJson(
          res,
          409,
          {
            error: {
              code: 'CONFLICT',
              message: `Timetable version mismatch: expected ${body.expected_version}, current ${state.timetable.timetable_version}.`,
              request_id: requestId,
              details: [{ field: 'expected_version', issue: 'stale_timetable_version' }],
            },
          },
          requestId
        );
      }
      state.timetable = {
        ...state.timetable,
        user_id: viewerId,
        timezone: body.timezone || state.timetable.timezone,
        safety_buffer_minutes:
          body.safety_buffer_minutes ?? state.timetable.safety_buffer_minutes,
        min_window_minutes: body.min_window_minutes ?? state.timetable.min_window_minutes,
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
      return sendJson(
        res,
        200,
        {
          ...state.mealWindows,
          date,
          timetable_version: state.timetable.timetable_version,
          computed_at: new Date().toISOString(),
        },
        requestId
      );
    }

    if (req.method === 'GET' && url.pathname === '/v1/discovery/restaurants') {
      const date = url.searchParams.get('date') || state.discovery.date;
      const windowId = url.searchParams.get('window_id');
      const cuisine = url.searchParams.get('cuisine')?.toLowerCase();
      const budgetBand = url.searchParams.get('budget_band');
      const areaId = url.searchParams.get('area_id');

      const selectedWindow = windowId
        ? state.mealWindows.windows.find((w) => w.id === windowId) ?? state.discovery.meal_window
        : state.discovery.meal_window;

      const items = state.discovery.items.filter((item) => {
        if (cuisine && !item.cuisines.includes(cuisine)) return false;
        if (budgetBand && item.budget_band !== budgetBand) return false;
        if (areaId && item.area_id !== areaId) return false;
        return true;
      });

      return sendJson(
        res,
        200,
        {
          ...state.discovery,
          date,
          meal_window: selectedWindow,
          items,
          generated_at: new Date().toISOString(),
        },
        requestId
      );
    }

    if (req.method === 'GET' && url.pathname === '/v1/open-tables') {
      const cuisine = url.searchParams.get('cuisine');
      const areaId = url.searchParams.get('area_id');
      const budgetBand = url.searchParams.get('budget_band');
      const minSeats = url.searchParams.get('min_seats');
      const includeFull = url.searchParams.get('include_full') === 'true';

      let filtered = state.openTables.filter((t) => {
        if (isBlockedBetween(viewerId, t.host_user_id)) return false;
        if (includeFull) {
          if (t.status !== 'open' && t.status !== 'full') return false;
        } else if (t.status !== 'open') {
          return false;
        }
        return true;
      });

      if (cuisine) filtered = filtered.filter((t) => t.cuisine === cuisine);
      if (areaId) filtered = filtered.filter((t) => t.area_id === areaId);
      if (budgetBand) filtered = filtered.filter((t) => t.budget_band === budgetBand);
      if (minSeats) filtered = filtered.filter((t) => t.remaining_seats >= Number(minSeats));

      filtered.sort(
        (a, b) => a.start_at.localeCompare(b.start_at) || a.id.localeCompare(b.id)
      );

      const limit = Number(url.searchParams.get('limit') ?? 20);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const pageItems = filtered.slice(offset, offset + limit).map((t) => projectSummary(t, viewerId));

      return sendJson(
        res,
        200,
        {
          items: pageItems,
          pagination: {
            limit,
            offset,
            total: filtered.length,
            has_more: offset + pageItems.length < filtered.length,
          },
          sort: 'start_at_asc_id_asc',
        },
        requestId
      );
    }

    if (req.method === 'POST' && url.pathname === '/v1/open-tables') {
      if (viewerAccount.user.role === 'partner_viewer') {
        return sendJson(res, 403, state.errors.forbidden, requestId);
      }
      const body = await readBody(req);
      const capacity = Number(body.capacity || 4);
      const areaId = body.area_id || 'south_gate';
      const created = {
        id: crypto.randomUUID(),
        title: body.title || 'New Campus Table',
        host_user_id: viewerId,
        host_display_name: viewerAccount.user.display_name,
        start_at: body.start_at || '2026-12-15T13:00:00+05:30',
        end_at: body.end_at || null,
        expires_at: '2026-12-15T15:00:00+05:30',
        area_id: areaId,
        area_label: AREA_LABELS[areaId] || areaId,
        cuisine: body.cuisine || 'south_indian',
        budget_band: body.budget_band || '100_200',
        capacity,
        seats_taken: 1,
        remaining_seats: capacity - 1,
        visibility: body.visibility || 'campus_opt_in',
        house_rules: body.house_rules || null,
        status: 'open',
        created_at: new Date().toISOString(),
        venue_note: body.venue_note || null,
        accepted_participants: [
          { user_id: viewerId, display_name: viewerAccount.user.display_name, role: 'host' },
        ],
        join_requests: [],
      };
      state.openTables.push(created);
      return sendJson(res, 201, projectDetail(created, viewerId), requestId);
    }

    const cancelMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)\/cancel$/);
    if (req.method === 'POST' && cancelMatch) {
      const table = state.openTables.find((t) => t.id === cancelMatch[1]);
      if (!table) return sendJson(res, 404, state.errors.not_found, requestId);
      if (table.host_user_id !== viewerId) return sendJson(res, 403, state.errors.forbidden, requestId);
      if (['cancelled', 'expired', 'completed'].includes(table.status)) {
        return sendJson(res, 409, state.errors.conflict, requestId);
      }
      table.status = 'cancelled';
      for (const r of table.join_requests) {
        if (r.status === 'pending' || r.status === 'accepted') {
          r.status = 'cancelled';
          r.decided_at = r.decided_at || new Date().toISOString();
        }
      }
      return sendJson(res, 200, projectDetail(table, viewerId), requestId);
    }

    const detailMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)$/);
    if (req.method === 'GET' && detailMatch) {
      const table = state.openTables.find((t) => t.id === detailMatch[1]);
      if (!table) return sendJson(res, 404, state.errors.not_found, requestId);
      if (isBlockedBetween(viewerId, table.host_user_id)) {
        return sendJson(res, 403, state.errors.forbidden, requestId);
      }
      return sendJson(res, 200, projectDetail(table, viewerId), requestId);
    }

    const reqMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)\/requests$/);
    if (req.method === 'POST' && reqMatch) {
      if (viewerAccount.user.role === 'partner_viewer') {
        return sendJson(res, 403, state.errors.forbidden, requestId);
      }
      const table = state.openTables.find((t) => t.id === reqMatch[1]);
      if (!table) return sendJson(res, 404, state.errors.not_found, requestId);
      if (table.host_user_id === viewerId) {
        return sendJson(res, 409, state.errors.conflict, requestId);
      }
      if (isBlockedBetween(viewerId, table.host_user_id)) {
        return sendJson(res, 403, state.errors.forbidden, requestId);
      }
      if (table.status !== 'open' || table.remaining_seats < 1) {
        return sendJson(res, 409, state.errors.conflict, requestId);
      }
      const existing = table.join_requests.find((r) => r.requester_id === viewerId);
      if (existing && (existing.status === 'pending' || existing.status === 'accepted' || existing.status === 'declined')) {
        return sendJson(res, 409, state.errors.conflict, requestId);
      }
      const body = await readBody(req);
      const createdReq = {
        id: crypto.randomUUID(),
        open_table_id: table.id,
        requester_id: viewerId,
        requester_display_name: viewerAccount.user.display_name,
        status: 'pending',
        note: body.note || null,
        created_at: new Date().toISOString(),
        decided_at: null,
      };
      table.join_requests = table.join_requests.filter((r) => r.requester_id !== viewerId);
      table.join_requests.push(createdReq);
      return sendJson(res, 201, createdReq, requestId);
    }

    const decideMatch = url.pathname.match(/^\/v1\/open-tables\/([^/]+)\/requests\/([^/]+)$/);
    if (req.method === 'PATCH' && decideMatch) {
      const table = state.openTables.find((t) => t.id === decideMatch[1]);
      if (!table) return sendJson(res, 404, state.errors.not_found, requestId);
      const joinReq = table.join_requests.find((r) => r.id === decideMatch[2]);
      if (!joinReq) return sendJson(res, 404, state.errors.not_found, requestId);

      const body = await readBody(req);
      const decision = body.decision;

      if (decision === 'accept' || decision === 'decline') {
        if (table.host_user_id !== viewerId) {
          return sendJson(res, 403, state.errors.forbidden, requestId);
        }
        if (joinReq.status !== 'pending') {
          return sendJson(res, 409, state.errors.conflict, requestId);
        }
        if (decision === 'accept') {
          if (table.remaining_seats < 1) {
            return sendJson(res, 409, state.errors.conflict, requestId);
          }
          joinReq.status = 'accepted';
          joinReq.decided_at = new Date().toISOString();
          table.seats_taken += 1;
          table.remaining_seats -= 1;
          if (table.remaining_seats === 0) {
            table.status = 'full';
          }
          if (!table.accepted_participants.some((p) => p.user_id === joinReq.requester_id)) {
            table.accepted_participants.push({
              user_id: joinReq.requester_id,
              display_name: joinReq.requester_display_name,
              role: 'guest',
            });
          }
        } else {
          joinReq.status = 'declined';
          joinReq.decided_at = new Date().toISOString();
        }
        return sendJson(res, 200, joinReq, requestId);
      }

      if (decision === 'cancel') {
        if (joinReq.requester_id !== viewerId) {
          return sendJson(res, 403, state.errors.forbidden, requestId);
        }
        if (joinReq.status !== 'pending' && joinReq.status !== 'accepted') {
          return sendJson(res, 409, state.errors.conflict, requestId);
        }
        const wasAccepted = joinReq.status === 'accepted';
        joinReq.status = 'cancelled';
        joinReq.decided_at = new Date().toISOString();
        if (wasAccepted) {
          table.seats_taken = Math.max(1, table.seats_taken - 1);
          table.remaining_seats = table.capacity - table.seats_taken;
          if (table.status === 'full' && table.remaining_seats > 0) {
            table.status = 'open';
          }
          table.accepted_participants = table.accepted_participants.filter(
            (p) => p.user_id !== viewerId
          );
        }
        return sendJson(res, 200, joinReq, requestId);
      }

      return sendJson(res, 400, state.errors.validation_error, requestId);
    }

    if (req.method === 'GET' && url.pathname === '/v1/moderation/blocks') {
      const items = state.blocks
        .filter((b) => b.blocker_user_id === viewerId)
        .map(({ blocked_user_id, display_name, created_at }) => ({
          blocked_user_id,
          display_name,
          created_at,
        }));
      return sendJson(res, 200, { items }, requestId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/moderation/blocks') {
      const body = await readBody(req);
      if (!body.blocked_user_id || body.blocked_user_id === viewerId) {
        return sendJson(res, 400, state.errors.validation_error, requestId);
      }
      const target = Object.values(state.accounts).find(
        (a) => a.user.id === body.blocked_user_id
      );
      if (!target) {
        return sendJson(res, 404, state.errors.not_found, requestId);
      }
      let entry = state.blocks.find(
        (b) => b.blocker_user_id === viewerId && b.blocked_user_id === body.blocked_user_id
      );
      if (!entry) {
        entry = {
          blocker_user_id: viewerId,
          blocked_user_id: body.blocked_user_id,
          display_name: target.user.display_name,
          created_at: new Date().toISOString(),
        };
        state.blocks.push(entry);
      }
      return sendJson(
        res,
        201,
        {
          blocked_user_id: entry.blocked_user_id,
          display_name: entry.display_name,
          created_at: entry.created_at,
        },
        requestId
      );
    }

    const unblockMatch = url.pathname.match(/^\/v1\/moderation\/blocks\/([^/]+)$/);
    if (req.method === 'DELETE' && unblockMatch) {
      state.blocks = state.blocks.filter(
        (b) => !(b.blocker_user_id === viewerId && b.blocked_user_id === unblockMatch[1])
      );
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'X-Request-Id': requestId,
      });
      return res.end();
    }

    if (req.method === 'POST' && url.pathname === '/v1/moderation/reports') {
      const body = await readBody(req);
      const report = {
        id: crypto.randomUUID(),
        target_type: body.target_type || 'open_table',
        target_id: body.target_id,
        reason_code: body.reason_code || 'other',
        status: 'submitted',
        created_at: new Date().toISOString(),
      };
      state.reports.push(report);
      return sendJson(res, 201, report, requestId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/events') {
      const body = await readBody(req);
      if (!viewerAccount.consent.analytics_consent) {
        return sendJson(
          res,
          202,
          {
            recorded: false,
            event_id: null,
            reason: 'analytics_consent_not_granted',
            time_bucket: null,
            coarse_area: body.coarse_area || 'north_quad',
          },
          requestId
        );
      }
      return sendJson(
        res,
        202,
        {
          recorded: true,
          event_id: crypto.randomUUID(),
          reason: 'recorded',
          time_bucket: 'lunch_12_14',
          coarse_area: body.coarse_area || 'north_quad',
        },
        requestId
      );
    }

    if (req.method === 'GET' && url.pathname === '/v1/cravegraph/insights') {
      const period = url.searchParams.get('period');
      const areaId = url.searchParams.get('area_id');
      const cuisine = url.searchParams.get('cuisine')?.toLowerCase();
      const budgetBand = url.searchParams.get('budget_band');
      const timeBucket = url.searchParams.get('time_bucket');
      const includeSynthetic = url.searchParams.get('include_synthetic') !== 'false';

      const items = state.cravegraph.items.filter((item) => {
        if (period && item.period !== period) return false;
        if (areaId && item.coarse_area !== areaId) return false;
        if (cuisine && item.cuisine !== cuisine) return false;
        if (budgetBand && item.budget_band !== budgetBand) return false;
        if (timeBucket && item.time_bucket !== timeBucket) return false;
        if (!includeSynthetic && item.is_synthetic) return false;
        return true;
      });

      const limit = Number(url.searchParams.get('limit') ?? 20);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const pageItems = items.slice(offset, offset + limit);

      return sendJson(
        res,
        200,
        {
          items: pageItems,
          pagination: {
            limit,
            offset,
            total: items.length,
            has_more: offset + pageItems.length < items.length,
          },
          sort: state.cravegraph.sort,
          suppression_summary: state.cravegraph.suppression_summary,
        },
        requestId
      );
    }

    if (req.method === 'POST' && url.pathname === '/v1/telemetry/web-vitals') {
      await readBody(req);
      return sendJson(res, 202, { accepted: true }, requestId);
    }

    return sendJson(res, 404, state.errors.not_found, requestId);
  } catch (err) {
    return sendJson(
      res,
      400,
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: err instanceof Error ? err.message : 'Invalid JSON payload',
          request_id: requestId,
          details: [],
        },
      },
      requestId
    );
  }
});

server.listen(PORT, () => {
  console.log(`[mock-server] BELL2BITE contract mock API listening on http://localhost:${PORT}`);
});
