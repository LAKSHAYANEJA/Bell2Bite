# API Contracts — BELL2BITE (Frozen Contract v1.0)

**Version:** `1.0.0`  
**Contract Sources of Truth:**
- TypeScript + Zod schemas: [`packages/contracts/src/`](../packages/contracts/src)
- Python Pydantic v2 schemas: [`packages/contracts/python/bell2bite_contracts/`](../packages/contracts/python/bell2bite_contracts)
- OpenAPI 3.1 specs: [`packages/contracts/openapi/`](../packages/contracts/openapi)
- Canonical JSON fixtures & mock server: [`fixtures/`](../fixtures)

> **Rule:** Neither person modifies a frozen route, enum, field type, or error structure without joint review, a note in `docs/decisions.md`, and updated fixtures.

---

## 1. Global Contract Standards

1. **Versioning:** All functional endpoints live under `/v1/...`. Operational endpoints (`/health`, `/ready`, `/metrics`, `/openapi.json`, `/docs`) are unversioned.
2. **Timestamps:** Strict ISO-8601 strings with explicit UTC `Z` or timezone offset (`+05:30`).
3. **Currency:** All numeric monetary values use **integer minor units (`INR` paise, e.g. `15000` = ₹150.00)** alongside explicit `currency: "INR"`. Filter/classification bands use the `budget_band` enum:
   - `under_100`: ≤ ₹100 (`0`–`10000` paise)
   - `100_200`: ₹101–₹200 (`10001`–`20000` paise)
   - `200_350`: ₹201–₹350 (`20001`–`35000` paise)
   - `350_plus`: > ₹350 (`35001+` paise)
4. **Pagination & Deterministic Ordering:** Every collection endpoint returns `{ items, pagination: { limit, offset, total, has_more }, sort }` with explicit documented ordering.
5. **Request Tracing:** Every response includes `x-request-id`. Errors follow the canonical envelope below.

### Canonical Error Envelope

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Open Table has reached maximum capacity.",
    "request_id": "req_01J...",
    "details": [
      { "field": "capacity", "issue": "table_full" }
    ]
  }
}
```

| HTTP Status | `error.code` | When Returned |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Invalid query/body/params or malformed calendar date |
| `401` | `UNAUTHENTICATED` | Missing, expired, or invalid Bearer JWT |
| `403` | `FORBIDDEN` | Insufficient role, non-host moderation action, or blocked user |
| `404` | `NOT_FOUND` | Unknown user, Open Table, or join request ID |
| `409` | `CONFLICT` | Duplicate join request, table full, invalid state transition, or version conflict |
| `429` | `RATE_LIMITED` | Exceeded Redis/memory rate limit window |
| `503` | `UPSTREAM_UNAVAILABLE` | Readiness probe failure or critical dependency down |
| `504` | `UPSTREAM_TIMEOUT` | Downstream intelligence/provider timeout (where fallback does not apply) |

---

## 2. Person 1 — Core API Endpoints (`http://localhost:4000`)

### Auth (Dev/Demo Convenience Boundary)
- `POST /v1/auth/demo-session` *(only active when `ALLOW_DEMO_AUTH=true`)*
  - Request: `{ "account": "maya" | "arjun" | "rohan" | "canteen_partner" }`
  - Response `200`: `{ "access_token": "<jwt>", "token_type": "Bearer", "expires_in_seconds": 86400, "user": { "id": "...", "display_name": "...", "role": "student" } }`

### User, Preferences & Revocable Consent
- `GET /v1/me`
  - Returns user profile (`id`, `display_name`, `campus_zone_id`, `role`, `status`, `created_at`), `preferences`, and `consent` flags (`analytics_consent`, `social_visibility_opt_in`, `ai_assist_consent`, `consent_version`, `updated_at`). Never returns `auth_subject`, passwords, or secrets.
- `PUT /v1/me/preferences`
  - Updates `cuisine_preferences[]`, `budget_band`, `max_budget_minor`, `dietary_preferences[]`, `default_safety_buffer_minutes`, `default_min_window_minutes`, `campus_zone_id`.
- `PATCH /v1/me/consent`
  - Independently grants or revokes `analytics_consent`, `social_visibility_opt_in`, or `ai_assist_consent` and logs an entry in `consent_audit_log`. Revoking `analytics_consent` immediately stops subsequent event capture in `POST /v1/events`.

### BELL2BITE — Timetable & Meal Windows
- `GET /v1/timetable`
  - Returns `{ user_id, timezone, safety_buffer_minutes, min_window_minutes, timetable_version, updated_at, slots: [...] }`.
- `PUT /v1/timetable`
  - Request: `{ timezone, safety_buffer_minutes?, min_window_minutes?, slots: [{ weekday, start_time, end_time, label, course_code?, campus_zone?, is_active? }] }`
  - Validates `start_time < end_time`, IANA timezone validity, slot bounds, and optional optimistic `expected_version`. Returns canonical saved timetable with incremented `timetable_version`.
- `GET /v1/meal-windows?date=YYYY-MM-DD`
  - Optional query params: `day_start=HH:MM`, `day_end=HH:MM`, `safety_buffer_minutes`.
  - Returns:
    - `date`, `timezone`, `weekday`, `status` (`"calculated" | "free_day" | "no_timetable"`)
    - `calculation_version` (`"1.0"`), `timetable_version`, `cache_hit`, `computed_at`
    - `windows[]`: `{ id, start, end, start_at, end_at, available_minutes, next_class_at, next_class_start_at, next_class_label, safety_buffer_minutes, calculation_version, slot_context }`
    - `short_gaps[]`: excluded breaks below safety buffer or minimum meal duration (`reason`: `"below_safety_buffer" | "too_short_for_meal"`)
- `GET /v1/discovery/restaurants?date=YYYY-MM-DD&window_id=...&cuisine=...&budget_band=...&dietary=...`
  - Core API orchestrates meal-window calculation + calls Person 2's provider adapter boundary (or labelled demo fixtures if offline) + calls Person 2's FastAPI `POST /v1/recommendations/rank` with bounded deadline (`800ms`) and circuit breaker. Always labels `freshness` and `fallback_used`.

### AFTERCLASS — Open Tables, Join Requests & Moderation
- `GET /v1/open-tables`
  - Filters: `date`, `from_at`, `to_at`, `cuisine`, `budget_band`, `area_id`, `radius_km`, `min_seats`, `include_full` (`false` default), `limit` (1–50, default 20), `offset` (default 0).
  - Deterministic sort: `start_at ASC, id ASC`.
  - Privacy-safe projection: excludes `venue_note` (unless requester is host or accepted guest), phone numbers, timetable slots, and blocked users.
- `GET /v1/open-tables/{id}`
  - Returns privacy-safe detail; reveals `venue_note` and `accepted_participants[]` ONLY to host and accepted participants; reveals `join_requests[]` ONLY to host (plus the caller's own request if any).
- `POST /v1/open-tables`
  - Creates host-owned Open Table (`title`, `start_at`, `end_at?`, `area_id`, `cuisine`, `budget_band`, `capacity` [2..12], `visibility`, `house_rules?`, `venue_note?`).
- `POST /v1/open-tables/{id}/cancel`
  - Host cancels table; cascades cancellation to `pending` and `accepted` join requests.
- `POST /v1/open-tables/{id}/requests`
  - Creates `pending` join request. Server enforces: not host, table is `open`, not expired, remaining seats >= 1, no duplicate active/declined conflict, and neither user has blocked the other.
- `PATCH /v1/open-tables/{id}/requests/{requestId}`
  - Request: `{ "decision": "accept" | "decline" | "cancel" }`
  - `accept` / `decline`: Host-only. `accept` uses PostgreSQL row lock (`FOR UPDATE`) to atomically increment seats and transition table `open -> full` when `remaining_seats === 0`.
  - `cancel`: Requester-only. If cancelling an `accepted` request on a `full` non-expired table, frees the seat and transitions `full -> open`.
- `GET /v1/moderation/blocks`, `POST /v1/moderation/blocks`, `DELETE /v1/moderation/blocks/{blockedUserId}`
  - Manage user blocklist (hides Open Tables and blocks join requests symmetrically).
- `POST /v1/moderation/reports`
  - Submit an abuse report against an `open_table`, `user`, or `join_request`.

### CRAVEGRAPH — Consent-Aware Events & Protected Insights
- `POST /v1/events`
  - Ingests `FoodInteractionEvent` (`event_type`, `coarse_area`, `occurred_at?`, `cuisine?`, `budget_band?`).
  - Checks user's server-side `analytics_consent`. If `false`, does **NOT** persist event and returns `202 Accepted` `{ "recorded": false, "reason": "analytics_consent_not_granted" }`.
  - Never accepts raw GPS, raw free text, or timetable IDs. Maps `occurred_at` to coarse `time_bucket`.
- `GET /v1/cravegraph/insights`
  - Filters: `period` (`last_7d`, `2026-W51`, `2026-12-15`, etc.), `cohort_key`, `area_id`, `cuisine`, `budget_band`, `time_bucket`, `include_synthetic` (`true` default in demo), `limit`, `offset`.
  - Returns only cohorts passing minimum cohort threshold (`distinct_actor_count >= 10` and `raw_event_count >= 10`) with coarse `count_band`, `cohort_size_band`, `source`, `source_version`, `is_synthetic`, `freshness`, `computed_at`, `limitations`, and `suppression_summary` (`min_cohort_threshold`, `suppressed_buckets_count`).

---

## 3. Person 2 — Intelligence API Endpoints (`http://localhost:8000`)

Defined in [`packages/contracts/openapi/intelligence-api.openapi.json`](../packages/contracts/openapi/intelligence-api.openapi.json):
- `POST /v1/recommendations/rank`: Takes `meal_window`, `filters`, `candidates[]`, `freshness_context`; returns `ranked_candidates[]` with `score_band`, `reason_codes[]`, `estimated_total_minutes`, `freshness`, `model_version`, `fallback_used`, `generated_at`.
- `POST /v1/assistant/interpret`: Takes `user_text`, `allowed_context`, `allowed_intents[]`; returns `intent`, `structured_filters`, `clarification_needed`, `safe_response`. Cannot mutate transactions.
- `GET /health`: Service health & version without secrets.

---

## 4. Canonical Request, Response & Error Examples (Person 2 Reference)

All examples below match the frozen fixtures in [`fixtures/`](../fixtures) and validate identically against TypeScript Zod and Python Pydantic v2 schemas.

### 4.1 `GET /v1/meal-windows?date=2026-12-15` (`200 OK`)
```json
{
  "date": "2026-12-15",
  "timezone": "Asia/Kolkata",
  "weekday": "tue",
  "status": "calculated",
  "calculation_version": "1.0",
  "timetable_version": 2,
  "cache_hit": false,
  "computed_at": "2026-12-15T07:05:00Z",
  "windows": [
    {
      "id": "win_2026-12-15_1240_1315",
      "start": "12:40",
      "end": "13:15",
      "start_at": "2026-12-15T12:40:00+05:30",
      "end_at": "2026-12-15T13:15:00+05:30",
      "available_minutes": 35,
      "next_class_at": "13:30",
      "next_class_start_at": "2026-12-15T13:30:00+05:30",
      "next_class_label": "MA204 Probability",
      "safety_buffer_minutes": 15,
      "calculation_version": "1.0"
    }
  ],
  "short_gaps": [
    {
      "start": "15:00",
      "end": "15:10",
      "raw_minutes": 10,
      "usable_minutes": 0,
      "next_class_at": "15:10",
      "reason": "below_safety_buffer"
    }
  ]
}
```

### 4.2 `GET /v1/open-tables` (`200 OK`) & `POST /v1/open-tables` (`201 Created`)
Create request:
```json
{
  "title": "Quick Masala Dosa at South Gate",
  "start_at": "2026-12-15T12:45:00+05:30",
  "end_at": "2026-12-15T13:15:00+05:30",
  "area_id": "south_gate",
  "cuisine": "south_indian",
  "budget_band": "under_100",
  "capacity": 4,
  "visibility": "campus_opt_in",
  "house_rules": "Prompt meetup before 13:30 class; split bills cleanly.",
  "venue_note": "Meet at Udupi Corner counter #2 under the green awning."
}
```
Note: `GET /v1/open-tables` omits `venue_note`; `GET /v1/open-tables/{id}` returns `venue_note` and `accepted_participants[]` only to the host and accepted participants.

### 4.3 `POST /v1/events` (`202 Accepted`) & `GET /v1/cravegraph/insights` (`200 OK`)
Consent-revoked response (`202 Accepted`):
```json
{
  "recorded": false,
  "event_id": null,
  "reason": "analytics_consent_not_granted",
  "time_bucket": null,
  "coarse_area": "north_quad"
}
```
Cohort-protected insight response (`200 OK`):
```json
{
  "items": [
    {
      "id": "55555555-5555-4555-8555-555555555501",
      "period": "2026-W51",
      "cohort_key": "south_gate",
      "coarse_area": "south_gate",
      "area_label": "South Gate",
      "cuisine": "south_indian",
      "time_bucket": "lunch_12_14",
      "budget_band": "under_100",
      "count_band": "25-49",
      "cohort_size_band": "10-24",
      "source": "synthetic_demo",
      "source_version": "cravegraph-agg-v1",
      "is_synthetic": true,
      "freshness": "synthetic_fixture",
      "computed_at": "2026-12-15T07:00:00Z",
      "limitations": "Synthetic demo aggregate seeded for MVP demonstration. Cohorts under 10 distinct actors are suppressed."
    }
  ],
  "pagination": { "limit": 20, "offset": 0, "total": 1, "has_more": false },
  "sort": "period_desc_cohort_asc",
  "suppression_summary": {
    "min_cohort_threshold": 10,
    "suppressed_buckets_count": 2,
    "note": "Buckets with fewer than 10 distinct actors or 10 events are suppressed to prevent re-identification. Count is reported at period granularity only (invariant to narrow sub-filters to prevent presence differencing)."
  }
}
```

### 4.4 Canonical Error Examples (`fixtures/errors.json`)
- **400 `VALIDATION_ERROR`**: `{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed.", "request_id": "req_demo_val_001", "details": [{ "field": "end_time", "issue": "end_time must be strictly after start_time" }] } }`
- **401 `UNAUTHENTICATED`**: `{ "error": { "code": "UNAUTHENTICATED", "message": "Missing or invalid Bearer token.", "request_id": "req_demo_auth_001", "details": [] } }`
- **403 `FORBIDDEN`**: `{ "error": { "code": "FORBIDDEN", "message": "Only the Open Table host can accept or decline requests.", "request_id": "req_demo_forb_001", "details": [] } }`
- **404 `NOT_FOUND`**: `{ "error": { "code": "NOT_FOUND", "message": "Open Table not found.", "request_id": "req_demo_404_001", "details": [] } }`
- **409 `CONFLICT`**: `{ "error": { "code": "CONFLICT", "message": "Open Table has reached maximum capacity.", "request_id": "req_demo_409_001", "details": [{ "field": "capacity", "issue": "table_full" }] } }`
- **429 `RATE_LIMITED`**: `{ "error": { "code": "RATE_LIMITED", "message": "Too many requests. Please retry after 60 seconds.", "request_id": "req_demo_429_001", "details": [] } }`
- **504 `UPSTREAM_TIMEOUT`**: `{ "error": { "code": "UPSTREAM_TIMEOUT", "message": "Intelligence service exceeded deadline.", "request_id": "req_demo_504_001", "details": [] } }`
