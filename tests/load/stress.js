import { options as smokeOptions, setup, default as runScenario } from './smoke.js';

export const options = {
  ...smokeOptions,
  stages: [
    { duration: '10s', target: 100 },
    { duration: '15s', target: 500 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_errors: ['rate<0.02'],
    cached_core_read_ms: ['p(95)<250'],
    open_table_discovery_ms: ['p(95)<300'],
  },
};

export { setup };
export default runScenario;
