-- ============================================================================
-- BELL2BITE — Migration 002: Transactional Outbox Tracking & Pub/Sub Worker Idempotency
-- Backward-compatible additive migration for Cloud Pub/Sub & Cloud Run workers.
-- ============================================================================

ALTER TABLE domain_outbox_events
  ADD COLUMN IF NOT EXISTS publish_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_publish_error TEXT,
  ADD COLUMN IF NOT EXISTS pubsub_message_id TEXT,
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_domain_outbox_published_at
  ON domain_outbox_events (published_at)
  WHERE published_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS processed_pubsub_events (
  message_id TEXT PRIMARY KEY,
  subscription TEXT NOT NULL DEFAULT 'bell2bite-workers',
  outbox_event_id UUID,
  event_name TEXT NOT NULL,
  aggregate_type TEXT,
  aggregate_id UUID,
  status TEXT NOT NULL DEFAULT 'processed',
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_processed_pubsub_outbox_event
  ON processed_pubsub_events (outbox_event_id)
  WHERE outbox_event_id IS NOT NULL;
