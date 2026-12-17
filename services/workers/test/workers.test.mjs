import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorkerConfig } from '../dist/config.js';
import { resolveWorkerPgSslOption } from '../dist/db.js';
import { createPubSubPublisher } from '../dist/pubsub.js';
import { publishPendingOutboxEvents } from '../dist/outbox.js';
import { handlePubSubPush, InvalidPubSubPushError } from '../dist/consumer.js';
import { resolveIsoWeekPeriod } from '../dist/aggregation.js';
import { buildWorkerApp } from '../dist/app.js';

function createMockDb({ outboxRows = [], initialProcessed = [] } = {}) {
  const rows = outboxRows.map((r) => ({ ...r }));
  const processed = new Set(initialProcessed);

  const queryFn = async (text, params = []) => {
    if (text.includes('SELECT id, aggregate_type')) {
      return {
        rowCount: rows.length,
        rows: rows.filter((r) => !r.published_at),
      };
    }
    if (text.includes('SET published_at = now()')) {
      const [id, msgId] = params;
      const target = rows.find((r) => r.id === id);
      if (target) {
        target.published_at = new Date().toISOString();
        target.pubsub_message_id = msgId;
        target.publish_attempts = (target.publish_attempts ?? 0) + 1;
        target.last_publish_error = null;
      }
      return { rowCount: target ? 1 : 0, rows: [] };
    }
    if (text.includes('SET publish_attempts = publish_attempts + 1')) {
      const [ids, reason] = params;
      for (const id of ids) {
        const target = rows.find((r) => r.id === id);
        if (target) {
          target.publish_attempts = (target.publish_attempts ?? 0) + 1;
          target.last_publish_error = reason;
        }
      }
      return { rowCount: ids.length, rows: [] };
    }
    if (text.includes('COUNT(*) FILTER')) {
      const unpublished = rows.filter((r) => !r.published_at);
      return {
        rowCount: 1,
        rows: [
          {
            unpublished_count: unpublished.length,
            failed_count: unpublished.filter((r) => (r.publish_attempts ?? 0) > 0).length,
            oldest_age_seconds: unpublished.length > 0 ? 12 : 0,
          },
        ],
      };
    }
    if (text.includes('INSERT INTO processed_pubsub_events')) {
      const messageId = params[0];
      if (processed.has(messageId)) {
        return { rowCount: 0, rows: [] };
      }
      processed.add(messageId);
      return { rowCount: 1, rows: [{ message_id: messageId }] };
    }
    if (text === 'SELECT 1') {
      return { rowCount: 1, rows: [{ '?column?': 1 }] };
    }
    return { rowCount: 0, rows: [] };
  };

  return {
    rows,
    processed,
    db: {
      pool: {},
      query: queryFn,
      async withTransaction(fn) {
        return fn({ query: queryFn });
      },
      async ping() {
        return true;
      },
      async close() {},
    },
  };
}

describe('Workers Config, Pub/Sub Outbox & Idempotent Push Consumer', () => {
  it('supports Cloud Run PORT fallback, pubsub mode inference, and Neon SSL', () => {
    const localCfg = loadWorkerConfig({ PORT: '8080' });
    assert.equal(localCfg.WORKER_PORT, 8080);
    assert.equal(localCfg.PUBSUB_MODE, 'dry_run');

    const gcpCfg = loadWorkerConfig({
      PORT: '8080',
      GCP_PROJECT_ID: 'bell2bite-staging',
    });
    assert.equal(gcpCfg.PUBSUB_MODE, 'gcp');
    assert.throws(() => loadWorkerConfig({ PUBSUB_MODE: 'gcp' }));
    assert.throws(() => loadWorkerConfig({ CRAVEGRAPH_MIN_COHORT_THRESHOLD: '5' }));

    assert.deepEqual(
      resolveWorkerPgSslOption('postgresql://u:p@ep-test.us-east-2.aws.neon.tech/neondb', 'auto'),
      { rejectUnauthorized: true }
    );
  });

  it('publishes pending outbox events and preserves rows with error metadata on failure', async () => {
    const cfg = loadWorkerConfig({ PUBSUB_MODE: 'dry_run' });
    const mock = createMockDb({
      outboxRows: [
        {
          id: '55555555-5555-4555-8555-555555555501',
          aggregate_type: 'open_table',
          aggregate_id: '33333333-3333-4333-8333-333333333301',
          event_name: 'open_table_created',
          payload: { area_id: 'north_quad' },
          publish_attempts: 0,
          created_at: new Date('2026-12-16T07:00:00Z'),
        },
      ],
    });

    const failingPublisher = {
      mode: 'gcp',
      async publish() {
        throw new Error('Pub/Sub transient 503');
      },
    };
    const failRes = await publishPendingOutboxEvents(mock.db, failingPublisher, cfg);
    assert.equal(failRes.attempted, 1);
    assert.equal(failRes.published, 0);
    assert.equal(failRes.failed, 1);
    assert.equal(mock.rows[0].publish_attempts, 1);
    assert.match(mock.rows[0].last_publish_error, /Pub\/Sub transient 503/);
    assert.equal(mock.rows[0].published_at, undefined);

    const okPublisher = createPubSubPublisher(cfg);
    const okRes = await publishPendingOutboxEvents(mock.db, okPublisher, cfg);
    assert.equal(okRes.published, 1);
    assert.equal(okRes.message_ids[0], 'dryrun_55555555-5555-4555-8555-555555555501');
    assert.equal(mock.rows[0].last_publish_error, null);
    assert.ok(mock.rows[0].published_at);
  });

  it('deduplicates Pub/Sub push deliveries idempotently and rejects malformed messages', async () => {
    const mock = createMockDb();
    const validEnvelope = {
      subscription: 'projects/test/subscriptions/bell2bite-workers-push',
      message: {
        messageId: 'pubsub-msg-001',
        data: Buffer.from(
          JSON.stringify({
            schema_version: '1.0',
            outbox_event_id: '55555555-5555-4555-8555-555555555501',
            aggregate_type: 'open_table',
            aggregate_id: '33333333-3333-4333-8333-333333333301',
            event_name: 'open_table_created',
            payload: { area_id: 'north_quad' },
          }),
          'utf8'
        ).toString('base64'),
      },
    };

    const first = await handlePubSubPush(mock.db, validEnvelope);
    assert.equal(first.status, 'processed');

    const second = await handlePubSubPush(mock.db, validEnvelope);
    assert.equal(second.status, 'duplicate');

    await assert.rejects(
      () =>
        handlePubSubPush(mock.db, {
          message: { messageId: 'bad-1', data: 'not-base64-json!' },
        }),
      InvalidPubSubPushError
    );
  });

  it('enforces WORKER_AUTH_TOKEN on HTTP job & push routes and exposes /ready backlog', async () => {
    const mock = createMockDb({
      outboxRows: [
        {
          id: '55555555-5555-4555-8555-555555555502',
          aggregate_type: 'open_table',
          aggregate_id: '33333333-3333-4333-8333-333333333302',
          event_name: 'open_table_join_requested',
          payload: {},
          publish_attempts: 0,
          created_at: new Date(),
        },
      ],
    });
    const config = loadWorkerConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      WORKER_AUTH_TOKEN: 'secret-worker-token-32-chars-min',
      PUBSUB_MODE: 'dry_run',
    });
    const { app } = await buildWorkerApp({ config, db: mock.db });
    await app.ready();

    try {
      const ready = await app.inject({ method: 'GET', url: '/ready' });
      assert.equal(ready.statusCode, 200);
      assert.equal(ready.json().outbox.unpublished_count, 1);

      const unauth = await app.inject({ method: 'POST', url: '/jobs/publish-outbox' });
      assert.equal(unauth.statusCode, 401);

      const pub = await app.inject({
        method: 'POST',
        url: '/jobs/publish-outbox',
        headers: { authorization: 'Bearer secret-worker-token-32-chars-min' },
      });
      assert.equal(pub.statusCode, 200);
      assert.equal(pub.json().published, 1);

      const badPush = await app.inject({
        method: 'POST',
        url: '/pubsub/push?token=secret-worker-token-32-chars-min',
        payload: { message: { messageId: 'm1', data: 'bad' } },
      });
      assert.equal(badPush.statusCode, 400);
    } finally {
      await app.close();
    }
  });

  it('computes valid ISO week period bounds for aggregation jobs', () => {
    const res = resolveIsoWeekPeriod('Asia/Kolkata', new Date('2026-12-17T06:00:00Z'));
    assert.equal(res.period, '2026-W51');
    assert.equal(res.periodStart, '2026-12-14');
    assert.equal(res.periodEnd, '2026-12-20');
  });
});
