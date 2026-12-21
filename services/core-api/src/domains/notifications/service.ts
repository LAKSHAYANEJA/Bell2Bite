import type {
  NotificationCategory,
  NotificationItem,
  NotificationsListResponse,
} from '@bell2bite/contracts';
import type { DbHandle } from '../../db.js';
import { liveSyncBus } from './bus.js';

interface NotificationRow {
  id: string;
  recipient_user_id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: Date;
}

function mapNotification(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    recipient_user_id: row.recipient_user_id,
    category: row.category,
    title: row.title,
    body: row.body,
    payload: row.payload ?? {},
    is_read: row.is_read,
    created_at: row.created_at.toISOString(),
  };
}

export async function createNotification(
  db: DbHandle,
  params: {
    recipientUserId: string;
    category: NotificationCategory;
    title: string;
    body: string;
    payload?: Record<string, unknown>;
    sseEvent?: string;
  }
): Promise<NotificationItem | null> {
  try {
    const res = await db.query<NotificationRow>(
      `INSERT INTO notifications (recipient_user_id, category, title, body, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING *`,
      [
        params.recipientUserId,
        params.category,
        params.title,
        params.body,
        JSON.stringify(params.payload ?? {}),
      ]
    );
    const mapped = mapNotification(res.rows[0]);
    liveSyncBus.emitToUser(params.recipientUserId, params.sseEvent ?? 'notification', mapped);
    liveSyncBus.recordNotificationMetric(params.category);
    return mapped;
  } catch {
    return null;
  }
}

export async function notifyCollegeUsers(
  db: DbHandle,
  params: {
    collegeId?: string | null;
    collegeName?: string | null;
    excludeUserId?: string;
    category: NotificationCategory;
    title: string;
    body: string;
    payload?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    const usersRes = await db.query<{ id: string }>(
      `SELECT id FROM users
       WHERE status = 'active'
         AND is_demo = false
         AND role = 'student'
         AND (
           ($1::uuid IS NOT NULL AND primary_college_id = $1::uuid)
           OR ($1::uuid IS NOT NULL AND selected_locations::text ILIKE '%' || $1::text || '%')
           OR ($2::text IS NOT NULL AND lower(coalesce(campus_name, '')) = lower($2))
         )
       LIMIT 150`,
      [params.collegeId ?? null, params.collegeName ?? null]
    );

    for (const u of usersRes.rows) {
      if (params.excludeUserId && u.id === params.excludeUserId) continue;
      await createNotification(db, {
        recipientUserId: u.id,
        category: params.category,
        title: params.title,
        body: params.body,
        payload: params.payload,
      });
    }

    if (params.collegeId) {
      liveSyncBus.emitToCollege(params.collegeId, 'campus_sync', {
        category: params.category,
        ...(params.payload ?? {}),
      });
    }
  } catch {
    // non-fatal notification fan-out
  }
}

export async function listUserNotifications(
  db: DbHandle,
  userId: string
): Promise<NotificationsListResponse> {
  try {
    const [listRes, countRes] = await Promise.all([
      db.query<NotificationRow>(
        `SELECT * FROM notifications
         WHERE recipient_user_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [userId]
      ),
      db.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM notifications WHERE recipient_user_id = $1 AND is_read = false`,
        [userId]
      ),
    ]);

    return {
      items: listRes.rows.map(mapNotification),
      unread_count: countRes.rows[0]?.cnt ?? 0,
    };
  } catch {
    return { items: [], unread_count: 0 };
  }
}

export async function markNotificationRead(
  db: DbHandle,
  userId: string,
  notificationId: string
): Promise<{ ok: boolean }> {
  await db.query(
    `UPDATE notifications SET is_read = true WHERE id = $1 AND recipient_user_id = $2`,
    [notificationId, userId]
  );
  liveSyncBus.emitToUser(userId, 'notifications_updated', { id: notificationId });
  return { ok: true };
}

export async function markAllNotificationsRead(
  db: DbHandle,
  userId: string
): Promise<{ ok: boolean }> {
  await db.query(
    `UPDATE notifications SET is_read = true WHERE recipient_user_id = $1 AND is_read = false`,
    [userId]
  );
  liveSyncBus.emitToUser(userId, 'notifications_updated', { all: true });
  return { ok: true };
}
