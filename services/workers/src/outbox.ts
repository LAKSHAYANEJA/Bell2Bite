import type { WorkerConfig } from './config.js';
import type { WorkerDbHandle } from './db.js';
import type { PubSubPublisher } from './pubsub.js';

export interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_name: string;
  payload: Record<string, unknown>;
  publish_attempts: number;
  created_at: Date | string;
}

export interface PublishOutboxResult {
  attempted: number;
  published: number;
  failed: number;
  mode: 'dry_run' | 'gcp';
  message_ids: string[];
  error?: string;
}

export interface OutboxMetrics {
  unpublished_count: number;
  failed_count: number;
  oldest_unpublished_age_seconds: number;
}

/**
 * Claims unpublished transactional outbox events inside PostgreSQL, publishes minimal
 * versioned event payloads to Pub/Sub, and records publish outcomes without losing backlog rows.
 */
export async function publishPendingOutboxEvents(
  db: WorkerDbHandle,
  publisher: PubSubPublisher,
  config: Pick<WorkerConfig, 'OUTBOX_BATCH_SIZE' | 'OUTBOX_MAX_ATTEMPTS'>
): Promise<PublishOutboxResult> {
  return db.withTransaction(async (client) => {
    const selected = await client.query<OutboxRow>(
      `
      SELECT id, aggregate_type, aggregate_id, event_name, payload, publish_attempts, created_at
      FROM domain_outbox_events
      WHERE published_at IS NULL
        AND publish_attempts < $1
      ORDER BY created_at ASC
      LIMIT $2
      FOR UPDATE SKIP LOCKED
      `,
      [config.OUTBOX_MAX_ATTEMPTS, config.OUTBOX_BATCH_SIZE]
    );

    if (selected.rows.length === 0) {
      return {
        attempted: 0,
        published: 0,
        failed: 0,
        mode: publisher.mode,
        message_ids: [],
      };
    }

    const outbound = selected.rows.map((row) => ({
      data: {
        schema_version: '1.0',
        outbox_event_id: row.id,
        aggregate_type: row.aggregate_type,
        aggregate_id: row.aggregate_id,
        event_name: row.event_name,
        payload: row.payload ?? {},
        occurred_at:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
      },
      attributes: {
        event_name: row.event_name,
        aggregate_type: row.aggregate_type,
        schema_version: '1.0',
      },
    }));

    try {
      const messageIds = await publisher.publish(outbound);
      for (let i = 0; i < selected.rows.length; i += 1) {
        const row = selected.rows[i];
        const msgId = messageIds[i] ?? null;
        await client.query(
          `
          UPDATE domain_outbox_events
          SET published_at = now(),
              publish_attempts = publish_attempts + 1,
              last_attempt_at = now(),
              pubsub_message_id = $2,
              last_publish_error = NULL
          WHERE id = $1
          `,
          [row.id, msgId]
        );
      }

      return {
        attempted: selected.rows.length,
        published: selected.rows.length,
        failed: 0,
        mode: publisher.mode,
        message_ids: messageIds,
      };
    } catch (err) {
      const reason =
        err instanceof Error ? err.message.slice(0, 500) : 'Unknown Pub/Sub publish failure';
      const ids = selected.rows.map((r) => r.id);
      await client.query(
        `
        UPDATE domain_outbox_events
        SET publish_attempts = publish_attempts + 1,
            last_attempt_at = now(),
            last_publish_error = $2
        WHERE id = ANY($1::uuid[])
        `,
        [ids, reason]
      );

      return {
        attempted: selected.rows.length,
        published: 0,
        failed: selected.rows.length,
        mode: publisher.mode,
        message_ids: [],
        error: reason,
      };
    }
  });
}

export async function getOutboxMetrics(db: WorkerDbHandle): Promise<OutboxMetrics> {
  const res = await db.query<{
    unpublished_count: number;
    failed_count: number;
    oldest_age_seconds: number | null;
  }>(`
    SELECT
      COUNT(*) FILTER (WHERE published_at IS NULL)::int AS unpublished_count,
      COUNT(*) FILTER (WHERE published_at IS NULL AND publish_attempts > 0)::int AS failed_count,
      COALESCE(
        EXTRACT(EPOCH FROM (now() - MIN(created_at) FILTER (WHERE published_at IS NULL)))::int,
        0
      ) AS oldest_age_seconds
    FROM domain_outbox_events
  `);

  const row = res.rows[0];
  return {
    unpublished_count: row?.unpublished_count ?? 0,
    failed_count: row?.failed_count ?? 0,
    oldest_unpublished_age_seconds: row?.oldest_age_seconds ?? 0,
  };
}
