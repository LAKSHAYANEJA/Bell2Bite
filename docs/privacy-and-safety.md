# Privacy, Consent & Social Safety Specification

**Accountable Owners:** Joint Approval (Person 1 & Person 2; either person may block an unsafe release)

---

## 1. Core Privacy Principles

1. **Purpose-Specific, Revocable Consent:**
   - Core features (`BELL2BITE` timetable/meal windows and `AFTERCLASS` Open Tables) work **without** granting analytics consent.
   - `analytics_consent` is explicitly opt-in (`false` by default for new accounts unless granted).
   - Revoking `analytics_consent` via `PATCH /v1/me/consent` takes effect immediately: `POST /v1/events` stops recording events for that user (`{ recorded: false, reason: "analytics_consent_not_granted" }`).
   - All consent changes are recorded with timestamps in `consent_audit_log`.

2. **Minimum Data & No Surveillance Streams:**
   - `food_interaction_events` contains **no** `user_id`, **no** `auth_subject`, **no** `display_name`, **no** `timetable_slot_id`, **no** raw free text, and **no** exact GPS coordinates.
   - Exact timestamps are coarsened to campus `event_date` + `time_bucket` (`breakfast_08_10`, `lunch_12_14`, etc.).
   - Location is coarsened to campus zones (`north_quad`, `south_gate`, `central_canteen`, `hostel_zone`, `engineering_block`).

3. **Small-Cohort Suppression (Threshold = 10):**
   - `CRAVEGRAPH` enforces a dual threshold on every aggregate cell:
     - `distinct_actor_count >= 10` (prevents a single student triggering 10 clicks from revealing a cohort)
     - `raw_event_count >= 10`
   - Any bucket below threshold `10` is marked `is_suppressed = true` and `count_band = 'suppressed'` in storage and **omitted** from `GET /v1/cravegraph/insights` rows (with only aggregate metadata `suppressed_buckets_count` reported, preventing single-bucket reconstruction).
   - Counts are quantized into coarse bands (`10-24`, `25-49`, `50-99`, `100+`) rather than exact user counts.

---

## 2. AFTERCLASS Social Safety Controls

1. **Opt-In Participation:** Creating or joining Open Tables requires explicit participation; a student's class timetable is never shared with Open Table participants or hosts.
2. **Limited Profile Exposure:** Public `GET /v1/open-tables` responses expose only `host_display_name` (e.g., `Maya K.`), coarse `area_id`/`area_label`, `cuisine`, `budget_band`, `start_at`, `capacity`, `remaining_seats`, `visibility`, and `house_rules`.
3. **Gated Venue Details:** Specific meeting details (`venue_note`) and `accepted_participants[]` list are returned **only** to the host and accepted guests (`GET /v1/open-tables/{id}`).
4. **Host Authority & Atomic Capacity:** Only the host can accept/decline `pending` requests or cancel their table. PostgreSQL row-level locking (`FOR UPDATE`) guarantees `accepted_guest_count` never exceeds `capacity - 1`.
5. **Block & Report Primitives:**
   - `POST /v1/moderation/blocks` blocks bidirectional Open Table visibility and prevents join requests between the two users.
   - `POST /v1/moderation/reports` allows reporting abusive tables, users, or join requests with structured reason codes.

---

## 3. Data Retention & Expiry Rules

- **Open Tables:** Automatically transition to `expired` once `expires_at < now()` (default `start_at + 2 hours`), and pending join requests transition to `expired`.
- **Event-Level Analytics (`food_interaction_events`):** Every row receives `expires_at = now() + interval '30 days'`. Scheduled cleanup removes expired raw events while retaining non-identifiable `demand_aggregates`.
- **Logs & Telemetry:** Fastify Pino logger redacts `authorization`, `cookie`, `password`, `token`, and `auth_subject` fields from all logs.

---

## 4. LLM Data Boundary

- Person 2's optional LLM interpretation (`POST /v1/assistant/interpret`) is gated by `ai_assist_consent`.
- Identifiable timetable slots, student names, and social/Open Table participants must **never** be sent to external LLM APIs unless explicitly disclosed and permitted.
- Core API never delegates state mutation, permissions, or Open Table acceptance to an LLM.

---

## 5. Synthetic Data Disclosure

Demo seeds and mock fixtures contain clearly labelled synthetic data (`is_synthetic: true`, `source: "synthetic_demo"`). Synthetic data must never be represented as real campus survey results or live user counts.
