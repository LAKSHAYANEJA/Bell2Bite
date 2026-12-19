import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CampusSpotSchema,
  PartnerTableReservationDecisionRequestSchema,
  PlaceSearchCandidateSchema,
  UpsertVendorMenuItemRequestSchema,
  VendorShopStatusEnum,
} from '@bell2bite/contracts';
import { haversineDistanceKm } from '@bell2bite/domain';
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
        target_audience: 'students_primary',
        partner_venue_id: '55555555-5555-4555-8555-555555555509',
        partner_venue_name: 'StuC Chai Counter',
        partner_ack_status: 'pending',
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
    assert.equal(summary.partner_ack_status, 'pending');
  });

  it('validates haversine location distance, stock/shop closure status & soft-reject reasons', () => {
    const distSame = haversineDistanceKm(30.7614, 76.7652, 30.7614, 76.7652);
    const distNearby = haversineDistanceKm(30.7614, 76.7652, 30.7714, 76.7652);
    assert.equal(distSame, 0);
    assert.ok(distNearby > 1.0 && distNearby < 1.2);

    assert.equal(VendorShopStatusEnum.parse('temporarily_closed'), 'temporarily_closed');
    assert.equal(VendorShopStatusEnum.parse('permanently_closed'), 'permanently_closed');

    const item = UpsertVendorMenuItemRequestSchema.parse({
      name: 'Masala Chai',
      price_inr: 20,
      stock_quantity: 12,
      is_sold_out: false,
      tags: ['Popular'],
    });
    assert.equal(item.stock_quantity, 12);

    const decisionAccept = PartnerTableReservationDecisionRequestSchema.parse({
      decision: 'accept',
    });
    assert.equal(decisionAccept.decision, 'accept');

    assert.throws(() =>
      PartnerTableReservationDecisionRequestSchema.parse({
        decision: 'decline',
        decline_reason: 'no',
      })
    );

    const spot = CampusSpotSchema.parse({
      id: '55555555-5555-4555-8555-555555555511',
      college_id: '55555555-5555-4555-8555-555555555512',
      name: 'Student Center (StuC)',
      category: 'landmark',
      map_lat: 30.7614,
      map_lng: 76.7652,
      description: 'Main hangout point',
      is_official: true,
      created_at: new Date().toISOString(),
    });
    assert.equal(spot.name, 'Student Center (StuC)');

    const place = PlaceSearchCandidateSchema.parse({
      source: 'photon_osm',
      name: 'Kharar',
      place_label: 'Kharar, Sahibzada Ajit Singh Nagar, Punjab',
      lat: 30.7463,
      lng: 76.6469,
    });
    assert.equal(place.source, 'photon_osm');
  });
});
