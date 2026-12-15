import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

export const writeTimetableLatency = new Trend('write_timetable_ms');
export const writeEventLatency = new Trend('write_event_ms');
export const discoveryWithDownstreamLatency = new Trend('discovery_downstream_ms');
export const errorRate = new Rate('http_errors');

const BASE_URL = __ENV.CORE_API_URL || 'http://localhost:4000';

export const options = {
  vus: Number(__ENV.VUS || 25),
  duration: __ENV.DURATION || '15s',
  thresholds: {
    http_errors: ['rate<0.01'],
    write_timetable_ms: ['p(95)<200'],
    write_event_ms: ['p(95)<150'],
    discovery_downstream_ms: ['p(95)<250'],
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
  const headers = {
    Authorization: `Bearer ${data.token}`,
    'Content-Type': 'application/json',
  };

  // 1. Uncached DB write (replaces timetable slots + bumps version + invalidates cache)
  const putRes = http.put(
    `${BASE_URL}/v1/timetable`,
    JSON.stringify({
      timezone: 'Asia/Kolkata',
      slots: [
        {
          weekday: 'tue',
          start_time: '09:00',
          end_time: '12:40',
          label: 'CS201 Combined',
        },
        {
          weekday: 'tue',
          start_time: '13:30',
          end_time: '15:00',
          label: 'MA204 Lecture',
        },
      ],
    }),
    { headers }
  );
  writeTimetableLatency.add(putRes.timings.duration);
  const putOk = check(putRes, { 'put timetable 200': (r) => r.status === 200 });

  // 2. Uncached DB insert into food_interaction_events
  const evtRes = http.post(
    `${BASE_URL}/v1/events`,
    JSON.stringify({
      event_type: 'recommendation_viewed',
      coarse_area: 'south_gate',
      cuisine: 'south_indian',
      budget_band: 'under_100',
    }),
    { headers }
  );
  writeEventLatency.add(evtRes.timings.duration);
  const evtOk = check(evtRes, { 'post event 202': (r) => r.status === 202 });

  // 3. Discovery route exercising live downstream Intelligence + Provider HTTP stub
  const discRes = http.get(`${BASE_URL}/v1/discovery/restaurants?date=2026-12-15`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  discoveryWithDownstreamLatency.add(discRes.timings.duration);
  const discOk = check(discRes, {
    'discovery 200': (r) => r.status === 200,
    'discovery live downstream': (r) => r.json('fallback_used') === false,
  });

  errorRate.add(!(putOk && evtOk && discOk));
  sleep(0.1);
}
