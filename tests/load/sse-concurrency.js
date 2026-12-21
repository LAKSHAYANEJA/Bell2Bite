import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const sseHandshakeMs = new Trend('sse_handshake_ms');
export const sseOkRate = new Rate('sse_handshake_ok');

const BASE_URL = __ENV.CORE_API_URL || 'http://localhost:4000';

export const options = {
  stages: [
    { duration: '5s', target: 50 },
    { duration: '15s', target: 250 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    sse_handshake_ok: ['rate>0.95'],
    sse_handshake_ms: ['p(95)<300'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE_URL}/v1/auth/demo-session`,
    JSON.stringify({ account: 'maya' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  return { token: res.json('access_token') };
}

export default function (data) {
  const streamRes = http.get(
    `${BASE_URL}/v1/events/stream?once=1&token=${encodeURIComponent(data.token)}`,
    { timeout: '3000ms', tags: { name: 'sse_stream' } }
  );
  sseHandshakeMs.add(streamRes.timings.duration);
  const ok = check(streamRes, {
    'SSE opened HTTP 200': (r) => r.status === 200 && String(r.body || '').includes('event: connected'),
  });
  sseOkRate.add(ok);
  sleep(0.1);
}
