import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

export const allowedCount = new Counter('rate_limit_200');
export const throttledCount = new Counter('rate_limit_429');

const BASE_URL = __ENV.CORE_API_URL || 'http://localhost:4000';

export const options = {
  vus: 1,
  iterations: 130,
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
  const res = http.get(`${BASE_URL}/v1/me`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  if (res.status === 200) allowedCount.add(1);
  if (res.status === 429) throttledCount.add(1);
  check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });
}
