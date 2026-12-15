-- ============================================================================
-- BELL2BITE Core Platform Schema (Migration 001)
-- Owner: Person 1 (Platform & Product Engineering)
-- Durable transactional state for BELL2BITE, AFTERCLASS, and CRAVEGRAPH.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Enums (explicit, version-controlled)
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('student', 'partner_viewer', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE budget_band AS ENUM ('under_100', '100_200', '200_350', '350_plus');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE weekday_enum AS ENUM ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE open_table_status AS ENUM ('open', 'full', 'cancelled', 'expired', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE open_table_visibility AS ENUM ('campus_opt_in', 'invite_only');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE join_request_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_target_type AS ENUM ('open_table', 'user', 'join_request');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_reason_code AS ENUM (
    'harassment',
    'spam',
    'unsafe_meetup',
    'misleading_info',
    'privacy_violation',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_status AS ENUM ('submitted', 'reviewing', 'resolved', 'dismissed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE interaction_event_type AS ENUM (
    'recommendation_viewed',
    'restaurant_clicked',
    'filter_applied',
    'open_table_created',
    'join_request_created',
    'join_request_accepted',
    'dining_intent_completed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE time_bucket_enum AS ENUM (
    'breakfast_08_10',
    'midday_10_12',
    'lunch_12_14',
    'afternoon_14_16',
    'evening_16_19',
    'dinner_19_22',
    'late_22_00'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE data_source_type AS ENUM ('consented_telemetry', 'synthetic_demo', 'campus_survey');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE aggregate_freshness AS ENUM ('recent_aggregate', 'stale_aggregate', 'synthetic_fixture');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- Users, Preferences & Auditable Consent
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  campus_zone_id TEXT,
  role user_role NOT NULL DEFAULT 'student',
  status user_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cuisine_preferences TEXT[] NOT NULL DEFAULT '{}',
  budget_band budget_band NOT NULL DEFAULT '100_200',
  max_budget_minor INTEGER CHECK (max_budget_minor IS NULL OR max_budget_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
  default_safety_buffer_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (default_safety_buffer_minutes BETWEEN 5 AND 60),
  default_min_window_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (default_min_window_minutes BETWEEN 10 AND 120),
  analytics_consent BOOLEAN NOT NULL DEFAULT false,
  analytics_consent_updated_at TIMESTAMPTZ,
  social_visibility_opt_in BOOLEAN NOT NULL DEFAULT false,
  ai_assist_consent BOOLEAN NOT NULL DEFAULT false,
  consent_version TEXT NOT NULL DEFAULT 'v1',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS consent_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('analytics_consent', 'social_visibility_opt_in', 'ai_assist_consent')),
  granted BOOLEAN NOT NULL,
  consent_version TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consent_audit_user ON consent_audit_log (user_id, recorded_at DESC);

-- ----------------------------------------------------------------------------
-- BELL2BITE: Private Weekly Timetable & Recurring Class Slots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_timetables (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  safety_buffer_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (safety_buffer_minutes BETWEEN 5 AND 60),
  min_window_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (min_window_minutes BETWEEN 10 AND 120),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS timetable_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekday weekday_enum NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  course_code TEXT CHECK (course_code IS NULL OR char_length(course_code) <= 24),
  campus_zone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_timetable_slot_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_timetable_slots_lookup
  ON timetable_slots (user_id, weekday, start_time)
  WHERE is_active = true;

-- ----------------------------------------------------------------------------
-- AFTERCLASS: Open Tables, Join Requests & Moderation
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS open_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 100),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  area_id TEXT NOT NULL,
  area_label TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  budget_band budget_band NOT NULL,
  capacity SMALLINT NOT NULL CHECK (capacity BETWEEN 2 AND 12),
  accepted_guest_count SMALLINT NOT NULL DEFAULT 0,
  visibility open_table_visibility NOT NULL DEFAULT 'campus_opt_in',
  house_rules TEXT CHECK (house_rules IS NULL OR char_length(house_rules) <= 280),
  venue_note TEXT CHECK (venue_note IS NULL OR char_length(venue_note) <= 280),
  status open_table_status NOT NULL DEFAULT 'open',
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_open_table_capacity CHECK (accepted_guest_count >= 0 AND accepted_guest_count < capacity),
  CONSTRAINT chk_open_table_end_order CHECK (end_at IS NULL OR end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_open_tables_discovery
  ON open_tables (status, start_at, id, area_id, cuisine, budget_band);

CREATE INDEX IF NOT EXISTS idx_open_tables_expiry
  ON open_tables (expires_at)
  WHERE status IN ('open', 'full');

CREATE TABLE IF NOT EXISTS join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  open_table_id UUID NOT NULL REFERENCES open_tables(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status join_request_status NOT NULL DEFAULT 'pending',
  note TEXT CHECK (note IS NULL OR char_length(note) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by UUID REFERENCES users(id),
  CONSTRAINT uq_join_request_table_requester UNIQUE (open_table_id, requester_id)
);

CREATE INDEX IF NOT EXISTS idx_join_requests_table_status
  ON join_requests (open_table_id, status);

CREATE INDEX IF NOT EXISTS idx_join_requests_requester
  ON join_requests (requester_id, status);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_user_id, blocked_user_id),
  CONSTRAINT chk_no_self_block CHECK (blocker_user_id <> blocked_user_id)
);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type report_target_type NOT NULL,
  target_id UUID NOT NULL,
  reason_code report_reason_code NOT NULL,
  details TEXT CHECK (details IS NULL OR char_length(details) <= 500),
  status report_status NOT NULL DEFAULT 'submitted',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_abuse_reports_target ON abuse_reports (target_type, target_id);

-- ----------------------------------------------------------------------------
-- CRAVEGRAPH: Privacy-Safe Event Capture & Cohort-Protected Aggregates
-- Note: Intentionally NO user_id, auth_subject, raw GPS, raw text, or timetable ID.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS food_interaction_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type interaction_event_type NOT NULL,
  coarse_area TEXT NOT NULL,
  time_bucket time_bucket_enum NOT NULL,
  event_date DATE NOT NULL,
  cuisine TEXT NOT NULL DEFAULT 'unspecified',
  budget_band budget_band NOT NULL DEFAULT '100_200',
  actor_bucket_hash TEXT NOT NULL,
  consent_scope TEXT NOT NULL CHECK (consent_scope IN ('analytics_v1', 'synthetic_demo')),
  is_synthetic BOOLEAN NOT NULL DEFAULT false,
  source data_source_type NOT NULL DEFAULT 'consented_telemetry',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_food_events_agg
  ON food_interaction_events (event_date, coarse_area, time_bucket, cuisine, budget_band, source);

CREATE INDEX IF NOT EXISTS idx_food_events_expiry
  ON food_interaction_events (expires_at);

CREATE TABLE IF NOT EXISTS demand_aggregates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  cohort_key TEXT NOT NULL,
  coarse_area TEXT NOT NULL,
  area_label TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  time_bucket time_bucket_enum NOT NULL,
  budget_band budget_band NOT NULL,
  raw_event_count INTEGER NOT NULL CHECK (raw_event_count >= 0),
  distinct_actor_count INTEGER NOT NULL CHECK (distinct_actor_count >= 0),
  count_band TEXT NOT NULL CHECK (count_band IN ('suppressed', '10-24', '25-49', '50-99', '100+')),
  cohort_size_band TEXT NOT NULL CHECK (cohort_size_band IN ('suppressed', '10-24', '25-49', '50-99', '100+')),
  is_suppressed BOOLEAN NOT NULL,
  source data_source_type NOT NULL,
  source_version TEXT NOT NULL,
  is_synthetic BOOLEAN NOT NULL DEFAULT false,
  freshness aggregate_freshness NOT NULL,
  limitations TEXT NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_demand_aggregate_cell UNIQUE (period, cohort_key, coarse_area, cuisine, time_bucket, budget_band, source)
);

CREATE INDEX IF NOT EXISTS idx_demand_aggregates_query
  ON demand_aggregates (period, is_suppressed, coarse_area, cuisine, budget_band, time_bucket);

CREATE TABLE IF NOT EXISTS aggregation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period TEXT NOT NULL,
  min_cohort_threshold INTEGER NOT NULL,
  visible_buckets INTEGER NOT NULL,
  suppressed_buckets INTEGER NOT NULL,
  expired_events_purged INTEGER NOT NULL DEFAULT 0,
  expired_tables_marked INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Transactional Outbox (lightweight async event durability without Kafka)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS domain_outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type TEXT NOT NULL,
  aggregate_id UUID NOT NULL,
  event_name TEXT NOT NULL,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_domain_outbox_unpublished
  ON domain_outbox_events (created_at)
  WHERE published_at IS NULL;
