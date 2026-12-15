# Data Dictionary — BELL2BITE PostgreSQL & Analytics Model

**Owner:** Person 1  
**Database Engine:** PostgreSQL 16/18 (`pgcrypto` for `gen_random_uuid()`)  
**Cache Engine:** Redis 7 (cache-aside, rate limiting, ephemeral circuit state; **never** sole store for transactional state)

---

## 1. Core Domain Entities

### 1.1 `users` (`User`)
Minimised identity record. Phone numbers and raw email addresses are intentionally omitted from MVP public views.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK`, default `gen_random_uuid()` | Stable internal user ID |
| `auth_subject` | `TEXT` | `NOT NULL UNIQUE` | OIDC/demo auth subject; never serialized to public APIs |
| `display_name` | `TEXT` | `NOT NULL`, len 2..60 | First name + initial (e.g., `Maya K.`) |
| `campus_zone_id` | `TEXT` | Nullable | Coarse campus home zone (e.g., `north_quad`) |
| `role` | `user_role` | `NOT NULL DEFAULT 'student'` | `student`, `partner_viewer`, `admin` |
| `status` | `user_status` | `NOT NULL DEFAULT 'active'` | `active`, `suspended`, `deleted` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Last update timestamp |

### 1.2 `user_preferences` (`UserPreference`)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | `PK`, FK -> `users(id)` | 1:1 with `users` |
| `cuisine_preferences` | `TEXT[]` | `NOT NULL DEFAULT '{}'` | Normalized lowercase cuisine slugs |
| `budget_band` | `budget_band` | `NOT NULL DEFAULT '100_200'` | `under_100`, `100_200`, `200_350`, `350_plus` |
| `max_budget_minor` | `INTEGER` | `CHECK (>= 0)` | Optional ceiling in INR paise |
| `currency` | `CHAR(3)` | `NOT NULL DEFAULT 'INR'` | ISO-4217 currency code |
| `dietary_preferences` | `TEXT[]` | `NOT NULL DEFAULT '{}'` | Treated privately; never exposed in Open Table public feeds |
| `default_safety_buffer_minutes` | `SMALLINT` | `CHECK (5..60)`, default `15` | Conservative pre-class buffer |
| `default_min_window_minutes` | `SMALLINT` | `CHECK (10..120)`, default `15` | Minimum viable meal window |
| `analytics_consent` | `BOOLEAN` | `NOT NULL DEFAULT false` | Explicit opt-in for CRAVEGRAPH event capture |
| `social_visibility_opt_in` | `BOOLEAN` | `NOT NULL DEFAULT false` | Opt-in for AFTERCLASS |
| `ai_assist_consent` | `BOOLEAN` | `NOT NULL DEFAULT false` | Opt-in for optional LLM filter assistance |
| `consent_version` | `TEXT` | `NOT NULL DEFAULT 'v1'` | Policy version |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Last preference/consent change |

### 1.3 `user_timetables` & `timetable_slots` (`TimetableSlot`)
Private by default. Never exposed to other students or CRAVEGRAPH.

- `user_timetables`: `user_id (PK)`, `timezone (TEXT, default 'Asia/Kolkata')`, `safety_buffer_minutes (SMALLINT)`, `min_window_minutes (SMALLINT)`, `version (INTEGER, default 1)`, `updated_at (TIMESTAMPTZ)`.
- `timetable_slots`:
  - `id (UUID PK)`
  - `user_id (UUID FK -> users)`
  - `weekday (weekday_enum)`: `mon | tue | wed | thu | fri | sat | sun`
  - `start_time (TIME NOT NULL)`, `end_time (TIME NOT NULL)` with `CHECK (end_time > start_time)`
  - `label (TEXT NOT NULL)` (e.g., `CS201 Algorithms`)
  - `course_code (TEXT)`
  - `campus_zone (TEXT)`
  - `is_active (BOOLEAN NOT NULL DEFAULT true)`

### 1.4 `MealWindow` (Derived)
Computed deterministically on request (and cached short-term in Redis keyed by `(user_id, timetable_version, date, buffer)`). Not persisted as ground truth.

### 1.5 `open_tables` (`OpenTable`) & `join_requests` (`JoinRequest`)
- `open_tables`:
  - `id (UUID PK)`, `host_user_id (UUID FK -> users)`
  - `title (TEXT NOT NULL)`, `start_at (TIMESTAMPTZ NOT NULL)`, `end_at (TIMESTAMPTZ)`, `expires_at (TIMESTAMPTZ NOT NULL)`
  - `area_id (TEXT NOT NULL)`, `area_label (TEXT NOT NULL)`, `cuisine (TEXT NOT NULL)`, `budget_band (budget_band NOT NULL)`
  - `capacity (SMALLINT CHECK (capacity BETWEEN 2 AND 12))` — total seats **including host**
  - `accepted_guest_count (SMALLINT NOT NULL DEFAULT 0 CHECK (accepted_guest_count >= 0 AND accepted_guest_count < capacity))`
  - `visibility (open_table_visibility)`: `campus_opt_in | invite_only`
  - `house_rules (TEXT)`, `venue_note (TEXT)` (private until accepted)
  - `status (open_table_status)`: `open | full | cancelled | expired | completed`
- `join_requests`:
  - `id (UUID PK)`, `open_table_id (UUID FK)`, `requester_id (UUID FK)`
  - `status (join_request_status)`: `pending | accepted | declined | cancelled | expired`
  - `note (TEXT)`, `created_at (TIMESTAMPTZ)`, `decided_at (TIMESTAMPTZ)`, `decided_by (UUID FK)`
  - `UNIQUE (open_table_id, requester_id)`

### 1.6 Moderation: `user_blocks` & `abuse_reports`
- `user_blocks`: `(blocker_user_id, blocked_user_id)` PK, `CHECK (blocker <> blocked)`
- `abuse_reports`: `id`, `reporter_user_id`, `target_type (open_table|user|join_request)`, `target_id`, `reason_code`, `details`, `status`, `created_at`

### 1.7 `food_interaction_events` & `demand_aggregates` (CRAVEGRAPH)
- `food_interaction_events`:
  - `event_id (UUID PK)`
  - `event_type (interaction_event_type)`
  - `coarse_area (TEXT NOT NULL)` — campus zone slug, **never exact GPS**
  - `time_bucket (time_bucket_enum NOT NULL)` — `breakfast_08_10`, `midday_10_12`, `lunch_12_14`, `afternoon_14_16`, `evening_16_19`, `dinner_19_22`, `late_22_00`
  - `event_date (DATE NOT NULL)`
  - `cuisine (TEXT NOT NULL DEFAULT 'unspecified')`
  - `budget_band (budget_band)`
  - `actor_bucket_hash (TEXT NOT NULL)` — daily/period HMAC-SHA256 hash using server secret salt (`CRAVEGRAPH_AGGREGATION_SALT`) to count distinct actors for k-anonymity without storing `user_id` or enabling cross-period tracking
  - `consent_scope (TEXT NOT NULL)` (`analytics_v1` or `synthetic_demo`)
  - `is_synthetic (BOOLEAN NOT NULL DEFAULT false)`
  - `source (data_source_type NOT NULL)`
  - `expires_at (TIMESTAMPTZ NOT NULL)` — automatic retention expiry (default 30 days)
- `demand_aggregates`:
  - `id (UUID PK)`, `period`, `period_start`, `period_end`, `cohort_key`, `coarse_area`, `cuisine`, `time_bucket`, `budget_band`
  - Internal counts: `raw_event_count`, `distinct_actor_count` (never returned in API responses)
  - Public fields: `count_band` (`suppressed | 10-24 | 25-49 | 50-99 | 100+`), `is_suppressed`, `source`, `source_version`, `is_synthetic`, `freshness`, `computed_at`

---

## 2. Enums Reference

- `budget_band`: `under_100`, `100_200`, `200_350`, `350_plus`
- `weekday_enum`: `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`
- `open_table_status`: `open`, `full`, `cancelled`, `expired`, `completed`
- `open_table_visibility`: `campus_opt_in`, `invite_only`
- `join_request_status`: `pending`, `accepted`, `declined`, `cancelled`, `expired`
- `interaction_event_type`: `recommendation_viewed`, `restaurant_clicked`, `filter_applied`, `open_table_created`, `join_request_created`, `join_request_accepted`, `dining_intent_completed`
- `time_bucket_enum`: `breakfast_08_10`, `midday_10_12`, `lunch_12_14`, `afternoon_14_16`, `evening_16_19`, `dinner_19_22`, `late_22_00`
- `data_source_type`: `consented_telemetry`, `synthetic_demo`, `campus_survey`
