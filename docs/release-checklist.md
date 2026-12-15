# Release Readiness Checklist — Person 1 Gates

**Target Release:** Complete Integrated 3-Module MVP (BELL2BITE + AFTERCLASS + CRAVEGRAPH)

---

## 1. Contract & Ownership Gates
- [x] Ownership boundaries recorded in `README.md` and directory READMEs (`apps/web`, `services/intelligence`, `integrations/swiggy-mcp`).
- [x] Canonical Zod contracts, Python Pydantic v2 models, OpenAPI 3.1 specs, JSON fixtures, and mock server committed in `packages/contracts/` and `fixtures/`.
- [x] Shared JSON examples validated identically in TS and Python schemas.

## 2. Database & Infrastructure Gates
- [x] Versioned SQL migrations run cleanly on a fresh database (`npm run db:migrate`).
- [x] Reproducible seed & demo reset scripts (`npm run db:seed`, `npm run db:reset`).
- [x] No critical transactional state stored only in Redis.
- [x] Docker Compose + `.env.example` + `/health` + `/ready` + `/metrics` configured.
- [x] No `.env`, tokens, private keys, student records, or unredacted logs in git.

## 3. Domain & Safety Gates (Zero P0/P1 Defects)
- [x] Meal-window engine handles overlapping classes, back-to-back slots, short gaps below buffer, IANA timezones/DST, and missing/empty timetables.
- [x] Open Table capacity enforced transactionally with `SELECT ... FOR UPDATE` + DB constraints (concurrent accept cannot exceed capacity).
- [x] Host-only accept/decline/cancel permissions enforced server-side.
- [x] Blocklist and abuse reporting enforced; private fields (`venue_note`, `auth_subject`, timetable slots) never leak in public discovery responses.
- [x] `analytics_consent` revocation immediately prevents subsequent `food_interaction_events` capture.
- [x] CRAVEGRAPH suppresses cohorts with `< 10` distinct actors or `< 10` events and marks synthetic data honestly.
- [x] FastAPI / MCP failures degrade cleanly via bounded deadlines & circuit breaker without taking down timetable or Open Tables.

## 4. Test & Benchmark Gates
- [x] Contract validation tests pass (`npm run test:contracts` — 4/4 passed).
- [x] Unit tests pass (`npm run test:unit` — 15/15 passed across timetable, Open Table state machine, CRAVEGRAPH privacy, auth & fallback).
- [x] Real PostgreSQL + Redis integration & privacy tests pass (`npm run test:integration` — 6/6 passed; `npm run test:privacy` — 3/3 passed).
- [x] Core API E2E journey tests pass (`npm run test:e2e` — 2/2 suites passed, live HTTP + Mock Server).
- [x] k6 load tests executed against PostgreSQL 18 + Redis + Fastify Core API:
  - Unit benchmark (`calculateMealWindows`, `1,000` runs, 12 slots): `p50 = 0.2269 ms`, `p95 = 0.5439 ms`, `p99 = 0.9280 ms` (target `< 50 ms`).
  - Smoke (`10` VUs, `1,817` requests, `177.88 req/s`, `0.00%` error): `cached_core_read_ms p95 = 11.57 ms`, `timetable_calc_ms p95 = 12.73 ms`, `open_table_discovery_ms p95 = 14.00 ms`.
  - Normal (`100` VUs, `16,409` requests, `1,070.78 req/s`, `0.00%` error): `cached_core_read_ms p95 = 76.24 ms`, `open_table_discovery_ms p95 = 76.30 ms`, `timetable_calc_ms HTTP p95 = 101.51 ms`.
  - Stress (`0->100->500->0` VUs, `54,805` requests, `1,560.12 req/s`, `0.00%` error): `cached_core_read_ms p95 = 192.67 ms`, `open_table_discovery_ms p95 = 184.64 ms`, `timetable_calc_ms HTTP p95 = 219.03 ms`, DB pool waiting = `0`.
