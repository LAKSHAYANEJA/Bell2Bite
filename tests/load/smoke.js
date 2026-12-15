import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

export const timetableLatency = new Trend('timetable_calc_ms');
export const cachedReadLatency = new Trend('cached_core_read_ms');
export const openTableDiscoveryLatency = new Trend('open_table_discovery_ms');
export const errorRate = new Rate('http_errors');

const BASE_URL = __ENV.CORE_API_URL || 'http://localhost:4000';

export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '15s',
  thresholds: {
    http_errors: ['rate<0.01'],
    timetable_calc_ms: ['p(95)<50'],
    cached_core_read_ms: ['p(95)<150'],
    open_table_discovery_ms: ['p(95)<200'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE_URL}/v1/auth/demo-session`,
    JSON.stringify({ account: 'maya' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'demo session issued': (r) => r.status === 200 });
  return { token: res.json('access_token') };
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}` };

  const mwRes = http.get(`${BASE_URL}/v1/meal-windows?date=2026-12-15`, { headers });
  timetableLatency.add(mwRes.timings.duration);
  const mwOk = check(mwRes, {
    'meal-windows 200': (r) => r.status === 200,
  });

  const ttRes = http.get(`${BASE_URL}/v1/timetable`, { headers });
  cachedReadLatency.add(ttRes.timings.duration);
  const ttOk = check(ttRes, {
    'timetable 200': (r) => r.status === 200,
  });

  const otRes = http.get(`${BASE_URL}/v1/open-tables?limit=20&offset=0`, { headers });
  openTableDiscoveryLatency.add(otRes.timings.duration);
  const otOk = check(otRes, {
    'open-tables 200': (r) => r.status === 200,
  });

  const cgRes = http.get(`${BASE_URL}/v1/cravegraph/insights?period=2026-W51`, { headers });
  cachedReadLatency.add(cgRes.timings.duration);
  const cgOk = check(cgRes, {
    'cravegraph 200': (r) => r.status === 200,
  });

  errorRate.add(!(mwOk && ttOk && otOk && cgOk));
  sleep(0.2);
}
