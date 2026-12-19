import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../../dist/domains/auth/service.js';
import { projectOpenTableSummary } from '../../dist/domains/open-tables/state-machine.js';

describe('Real Auth Password Hashing & Open Table Map Projections', () => {
  it('hashes and verifies passwords with unique random salts cleanly', () => {
    const h1 = hashPassword('CampusBite#2026');
    const h2 = hashPassword('CampusBite#2026');

    assert.notEqual(h1, h2);
    assert.ok(h1.startsWith('scrypt:'));
    assert.equal(verifyPassword('CampusBite#2026', h1), true);
    assert.equal(verifyPassword('wrong-password', h1), false);
    assert.equal(verifyPassword('anything', null), false);
  });

  it('projects show_on_map and coordinates onto OpenTable summary without breaking existing callers', () => {
    const now = new Date();
    const future = new Date(now.getTime() + 3600_000);
    const summary = projectOpenTableSummary(
      {
        id: '55555555-5555-4555-8555-555555555501',
        title: 'Quick South Indian Meetup',
        host_user_id: '55555555-5555-4555-8555-555555555502',
        host_display_name: 'Aarav M.',
        start_at: future,
        end_at: null,
        expires_at: future,
        area_id: 'south_gate',
        area_label: 'South Gate',
        cuisine: 'south_indian',
        budget_band: '100_200',
        capacity: 4,
        accepted_guest_count: 0,
        visibility: 'campus_opt_in',
        house_rules: 'Split delivery fee',
        venue_note: 'Private counter note',
        status: 'open',
        show_on_map: true,
        map_lat: 28.5426,
        map_lng: 77.1932,
        is_demo: false,
        created_at: now,
      },
      '55555555-5555-4555-8555-555555555599',
      null
    );

    assert.equal(summary.show_on_map, true);
    assert.equal(summary.map_lat, 28.5426);
    assert.equal(summary.map_lng, 77.1932);
    assert.equal(summary.is_demo, false);
    assert.equal(summary.viewer_is_host, false);
  });
});
