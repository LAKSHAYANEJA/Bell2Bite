import {
  AREA_COORDS,
  AREA_LABELS,
} from './constants.js';
import {
  CreateBlockRequestSchema,
  CreateJoinRequestSchema,
  CreateOpenTableRequestSchema,
  CreateReportRequestSchema,
  DecideJoinRequestSchema,
  type CampusZone,
  type JoinRequest,
  type OpenTableDetail,
  type OpenTableListResponse,
  type OpenTableStatus,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../../errors.js';
import {
  assertCanRequestJoin,
  computeJoinRequestTransition,
  getZonesWithinRadius,
  projectOpenTableDetail,
  projectOpenTableSummary,
  type JoinRequestRecord,
  type OpenTableRecord,
} from './state-machine.js';

export interface ListOpenTablesFilters {
  date?: string;
  from_at?: string;
  to_at?: string;
  cuisine?: string;
  budget_band?: string;
  area_id?: CampusZone;
  radius_km?: number;
  min_seats?: number;
  include_full?: boolean;
  real_only?: boolean;
  limit: number;
  offset: number;
}

export async function listOpenTables(
  db: DbHandle,
  cache: CacheHandle,
  viewerId: string,
  filters: ListOpenTablesFilters
): Promise<OpenTableListResponse> {
  const cacheKey = `open_tables:list:${viewerId}:${JSON.stringify(filters)}`;
  const cached = await cache.getJson<OpenTableListResponse>('open_tables', cacheKey);
  if (cached) {
    return cached;
  }

  const conditions: string[] = [
    `t.expires_at > now()`,
    filters.include_full ? `t.status IN ('open', 'full')` : `t.status = 'open'`,
    `NOT EXISTS (
      SELECT 1 FROM user_blocks b
      WHERE (b.blocker_user_id = $1 AND b.blocked_user_id = t.host_user_id)
         OR (b.blocker_user_id = t.host_user_id AND b.blocked_user_id = $1)
    )`,
  ];
  if (filters.real_only) {
    conditions.push(`COALESCE(t.is_demo, false) = false AND COALESCE(u.is_demo, false) = false AND u.auth_subject NOT LIKE 'demo:%'`);
  }
  const params: unknown[] = [viewerId];
  let idx = 2;

  if (filters.date) {
    conditions.push(`(t.start_at AT TIME ZONE 'Asia/Kolkata')::date = $${idx}::date`);
    params.push(filters.date);
    idx += 1;
  }
  if (filters.from_at) {
    conditions.push(`t.start_at >= $${idx}::timestamptz`);
    params.push(filters.from_at);
    idx += 1;
  }
  if (filters.to_at) {
    conditions.push(`t.start_at <= $${idx}::timestamptz`);
    params.push(filters.to_at);
    idx += 1;
  }
  if (filters.cuisine) {
    conditions.push(`t.cuisine = $${idx}`);
    params.push(filters.cuisine);
    idx += 1;
  }
  if (filters.budget_band) {
    conditions.push(`t.budget_band = $${idx}::budget_band`);
    params.push(filters.budget_band);
    idx += 1;
  }
  if (filters.area_id) {
    if (filters.radius_km !== undefined && filters.radius_km > 0) {
      const zones = getZonesWithinRadius(filters.area_id, filters.radius_km);
      conditions.push(`t.area_id = ANY($${idx}::text[])`);
      params.push(zones);
      idx += 1;
    } else {
      conditions.push(`t.area_id = $${idx}`);
      params.push(filters.area_id);
      idx += 1;
    }
  }
  if (filters.min_seats !== undefined) {
    conditions.push(`(t.capacity - (1 + t.accepted_guest_count)) >= $${idx}`);
    params.push(filters.min_seats);
    idx += 1;
  }

  const whereSql = conditions.join(' AND ');

  const countRes = await db.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM open_tables t JOIN users u ON u.id = t.host_user_id WHERE ${whereSql}`,
    params
  );
  const total = countRes.rows[0]?.total ?? 0;

  const listParams = [...params, filters.limit, filters.offset];
  const rowsRes = await db.query<
    OpenTableRecord & { viewer_request_status: JoinRequest['status'] | null }
  >(
    `
    SELECT
      t.id, t.title, t.host_user_id, u.display_name AS host_display_name,
      t.start_at, t.end_at, t.expires_at, t.area_id, t.area_label,
      t.cuisine, t.budget_band, t.capacity, t.accepted_guest_count,
      t.visibility, t.house_rules, t.venue_note, t.status,
      t.show_on_map, t.map_lat, t.map_lng, t.is_demo, t.created_at,
      jr.status AS viewer_request_status
    FROM open_tables t
    JOIN users u ON u.id = t.host_user_id
    LEFT JOIN join_requests jr
      ON jr.open_table_id = t.id AND jr.requester_id = $1
    WHERE ${whereSql}
    ORDER BY t.start_at ASC, t.id ASC
    LIMIT $${idx} OFFSET $${idx + 1}
  `,
    listParams
  );

  const items = rowsRes.rows.map((row) =>
    projectOpenTableSummary(row, viewerId, row.viewer_request_status ?? null)
  );

  const response: OpenTableListResponse = {
    items,
    pagination: {
      limit: filters.limit,
      offset: filters.offset,
      total,
      has_more: filters.offset + items.length < total,
    },
    sort: 'start_at_asc_id_asc',
  };

  await cache.setJson('open_tables', cacheKey, response, 15);
  return response;
}

export async function getOpenTableDetail(
  db: DbHandle,
  viewerId: string,
  tableId: string
): Promise<OpenTableDetail> {
  const tableRes = await db.query<OpenTableRecord>(
    `
    SELECT
      t.id, t.title, t.host_user_id, u.display_name AS host_display_name,
      t.start_at, t.end_at, t.expires_at, t.area_id, t.area_label,
      t.cuisine, t.budget_band, t.capacity, t.accepted_guest_count,
      t.visibility, t.house_rules, t.venue_note, t.status,
      t.show_on_map, t.map_lat, t.map_lng, t.is_demo, t.created_at
    FROM open_tables t
    JOIN users u ON u.id = t.host_user_id
    WHERE t.id = $1
  `,
    [tableId]
  );

  const table = tableRes.rows[0];
  if (!table) {
    throw notFoundError('Open Table not found.');
  }

  const blockRes = await db.query(
    `SELECT 1 FROM user_blocks
     WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
        OR (blocker_user_id = $2 AND blocked_user_id = $1)`,
    [viewerId, table.host_user_id]
  );
  if ((blockRes.rowCount ?? 0) > 0) {
    throw forbiddenError('Cannot view this Open Table due to block settings.');
  }

  const reqRes = await db.query<JoinRequestRecord>(
    `
    SELECT
      jr.id, jr.open_table_id, jr.requester_id, u.display_name AS requester_display_name,
      jr.status, jr.note, jr.created_at, jr.decided_at
    FROM join_requests jr
    JOIN users u ON u.id = jr.requester_id
    WHERE jr.open_table_id = $1
    ORDER BY jr.created_at ASC, jr.id ASC
  `,
    [tableId]
  );

  return projectOpenTableDetail(table, reqRes.rows, viewerId);
}

export async function createOpenTable(
  db: DbHandle,
  cache: CacheHandle,
  config: AppConfig,
  hostUserId: string,
  rawInput: unknown
): Promise<OpenTableDetail> {
  const input = CreateOpenTableRequestSchema.parse(rawInput);
  const startDate = new Date(input.start_at);
  if (Number.isNaN(startDate.getTime())) {
    throw validationError('Invalid start_at timestamp.');
  }

  const endDate = input.end_at ? new Date(input.end_at) : null;
  if (endDate && endDate <= startDate) {
    throw validationError('end_at must be strictly after start_at.', [
      { field: 'end_at', issue: 'must_be_after_start_at' },
    ]);
  }

  const anchor = endDate ?? startDate;
  const expiresAt = new Date(
    anchor.getTime() + config.OPEN_TABLE_EXPIRY_GRACE_HOURS * 3600 * 1000
  );

  const defaultCoord = AREA_COORDS[input.area_id] ?? AREA_COORDS.central_canteen;
  const showOnMap = input.show_on_map ?? true;
  const mapLat = showOnMap ? (input.map_lat ?? defaultCoord.lat) : null;
  const mapLng = showOnMap ? (input.map_lng ?? defaultCoord.lng) : null;

  const tableId = await db.withTransaction(async (client) => {
    const hostInfo = await client.query<{ is_demo: boolean }>(
      `SELECT COALESCE(is_demo, false) OR auth_subject LIKE 'demo:%' AS is_demo FROM users WHERE id = $1`,
      [hostUserId]
    );
    const hostIsDemo = hostInfo.rows[0]?.is_demo ?? false;

    const res = await client.query<{ id: string }>(
      `
      INSERT INTO open_tables (
        host_user_id, title, start_at, end_at, expires_at, area_id, area_label,
        cuisine, budget_band, capacity, visibility, house_rules, venue_note, status,
        show_on_map, map_lat, map_lng, is_demo
      ) VALUES (
        $1, $2, $3::timestamptz, $4::timestamptz, $5::timestamptz, $6, $7,
        $8, $9::budget_band, $10, $11::open_table_visibility, $12, $13, 'open',
        $14, $15, $16, $17
      )
      RETURNING id
    `,
      [
        hostUserId,
        input.title,
        startDate.toISOString(),
        endDate ? endDate.toISOString() : null,
        expiresAt.toISOString(),
        input.area_id,
        AREA_LABELS[input.area_id] ?? input.area_id,
        input.cuisine,
        input.budget_band,
        input.capacity,
        input.visibility,
        input.house_rules ?? null,
        input.venue_note ?? null,
        showOnMap,
        mapLat,
        mapLng,
        hostIsDemo,
      ]
    );

    const id = res.rows[0].id;
    await client.query(
      `INSERT INTO domain_outbox_events (aggregate_type, aggregate_id, event_name, payload)
       VALUES ('open_table', $1, 'open_table_created', $2::jsonb)`,
      [
        id,
        JSON.stringify({
          area_id: input.area_id,
          cuisine: input.cuisine,
          budget_band: input.budget_band,
        }),
      ]
    );
    return id;
  });

  await cache.delPrefix('open_tables:');
  return getOpenTableDetail(db, hostUserId, tableId);
}

export async function cancelOpenTable(
  db: DbHandle,
  cache: CacheHandle,
  actorUserId: string,
  tableId: string
): Promise<OpenTableDetail> {
  await db.withTransaction(async (client) => {
    const res = await client.query<{ host_user_id: string; status: OpenTableStatus }>(
      `SELECT host_user_id, status FROM open_tables WHERE id = $1 FOR UPDATE`,
      [tableId]
    );
    const table = res.rows[0];
    if (!table) {
      throw notFoundError('Open Table not found.');
    }
    if (table.host_user_id !== actorUserId) {
      throw forbiddenError('Only the host can cancel this Open Table.');
    }
    if (table.status === 'cancelled' || table.status === 'expired' || table.status === 'completed') {
      throw conflictError(`Cannot cancel Open Table with status "${table.status}".`);
    }

    await client.query(
      `UPDATE open_tables
       SET status = 'cancelled', cancelled_at = now(), updated_at = now()
       WHERE id = $1`,
      [tableId]
    );

    await client.query(
      `UPDATE join_requests
       SET status = 'cancelled', decided_at = COALESCE(decided_at, now()), decided_by = $2
       WHERE open_table_id = $1 AND status IN ('pending', 'accepted')`,
      [tableId, actorUserId]
    );
  });

  await cache.delPrefix('open_tables:');
  return getOpenTableDetail(db, actorUserId, tableId);
}

export async function createJoinRequest(
  db: DbHandle,
  cache: CacheHandle,
  requesterId: string,
  tableId: string,
  rawInput: unknown
): Promise<JoinRequest> {
  const input = CreateJoinRequestSchema.parse(rawInput ?? {});

  const requestId = await db.withTransaction(async (client) => {
    const tableRes = await client.query<{
      id: string;
      host_user_id: string;
      status: OpenTableStatus;
      expires_at: Date;
      capacity: number;
      accepted_guest_count: number;
    }>(
      `SELECT id, host_user_id, status, expires_at, capacity, accepted_guest_count
       FROM open_tables
       WHERE id = $1
       FOR UPDATE`,
      [tableId]
    );
    const table = tableRes.rows[0];
    if (!table) {
      throw notFoundError('Open Table not found.');
    }

    const blockRes = await client.query(
      `SELECT 1 FROM user_blocks
       WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
          OR (blocker_user_id = $2 AND blocked_user_id = $1)`,
      [requesterId, table.host_user_id]
    );

    const existingRes = await client.query<{ id: string; status: JoinRequest['status'] }>(
      `SELECT id, status FROM join_requests WHERE open_table_id = $1 AND requester_id = $2`,
      [tableId, requesterId]
    );
    const existing = existingRes.rows[0] ?? null;

    assertCanRequestJoin({
      table,
      requesterId,
      isBlocked: (blockRes.rowCount ?? 0) > 0,
      existingRequestStatus: existing ? existing.status : null,
    });

    let id: string;
    if (existing && (existing.status === 'cancelled' || existing.status === 'expired')) {
      const upd = await client.query<{ id: string }>(
        `UPDATE join_requests
         SET status = 'pending', note = $2, created_at = now(), decided_at = NULL, decided_by = NULL
         WHERE id = $1
         RETURNING id`,
        [existing.id, input.note ?? null]
      );
      id = upd.rows[0].id;
    } else {
      const ins = await client.query<{ id: string }>(
        `INSERT INTO join_requests (open_table_id, requester_id, status, note)
         VALUES ($1, $2, 'pending', $3)
         RETURNING id`,
        [tableId, requesterId, input.note ?? null]
      );
      id = ins.rows[0].id;
    }

    await client.query(
      `INSERT INTO domain_outbox_events (aggregate_type, aggregate_id, event_name, payload)
       VALUES ('join_request', $1, 'join_request_created', $2::jsonb)`,
      [id, JSON.stringify({ open_table_id: tableId })]
    );

    return id;
  });

  await cache.delPrefix('open_tables:');
  const out = await db.query<JoinRequestRecord>(
    `SELECT jr.id, jr.open_table_id, jr.requester_id, u.display_name AS requester_display_name,
            jr.status, jr.note, jr.created_at, jr.decided_at
     FROM join_requests jr
     JOIN users u ON u.id = jr.requester_id
     WHERE jr.id = $1`,
    [requestId]
  );
  const r = out.rows[0];
  return {
    id: r.id,
    open_table_id: r.open_table_id,
    requester_id: r.requester_id,
    requester_display_name: r.requester_display_name,
    status: r.status,
    note: r.note,
    created_at: r.created_at.toISOString(),
    decided_at: r.decided_at ? r.decided_at.toISOString() : null,
  };
}

export async function decideJoinRequest(
  db: DbHandle,
  cache: CacheHandle,
  actorId: string,
  tableId: string,
  requestId: string,
  rawInput: unknown
): Promise<JoinRequest> {
  const input = DecideJoinRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    const tableRes = await client.query<{
      id: string;
      host_user_id: string;
      status: OpenTableStatus;
      expires_at: Date;
      capacity: number;
      accepted_guest_count: number;
    }>(
      `SELECT id, host_user_id, status, expires_at, capacity, accepted_guest_count
       FROM open_tables
       WHERE id = $1
       FOR UPDATE`,
      [tableId]
    );
    const table = tableRes.rows[0];
    if (!table) {
      throw notFoundError('Open Table not found.');
    }

    const reqRes = await client.query<{
      id: string;
      requester_id: string;
      status: JoinRequest['status'];
    }>(
      `SELECT id, requester_id, status
       FROM join_requests
       WHERE id = $1 AND open_table_id = $2
       FOR UPDATE`,
      [requestId, tableId]
    );
    const joinReq = reqRes.rows[0];
    if (!joinReq) {
      throw notFoundError('Join request not found.');
    }

    const transition = computeJoinRequestTransition({
      table,
      request: joinReq,
      actorId,
      decision: input.decision,
    });

    await client.query(
      `UPDATE join_requests
       SET status = $2::join_request_status, decided_at = now(), decided_by = $3
       WHERE id = $1`,
      [requestId, transition.nextRequestStatus, actorId]
    );

    await client.query(
      `UPDATE open_tables
       SET accepted_guest_count = $2, status = $3::open_table_status, updated_at = now()
       WHERE id = $1`,
      [tableId, transition.nextAcceptedGuestCount, transition.nextTableStatus]
    );

    if (transition.nextRequestStatus === 'accepted') {
      await client.query(
        `INSERT INTO domain_outbox_events (aggregate_type, aggregate_id, event_name, payload)
         VALUES ('join_request', $1, 'join_request_accepted', $2::jsonb)`,
        [requestId, JSON.stringify({ open_table_id: tableId })]
      );
    }
  });

  await cache.delPrefix('open_tables:');

  const out = await db.query<JoinRequestRecord>(
    `SELECT jr.id, jr.open_table_id, jr.requester_id, u.display_name AS requester_display_name,
            jr.status, jr.note, jr.created_at, jr.decided_at
     FROM join_requests jr
     JOIN users u ON u.id = jr.requester_id
     WHERE jr.id = $1`,
    [requestId]
  );
  const r = out.rows[0];
  return {
    id: r.id,
    open_table_id: r.open_table_id,
    requester_id: r.requester_id,
    requester_display_name: r.requester_display_name,
    status: r.status,
    note: r.note,
    created_at: r.created_at.toISOString(),
    decided_at: r.decided_at ? r.decided_at.toISOString() : null,
  };
}

export async function listBlocks(db: DbHandle, userId: string) {
  const res = await db.query<{
    blocked_user_id: string;
    display_name: string;
    created_at: Date;
  }>(
    `SELECT b.blocked_user_id, u.display_name, b.created_at
     FROM user_blocks b
     JOIN users u ON u.id = b.blocked_user_id
     WHERE b.blocker_user_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );
  return {
    items: res.rows.map((r) => ({
      blocked_user_id: r.blocked_user_id,
      display_name: r.display_name,
      created_at: r.created_at.toISOString(),
    })),
  };
}

export async function blockUser(
  db: DbHandle,
  cache: CacheHandle,
  blockerId: string,
  rawInput: unknown
) {
  const input = CreateBlockRequestSchema.parse(rawInput);
  if (input.blocked_user_id === blockerId) {
    throw validationError('Cannot block yourself.');
  }

  const targetExists = await db.query('SELECT id, display_name FROM users WHERE id = $1', [
    input.blocked_user_id,
  ]);
  if (!targetExists.rows[0]) {
    throw notFoundError('Target user not found.');
  }

  await db.query(
    `INSERT INTO user_blocks (blocker_user_id, blocked_user_id)
     VALUES ($1, $2)
     ON CONFLICT (blocker_user_id, blocked_user_id) DO NOTHING`,
    [blockerId, input.blocked_user_id]
  );

  await cache.delPrefix('open_tables:');
  return {
    blocked_user_id: input.blocked_user_id,
    display_name: targetExists.rows[0].display_name as string,
    created_at: new Date().toISOString(),
  };
}

export async function unblockUser(
  db: DbHandle,
  cache: CacheHandle,
  blockerId: string,
  blockedUserId: string
) {
  await db.query(
    `DELETE FROM user_blocks WHERE blocker_user_id = $1 AND blocked_user_id = $2`,
    [blockerId, blockedUserId]
  );
  await cache.delPrefix('open_tables:');
}

export async function createAbuseReport(
  db: DbHandle,
  reporterId: string,
  rawInput: unknown
) {
  const input = CreateReportRequestSchema.parse(rawInput);
  const res = await db.query<{
    id: string;
    target_type: string;
    target_id: string;
    reason_code: string;
    status: string;
    created_at: Date;
  }>(
    `INSERT INTO abuse_reports (reporter_user_id, target_type, target_id, reason_code, details)
     VALUES ($1, $2::report_target_type, $3, $4::report_reason_code, $5)
     RETURNING id, target_type, target_id, reason_code, status, created_at`,
    [
      reporterId,
      input.target_type,
      input.target_id,
      input.reason_code,
      input.details ?? null,
    ]
  );
  const row = res.rows[0];
  return {
    id: row.id,
    target_type: row.target_type,
    target_id: row.target_id,
    reason_code: row.reason_code,
    status: row.status,
    created_at: row.created_at.toISOString(),
  };
}
