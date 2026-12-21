import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const timetableMs = new Trend('heavy_timetable_ms');
export const openTablesMs = new Trend('heavy_open_tables_ms');
export const placesSearchMs = new Trend('heavy_places_search_ms');
export const notificationsMs = new Trend('heavy_notifications_ms');
export const healthMs = new Trend('heavy_health_ms');
export const failRate = new Rate('heavy_http_failures');

const BASE_URL = __ENV.CORE_API_URL || 'http://localhost:4000';
const MAX_VUS = Number(__ENV.MAX_VUS || 2000);

export const options = {
  stages: [
    { duration: '10s', target: Math.round(MAX_VUS * 0.15) },
    { duration: '15s', target: Math.round(MAX_VUS * 0.4) },
    { duration: '15s', target: Math.round(MAX_VUS * 0.75) },
    { duration: '15s', target: MAX_VUS },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    heavy_http_failures: ['rate<0.02'],
    http_req_duration: ['p(95)<350'],
    heavy_timetable_ms: ['p(95)<150'],
    heavy_open_tables_ms: ['p(95)<300'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE_URL}/v1/auth/demo-session`,
    JSON.stringify({ account: 'maya' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'setup demo-session 200': (r) => r.status === 200 });
  return { token: res.json('access_token') };
}

export default function (data) {
  const authHeaders = { Authorization: `Bearer ${data.token}` };

  const hRes = http.get(`${BASE_URL}/healthz`);
  healthMs.add(hRes.timings.duration);

  const mwRes = http.get(`${BASE_URL}/v1/meal-windows?date=2026-12-15`, { headers: authHeaders });
  timetableMs.add(mwRes.timings.duration);

  const otRes = http.get(`${BASE_URL}/v1/open-tables?limit=20&offset=0`, { headers: authHeaders });
  openTablesMs.add(otRes.timings.duration);

  const plRes = http.get(`${BASE_URL}/v1/places/search?q=punjab`);
  placesSearchMs.add(plRes.timings.duration);

  const ntRes = http.get(`${BASE_URL}/v1/notifications`, { headers: authHeaders });
  notificationsMs.add(ntRes.timings.duration);

  const ok = check(
    { h: hRes, mw: mwRes, ot: otRes, pl: plRes, nt: ntRes },
    {
      'all heavy core routes ok': () =>
        hRes.status === 200 &&
        mwRes.status === 200 &&
        otRes.status === 200 &&
        plRes.status === 200 &&
        ntRes.status === 200,
    }
  );
  failRate.add(!ok);
  sleep(0.05);
}
