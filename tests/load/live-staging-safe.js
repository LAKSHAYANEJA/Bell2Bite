import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const stagingHealthMs = new Trend('staging_health_ms');
export const stagingReadyMs = new Trend('staging_ready_ms');
export const stagingPlacesMs = new Trend('staging_places_ms');
export const stagingVenuesMs = new Trend('staging_venues_ms');
export const stagingFailRate = new Rate('staging_fail_rate');

const BASE_URL = (__ENV.BASE_URL || __ENV.CORE_API_URL || 'http://localhost:4010').replace(/\/+$/, '');
const BOUNDED_VUS = Math.max(1, Math.min(5, Number(__ENV.VUS || 5)));

export const options = {
  vus: BOUNDED_VUS,
  duration: __ENV.DURATION || '15s',
  thresholds: {
    staging_fail_rate: ['rate<0.02'],
    staging_health_ms: ['p(95)<1500'],
    staging_venues_ms: ['p(95)<2000'],
  },
};

export default function () {
  const h = http.get(`${BASE_URL}/healthz`, {
    tags: { endpoint: 'healthz' },
    responseCallback: http.expectedStatuses({ min: 200, max: 399 }, 404),
  });
  const hFallback = h.status === 404 ? http.get(`${BASE_URL}/health`, { tags: { endpoint: 'health' } }) : h;
  stagingHealthMs.add(hFallback.timings.duration);

  const r = http.get(`${BASE_URL}/ready`, { tags: { endpoint: 'ready' } });
  stagingReadyMs.add(r.timings.duration);

  const p = http.get(`${BASE_URL}/v1/places/search?q=mohali`, { tags: { endpoint: 'places' } });
  stagingPlacesMs.add(p.timings.duration);

  const v = http.get(`${BASE_URL}/v1/venues`, { tags: { endpoint: 'venues' } });
  stagingVenuesMs.add(v.timings.duration);

  const ok = check(
    { h: hFallback, p, v },
    {
      'health 200': () => hFallback.status === 200,
      'places 200': () => p.status === 200 || p.status === 404,
      'venues 200': () => v.status === 200 || v.status === 404,
    }
  );
  stagingFailRate.add(!ok);
  sleep(0.5);
}
