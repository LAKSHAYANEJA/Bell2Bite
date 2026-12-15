import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCanRequestJoin,
  computeJoinRequestTransition,
  getZonesWithinRadius,
  projectOpenTableDetail,
} from '../../dist/domains/open-tables/state-machine.js';

describe('AFTERCLASS Open Table State Machine & Privacy Projections', () => {
  const futureDate = new Date(Date.now() + 3600 * 1000);

  it('prevents host self-join, blocked users, duplicates, expired and full tables', () => {
    const openTable = {
      host_user_id: 'host-1',
      status: 'open',
      expires_at: futureDate,
      capacity: 3,
      accepted_guest_count: 1,
    };

    assert.throws(() =>
      assertCanRequestJoin({
        table: openTable,
        requesterId: 'host-1',
        isBlocked: false,
        existingRequestStatus: null,
      })
    );

    assert.throws(() =>
      assertCanRequestJoin({
        table: openTable,
        requesterId: 'guest-2',
        isBlocked: true,
        existingRequestStatus: null,
      })
    );

    assert.throws(() =>
      assertCanRequestJoin({
        table: openTable,
        requesterId: 'guest-2',
        isBlocked: false,
        existingRequestStatus: 'pending',
      })
    );

    assert.throws(() =>
      assertCanRequestJoin({
        table: { ...openTable, expires_at: new Date(Date.now() - 1000) },
        requesterId: 'guest-2',
        isBlocked: false,
        existingRequestStatus: null,
      })
    );

    assert.throws(() =>
      assertCanRequestJoin({
        table: { ...openTable, status: 'full', accepted_guest_count: 2 },
        requesterId: 'guest-2',
        isBlocked: false,
        existingRequestStatus: null,
      })
    );
  });

  it('enforces host-only accept/decline, capacity full transition, and seat release on cancel', () => {
    const table = {
      host_user_id: 'host-1',
      status: 'open',
      expires_at: futureDate,
      capacity: 2,
      accepted_guest_count: 0,
    };

    // Non-host cannot accept
    assert.throws(() =>
      computeJoinRequestTransition({
        table,
        request: { requester_id: 'guest-1', status: 'pending' },
        actorId: 'guest-1',
        decision: 'accept',
      })
    );

    // Host accepts last available seat -> table becomes full
    const accepted = computeJoinRequestTransition({
      table,
      request: { requester_id: 'guest-1', status: 'pending' },
      actorId: 'host-1',
      decision: 'accept',
    });
    assert.equal(accepted.nextRequestStatus, 'accepted');
    assert.equal(accepted.nextAcceptedGuestCount, 1);
    assert.equal(accepted.nextTableStatus, 'full');

    // Requester cancels accepted seat -> table reopens
    const cancelled = computeJoinRequestTransition({
      table: { ...table, status: 'full', accepted_guest_count: 1 },
      request: { requester_id: 'guest-1', status: 'accepted' },
      actorId: 'guest-1',
      decision: 'cancel',
    });
    assert.equal(cancelled.nextRequestStatus, 'cancelled');
    assert.equal(cancelled.nextAcceptedGuestCount, 0);
    assert.equal(cancelled.nextTableStatus, 'open');
  });

  it('gates venue_note and join_requests strictly by viewer relationship', () => {
    const tableRecord = {
      id: 'tbl-1',
      title: 'Dosa Lunch',
      host_user_id: 'host-1',
      host_display_name: 'Maya K.',
      start_at: futureDate,
      end_at: null,
      expires_at: futureDate,
      area_id: 'south_gate',
      area_label: 'South Gate',
      cuisine: 'south_indian',
      budget_band: 'under_100',
      capacity: 4,
      accepted_guest_count: 1,
      visibility: 'campus_opt_in',
      house_rules: 'Split evenly',
      venue_note: 'Secret Counter #2',
      status: 'open',
      created_at: new Date(),
    };

    const requests = [
      {
        id: 'req-1',
        open_table_id: 'tbl-1',
        requester_id: 'guest-accepted',
        requester_display_name: 'Arjun R.',
        status: 'accepted',
        note: 'On my way',
        created_at: new Date(),
        decided_at: new Date(),
      },
      {
        id: 'req-2',
        open_table_id: 'tbl-1',
        requester_id: 'guest-pending',
        requester_display_name: 'Rohan S.',
        status: 'pending',
        note: 'Can I join?',
        created_at: new Date(),
        decided_at: null,
      },
    ];

    const publicView = projectOpenTableDetail(tableRecord, requests, 'stranger-1');
    assert.equal(publicView.venue_note, null);
    assert.equal(publicView.accepted_participants.length, 0);
    assert.equal(publicView.join_requests.length, 0);

    const pendingView = projectOpenTableDetail(tableRecord, requests, 'guest-pending');
    assert.equal(pendingView.venue_note, null);
    assert.equal(pendingView.join_requests.length, 1);
    assert.equal(pendingView.join_requests[0].requester_id, 'guest-pending');

    const acceptedView = projectOpenTableDetail(tableRecord, requests, 'guest-accepted');
    assert.equal(acceptedView.venue_note, 'Secret Counter #2');
    assert.equal(acceptedView.accepted_participants.length, 2);

    const hostView = projectOpenTableDetail(tableRecord, requests, 'host-1');
    assert.equal(hostView.venue_note, 'Secret Counter #2');
    assert.equal(hostView.join_requests.length, 2);
  });

  it('computes coarse campus zone radius cleanly', () => {
    const tight = getZonesWithinRadius('central_canteen', 0.3);
    assert.ok(tight.includes('central_canteen'));
    assert.ok(tight.includes('library_plaza'));
    assert.ok(!tight.includes('hostel_zone'));
  });
});
