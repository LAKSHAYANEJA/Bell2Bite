import { setup, default as runScenario } from './smoke.js';

export const options = {
  stages: [
    { duration: '10s', target: 200 },
    { duration: '15s', target: 500 },
    { duration: '15s', target: 1000 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_errors: ['rate<0.05'],
  },
};

export { setup };
export default runScenario;
