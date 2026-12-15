import { setup, default as runScenario } from './smoke.js';

export const options = {
  vus: Number(__ENV.VUS || 100),
  duration: __ENV.DURATION || '20s',
  thresholds: {
    http_errors: ['rate<0.01'],
    cached_core_read_ms: ['p(95)<150'],
    open_table_discovery_ms: ['p(95)<200'],
    timetable_calc_ms: ['p(95)<150'],
  },
};

export { setup };
export default runScenario;
