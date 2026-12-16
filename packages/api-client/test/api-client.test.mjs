import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bell2BiteApiError, createBell2BiteClient } from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

describe('@bell2bite/api-client against mock server', () => {
  let proc;
  const port = 4098;
  let token = null;
  let unauthorizedCount = 0;

  const client = createBell2BiteClient({
    getBaseUrl: () => `http://127.0.0.1:${port}`,
    getAccessToken: () => token,
    onUnauthorized: () => {
      unauthorizedCount += 1;
      token = null;
    },
    clientTag: 'test',
  });

  before(async () => {
    proc = spawn('node', [path.join(repoRoot, 'fixtures', 'mock-server.mjs')], {
      env: { ...process.env, MOCK_API_PORT: String(port) },
      stdio: 'ignore',
    });
    let ready = false;
    for (let i = 0; i < 40; i += 1) {
      try {
        const res = await client.health.check();
        if (res.status === 'ok') {
          ready = true;
          break;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(ready, true, 'Mock server failed to start');
  });

  after(() => {
    if (proc) proc.kill();
  });

  it('supports auth, timetable optimistic update, discovery, open tables lifecycle, moderation, and consent', async () => {
    const session = await client.auth.createDemoSession('maya');
    token = session.access_token;
    assert.equal(session.user.display_name, 'Maya K.');

    const me = await client.me.get();
    assert.equal(me.preferences.currency, 'INR');

    const tt = await client.timetable.get();
    const updatedTt = await client.timetable.update({
      timezone: tt.timezone,
      safety_buffer_minutes: tt.safety_buffer_minutes,
      min_window_minutes: tt.min_window_minutes,
      expected_version: tt.timetable_version,
      slots: tt.slots.map(({ id: _id, ...rest }) => rest),
    });
    assert.equal(updatedTt.timetable_version, tt.timetable_version + 1);

    const windows = await client.mealWindows.get({ date: '2026-12-15' });
    assert.equal(windows.windows.length, 3);
    assert.equal(windows.windows[1].available_minutes, 35);

    const discovery = await client.discovery.getRestaurants({ date: '2026-12-15' });
    assert.ok(discovery.items.length >= 1);

    const createdTable = await client.openTables.create({
      title: 'Quick Lunch Test Table',
      start_at: '2026-12-15T12:45:00+05:30',
      end_at: '2026-12-15T13:15:00+05:30',
      area_id: 'south_gate',
      cuisine: 'south_indian',
      budget_band: 'under_100',
      capacity: 3,
      visibility: 'campus_opt_in',
      house_rules: 'Be on time',
      venue_note: 'Corner booth',
    });
    assert.equal(createdTable.viewer_is_host, true);
    assert.equal(createdTable.venue_note, 'Corner booth');

    const cancelled = await client.openTables.cancel(createdTable.id);
    assert.equal(cancelled.status, 'cancelled');

    const block = await client.moderation.blockUser('11111111-1111-4111-8111-111111111103');
    assert.equal(block.display_name, 'Rohan S.');
    const blocks = await client.moderation.listBlocks();
    assert.equal(blocks.items.length, 1);
    await client.moderation.unblockUser('11111111-1111-4111-8111-111111111103');

    const report = await client.moderation.createReport({
      target_type: 'open_table',
      target_id: createdTable.id,
      reason_code: 'spam',
      details: 'Test report',
    });
    assert.equal(report.status, 'submitted');

    await client.me.updateConsent({ analytics_consent: false });
    const eventDenied = await client.cravegraph.recordEvent({
      event_type: 'restaurant_clicked',
      coarse_area: 'south_gate',
      cuisine: 'south_indian',
      budget_band: 'under_100',
    });
    assert.equal(eventDenied.recorded, false);
    assert.equal(eventDenied.reason, 'analytics_consent_not_granted');

    await client.me.updateConsent({ analytics_consent: true });
    const insights = await client.cravegraph.getInsights({ period: '2026-W51' });
    assert.equal(insights.suppression_summary.min_cohort_threshold, 10);
  });

  it('surfaces canonical API errors and triggers onUnauthorized for 401', async () => {
    const errClient = createBell2BiteClient({
      getBaseUrl: () => `http://127.0.0.1:${port}`,
      getAccessToken: () => 'expired',
      onUnauthorized: () => {
        unauthorizedCount += 1;
      },
      fetchImpl: (input, init) => {
        const u = new URL(String(input));
        u.searchParams.set('simulate_error', 'unauthenticated');
        return fetch(u.toString(), init);
      },
    });

    await assert.rejects(
      () => errClient.me.get(),
      (err) => {
        assert.ok(err instanceof Bell2BiteApiError);
        assert.equal(err.code, 'UNAUTHENTICATED');
        assert.equal(err.statusCode, 401);
        return true;
      }
    );
    assert.equal(unauthorizedCount, 1);
  });
});
