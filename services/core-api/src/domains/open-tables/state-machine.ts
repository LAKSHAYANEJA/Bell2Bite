import type {
  CampusZone,
  JoinRequest,
  JoinRequestDecision,
  JoinRequestStatus,
  OpenTableDetail,
  OpenTablePublicSummary,
  OpenTableStatus,
} from '@bell2bite/contracts';
import { conflictError, forbiddenError } from '../../errors.js';

export interface OpenTableRecord {
  id: string;
  title: string;
  host_user_id: string;
  host_display_name: string;
  start_at: Date;
  end_at: Date | null;
  expires_at: Date;
  area_id: CampusZone;
  area_label: string;
  cuisine: string;
  budget_band: OpenTablePublicSummary['budget_band'];
  capacity: number;
  accepted_guest_count: number;
  visibility: OpenTablePublicSummary['visibility'];
  house_rules: string | null;
  venue_note: string | null;
  status: OpenTableStatus;
  show_on_map?: boolean;
  map_lat?: number | null;
  map_lng?: number | null;
  is_demo?: boolean;
  college_id?: string | null;
  campus_spot_id?: string | null;
  custom_spot_name?: string | null;
  target_audience?: 'students_primary' | 'all_campus';
  partner_venue_id?: string | null;
  partner_venue_name?: string | null;
  partner_ack_status?: 'none' | 'pending' | 'acknowledged' | 'accepted' | 'declined';
  partner_decline_reason?: string | null;
  created_at: Date;
}

export interface JoinRequestRecord {
  id: string;
  open_table_id: string;
  requester_id: string;
  requester_display_name: string;
  status: JoinRequestStatus;
  note: string | null;
  created_at: Date;
  decided_at: Date | null;
}

const ZONE_COORDS_KM: Record<CampusZone, { x: number; y: number }> = {
  central_canteen: { x: 0.0, y: 0.0 },
  library_plaza: { x: 0.25, y: 0.15 },
  north_quad: { x: 0.0, y: 0.45 },
  engineering_block: { x: 0.45, y: 0.35 },
  south_gate: { x: -0.15, y: -0.55 },
  hostel_zone: { x: -0.65, y: 0.55 },
};

export function getZonesWithinRadius(
  center: CampusZone,
  radiusKm: number
): CampusZone[] {
  const c = ZONE_COORDS_KM[center];
  return (Object.keys(ZONE_COORDS_KM) as CampusZone[]).filter((zone) => {
    const z = ZONE_COORDS_KM[zone];
    const dist = Math.hypot(z.x - c.x, z.y - c.y);
    return dist <= radiusKm;
  });
}

export function computeSeatsTaken(table: {
  capacity: number;
  accepted_guest_count: number;
}): { seats_taken: number; remaining_seats: number } {
  const seatsTaken = 1 + table.accepted_guest_count;
  const remainingSeats = Math.max(0, table.capacity - seatsTaken);
  return { seats_taken: seatsTaken, remaining_seats: remainingSeats };
}

export function assertCanRequestJoin(params: {
  table: {
    host_user_id: string;
    status: OpenTableStatus;
    expires_at: Date;
    capacity: number;
    accepted_guest_count: number;
  };
  requesterId: string;
  isBlocked: boolean;
  existingRequestStatus: JoinRequestStatus | null;
  now?: Date;
}): void {
  const now = params.now ?? new Date();
  if (params.table.host_user_id === params.requesterId) {
    throw conflictError('Host cannot submit a join request to their own Open Table.', [
      { field: 'requester_id', issue: 'host_cannot_join_own_table' },
    ]);
  }
  if (params.isBlocked) {
    throw forbiddenError('Cannot interact with this Open Table due to block settings.');
  }
  if (params.table.expires_at.getTime() <= now.getTime() || params.table.status === 'expired') {
    throw conflictError('Open Table has expired.', [
      { field: 'status', issue: 'table_expired' },
    ]);
  }
  if (params.table.status === 'cancelled' || params.table.status === 'completed') {
    throw conflictError(`Open Table is ${params.table.status}.`, [
      { field: 'status', issue: `table_${params.table.status}` },
    ]);
  }
  if (
    params.existingRequestStatus === 'pending' ||
    params.existingRequestStatus === 'accepted'
  ) {
    throw conflictError('A join request already exists for this table.', [
      { field: 'open_table_id', issue: 'duplicate_join_request' },
    ]);
  }
  if (params.existingRequestStatus === 'declined') {
    throw conflictError('Your previous join request for this table was declined.', [
      { field: 'open_table_id', issue: 'request_previously_declined' },
    ]);
  }

  const { remaining_seats } = computeSeatsTaken(params.table);
  if (params.table.status === 'full' || remaining_seats <= 0) {
    throw conflictError('Open Table has reached maximum capacity.', [
      { field: 'capacity', issue: 'table_full' },
    ]);
  }
}

export function computeJoinRequestTransition(params: {
  table: {
    host_user_id: string;
    status: OpenTableStatus;
    expires_at: Date;
    capacity: number;
    accepted_guest_count: number;
  };
  request: {
    requester_id: string;
    status: JoinRequestStatus;
  };
  actorId: string;
  decision: JoinRequestDecision;
  now?: Date;
}): {
  nextRequestStatus: JoinRequestStatus;
  nextTableStatus: OpenTableStatus;
  nextAcceptedGuestCount: number;
} {
  const now = params.now ?? new Date();

  if (params.decision === 'accept' || params.decision === 'decline') {
    if (params.table.host_user_id !== params.actorId) {
      throw forbiddenError('Only the Open Table host can accept or decline join requests.');
    }
    if (params.request.status !== 'pending') {
      throw conflictError(`Cannot ${params.decision} a request with status "${params.request.status}".`, [
        { field: 'status', issue: 'invalid_request_transition' },
      ]);
    }
    if (params.table.expires_at.getTime() <= now.getTime() || params.table.status === 'expired') {
      throw conflictError('Open Table has expired.', [
        { field: 'status', issue: 'table_expired' },
      ]);
    }
    if (params.table.status === 'cancelled' || params.table.status === 'completed') {
      throw conflictError(`Open Table is ${params.table.status}.`, [
        { field: 'status', issue: `table_${params.table.status}` },
      ]);
    }

    if (params.decision === 'decline') {
      return {
        nextRequestStatus: 'declined',
        nextTableStatus: params.table.status,
        nextAcceptedGuestCount: params.table.accepted_guest_count,
      };
    }

    // decision === 'accept'
    const { remaining_seats } = computeSeatsTaken(params.table);
    if (params.table.status === 'full' || remaining_seats <= 0) {
      throw conflictError('Open Table has reached maximum capacity.', [
        { field: 'capacity', issue: 'table_full' },
      ]);
    }
    const nextAcceptedGuestCount = params.table.accepted_guest_count + 1;
    const nextRemaining = params.table.capacity - (1 + nextAcceptedGuestCount);
    const nextTableStatus: OpenTableStatus = nextRemaining <= 0 ? 'full' : 'open';
    return {
      nextRequestStatus: 'accepted',
      nextTableStatus,
      nextAcceptedGuestCount,
    };
  }

  // decision === 'cancel' (requester withdraws own request)
  if (params.request.requester_id !== params.actorId) {
    throw forbiddenError('Only the requester can cancel their own join request.');
  }
  if (params.request.status !== 'pending' && params.request.status !== 'accepted') {
    throw conflictError(`Cannot cancel a request with status "${params.request.status}".`, [
      { field: 'status', issue: 'invalid_request_transition' },
    ]);
  }

  let nextAcceptedGuestCount = params.table.accepted_guest_count;
  let nextTableStatus = params.table.status;
  if (params.request.status === 'accepted') {
    nextAcceptedGuestCount = Math.max(0, params.table.accepted_guest_count - 1);
    if (
      params.table.status === 'full' &&
      params.table.expires_at.getTime() > now.getTime()
    ) {
      nextTableStatus = 'open';
    }
  }

  return {
    nextRequestStatus: 'cancelled',
    nextTableStatus,
    nextAcceptedGuestCount,
  };
}

export function projectOpenTableSummary(
  table: OpenTableRecord,
  viewerId: string,
  viewerRequestStatus: JoinRequestStatus | null
): OpenTablePublicSummary {
  const { seats_taken, remaining_seats } = computeSeatsTaken(table);
  return {
    id: table.id,
    title: table.title,
    host_user_id: table.host_user_id,
    host_display_name: table.host_display_name,
    start_at: table.start_at.toISOString(),
    end_at: table.end_at ? table.end_at.toISOString() : null,
    expires_at: table.expires_at.toISOString(),
    area_id: table.area_id,
    area_label: table.area_label,
    cuisine: table.cuisine,
    budget_band: table.budget_band,
    capacity: table.capacity,
    seats_taken,
    remaining_seats,
    visibility: table.visibility,
    house_rules: table.house_rules,
    status: table.status,
    viewer_is_host: table.host_user_id === viewerId,
    viewer_request_status: viewerRequestStatus,
    ...(table.show_on_map !== undefined ? { show_on_map: table.show_on_map } : {}),
    ...(table.map_lat !== undefined ? { map_lat: table.map_lat } : {}),
    ...(table.map_lng !== undefined ? { map_lng: table.map_lng } : {}),
    ...(table.is_demo !== undefined ? { is_demo: table.is_demo } : {}),
    ...(table.college_id !== undefined ? { college_id: table.college_id } : {}),
    ...(table.campus_spot_id !== undefined ? { campus_spot_id: table.campus_spot_id } : {}),
    ...(table.custom_spot_name !== undefined ? { custom_spot_name: table.custom_spot_name } : {}),
    ...(table.target_audience !== undefined ? { target_audience: table.target_audience } : {}),
    ...(table.partner_venue_id !== undefined ? { partner_venue_id: table.partner_venue_id } : {}),
    ...(table.partner_venue_name !== undefined ? { partner_venue_name: table.partner_venue_name } : {}),
    ...(table.partner_ack_status !== undefined ? { partner_ack_status: table.partner_ack_status } : {}),
    ...(table.partner_decline_reason !== undefined ? { partner_decline_reason: table.partner_decline_reason } : {}),
    created_at: table.created_at.toISOString(),
  };
}

export function projectOpenTableDetail(
  table: OpenTableRecord,
  requests: JoinRequestRecord[],
  viewerId: string
): OpenTableDetail {
  const viewerReq = requests.find((r) => r.requester_id === viewerId) ?? null;
  const summary = projectOpenTableSummary(
    table,
    viewerId,
    viewerReq ? viewerReq.status : null
  );
  const isHost = table.host_user_id === viewerId;
  const isAcceptedGuest = viewerReq?.status === 'accepted';
  const canSeePrivateVenue = isHost || isAcceptedGuest;

  const acceptedParticipants = canSeePrivateVenue
    ? [
        {
          user_id: table.host_user_id,
          display_name: table.host_display_name,
          role: 'host' as const,
        },
        ...requests
          .filter((r) => r.status === 'accepted')
          .map((r) => ({
            user_id: r.requester_id,
            display_name: r.requester_display_name,
            role: 'guest' as const,
          })),
      ]
    : [];

  const visibleRequests: JoinRequest[] = (
    isHost ? requests : viewerReq ? [viewerReq] : []
  ).map((r) => ({
    id: r.id,
    open_table_id: r.open_table_id,
    requester_id: r.requester_id,
    requester_display_name: r.requester_display_name,
    status: r.status,
    note: r.note,
    created_at: r.created_at.toISOString(),
    decided_at: r.decided_at ? r.decided_at.toISOString() : null,
  }));

  return {
    ...summary,
    venue_note: canSeePrivateVenue ? table.venue_note : null,
    accepted_participants: acceptedParticipants,
    join_requests: visibleRequests,
  };
}
