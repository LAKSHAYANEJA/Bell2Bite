import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

describe('Mock Core API Server for Person 2', () => {
  let proc;
  const port = 4099;

  before(async () => {
    proc = spawn('node', [path.join(repoRoot, 'fixtures', 'mock-server.mjs')], {
      env: { ...process.env, MOCK_API_PORT: String(port) },
      stdio: 'ignore',
    });
    for (let i = 0; i < 30; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`);
        if (res.ok) break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  });

  after(() => {
    if (proc) proc.kill();
  });

  it('serves fixtures and simulated error responses cleanly', async () => {
    const mw = await fetch(`http://127.0.0.1:${port}/v1/meal-windows?date=2026-12-15`);
    assert.equal(mw.status, 200);
    const mwBody = await mw.json();
    assert.equal(mwBody.windows[1].available_minutes, 35);

    const cg = await fetch(`http://127.0.0.1:${port}/v1/cravegraph/insights`);
    assert.equal(cg.status, 200);
    const cgBody = await cg.json();
    assert.equal(cgBody.suppression_summary.min_cohort_threshold, 10);

    const errRes = await fetch(
      `http://127.0.0.1:${port}/v1/open-tables?simulate_error=conflict`
    );
    assert.equal(errRes.status, 409);
    const errBody = await errRes.json();
    assert.equal(errBody.error.code, 'CONFLICT');
  });
});
