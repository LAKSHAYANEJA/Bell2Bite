# Architecture & Product Decisions Log

Record every material architectural, schema, contract, or scope decision with date, decision, rationale, and trade-off.

---

## ADR-001: Modular Monolith Core API + Separate FastAPI Intelligence Service
- **Date:** 2026-12-15
- **Owner:** Person 1 & Person 2
- **Decision:** Run `services/core-api` (Fastify + TypeScript) as a modular monolith owning PostgreSQL, Redis, auth, timetable math, AFTERCLASS state machine, and CRAVEGRAPH data/aggregates, alongside a separate `services/intelligence` (Python + FastAPI) owned by Person 2.
- **Reason:** Matches the 7-day two-person execution capacity while keeping clear domain boundaries and independent deployment.
- **Trade-off:** Avoids microservices/Kafka/Kubernetes complexity; if scale grows post-MVP, CRAVEGRAPH aggregation can move out of the process via the existing `domain_outbox_events` / job boundary.

## ADR-002: Integer Minor Currency Units (`INR` Paise) + Enum Budget Bands
- **Date:** 2026-12-15
- **Owner:** Person 1 (Joint Contract Review)
- **Decision:** Store exact monetary budgets/prices as integer minor units (`INR` paise, e.g., `15000` = ₹150.00) and standardize filter bands to `under_100`, `100_200`, `200_350`, `350_plus`.
- **Reason:** Prevents floating-point rounding drift and satisfies Contract Rule 6.4 ("never mix decimal and minor units").
- **Trade-off:** Frontend formats paise to ₹ display strings; both TypeScript and Python contracts enforce integer validation.

## ADR-003: Atomic Row Locking (`SELECT ... FOR UPDATE`) for Open Table Capacity
- **Date:** 2026-12-15
- **Owner:** Person 1
- **Decision:** Enforce Open Table seat capacity inside a PostgreSQL transaction using `SELECT ... FOR UPDATE` on `open_tables` before accepting a `JoinRequest`, plus a DB check constraint `accepted_guest_count < capacity`.
- **Reason:** Redis alone cannot guarantee durable capacity under concurrent host approvals; double-layered transaction lock + DB constraint prevents overbooking even under race conditions.
- **Trade-off:** Slight serialization on simultaneous host approvals for the same table (negligible at table capacity 2–12).

## ADR-004: Ephemeral Period-Salted `actor_bucket_hash` for Cohort Suppression
- **Date:** 2026-12-15
- **Owner:** Person 1 (Privacy Review)
- **Decision:** Compute an HMAC-SHA256 hash (`actor_bucket_hash`) scoped to `(event_date, CRAVEGRAPH_AGGREGATION_SALT, user_id)` during consented event ingestion instead of storing `user_id` on `food_interaction_events`.
- **Reason:** Allows enforcing `distinct_actor_count >= 10` (so 1 user clicking 10 times cannot breach cohort privacy) without storing any user identifier or enabling longitudinal tracking across days.
- **Trade-off:** Cross-day unique actor deduplication is approximate across periods; acceptable for daily/weekly campus demand bands.

## ADR-005: Bounded Circuit-Breaker Client for Person 2 FastAPI & MCP Boundaries
- **Date:** 2026-12-15
- **Owner:** Person 1
- **Decision:** Core API invokes `POST /v1/recommendations/rank` with an `800ms` timeout and circuit breaker (opens after 5 consecutive failures for `30s`), falling back to deterministic time-window & budget filtering with `fallback_used: true` and separate latency histograms.
- **Reason:** Blueprint requires that AI/MCP timeouts or unavailability never degrade timetable, meal-window, or Open Table reliability.
- **Trade-off:** Fallback recommendations use baseline rule sorting without LLM explanations until Intelligence recovers.

## ADR-006: Shared Contract Parity (Zod + Pydantic v2 + OpenAPI 3.1 + Mock Server)
- **Date:** 2026-12-15
- **Owner:** Person 1
- **Decision:** Author canonical Zod schemas, OpenAPI 3.1 specs, Python Pydantic v2 models, realistic JSON fixtures, and a runnable mock Core API server (`fixtures/mock-server.mjs`) on Day 1.
- **Reason:** Eliminates parallel-development blocking so Person 2 can build Next.js screens and FastAPI immediately without waiting for DB-backed endpoints.
- **Trade-off:** Changes to shared routes/fields require updating schemas, OpenAPI, Pydantic, and fixtures together.

## ADR-007: Unified Mobile Monorepo Integration & EAS Cloud Build Strategy
- **Date:** 2026-12-16
- **Owner:** Mobile & Platform Integration
- **Decision:** Add `apps/mobile` (Expo SDK 58 + Expo Router + React Native + TypeScript), `packages/mobile-ui`, `packages/api-client`, `packages/domain`, and `packages/design-tokens` into the existing `npm` workspaces monorepo, using Expo EAS cloud builds and GitHub Actions (`mobile-ci.yml`) rather than local Android Studio / Xcode emulators.
- **Reason:** Preserves one shared Core API, one PostgreSQL database, and one canonical `@bell2bite/contracts` interface while respecting the developer machine's tight local disk budget.
- **Trade-off:** Offline query snapshots live in non-sensitive `AsyncStorage` (with explicit stale/offline badges) while JWTs stay isolated in `expo-secure-store`; local mobile `node_modules` installation can be skipped locally and executed in cloud CI / EAS until ~1.5 GB local disk space is available.
