# Release Readiness Checklist — Person 1 Gates

**Target Release:** Complete Integrated 3-Module MVP (BELL2BITE + AFTERCLASS + CRAVEGRAPH)

---

## 1. Contract & Ownership Gates
- [x] Ownership boundaries recorded in `README.md` and directory READMEs (`apps/web`, `services/intelligence`, `integrations/swiggy-mcp`).
- [x] Canonical Zod contracts, Python Pydantic v2 models, OpenAPI 3.1 specs, JSON fixtures, and mock server committed in `packages/contracts/` and `fixtures/`.
- [x] Shared JSON examples and negative rejections verified in BOTH TypeScript Zod (`npm run test:contracts` — 4/4) AND Python Pydantic v2 (`test_contracts.py` on Python 3.10 + `pydantic 2.14.4` — 3/3).

## 2. Database & Infrastructure Gates
- [x] Versioned SQL migrations run cleanly on a fresh database (`npm run db:migrate`).
- [x] Reproducible seed & demo reset scripts (`npm run db:seed`, `npm run db:reset`).
- [x] No critical transactional state stored only in Redis.
- [x] `docker-compose.yml` validated (`docker compose config -q` exit `0`), `.env.example`, `/health`, `/ready`, `/metrics` configured.
- [ ] **PENDING CLOUD CI RUN (GitHub Actions):** Full `docker compose build`, PostgreSQL/Redis container startup, container migrations/seeds, `/ready`, container restart persistence, and live HTTP checks are configured in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`BELL2BITE Cloud Verification`) so Docker Desktop stays closed locally; awaiting push/Actions run completion.
- [x] No `.env`, tokens, private keys, student records, or unredacted logs in git.

## 3. Domain & Safety Gates (Zero P0/P1 Defects)
- [x] Meal-window engine handles overlapping classes, back-to-back slots, short gaps below buffer, IANA timezones/DST, and missing/empty timetables.
- [x] Open Table capacity enforced transactionally with `SELECT ... FOR UPDATE` + DB constraints (2-way and 10-way concurrent accepts strictly prevent overbooking).
- [x] Host-only accept/decline/cancel permissions enforced server-side.
- [x] Blocklist and abuse reporting enforced; private fields (`venue_note`, `auth_subject`, timetable slots) never leak in public discovery responses.
- [x] `analytics_consent` revocation immediately stops DB writes to `food_interaction_events`.
- [x] CRAVEGRAPH suppresses cohorts with `< 10` distinct actors or `< 10` events AND keeps `suppressed_buckets_count` invariant across narrow sub-filters (defeating presence/query differencing).
- [x] Redis outage, PostgreSQL outage (`/ready` `503`), Intelligence timeout, and circuit-breaker failures verified cleanly without crashing core routes.

## 4. Test & Benchmark Gates (Raw Outputs Saved in `tests/load/results/`)
- [x] Contract parity tests pass (TS `4/4`, Python Pydantic `3/3`).
- [x] Unit tests pass (`npm run test:unit` — `15/15`).
- [x] PostgreSQL + Redis integration & resilience tests pass (`npm run test:integration` — `11/11`).
- [x] Privacy & anti-differencing audit tests pass (`npm run test:privacy` — `4/4`).
- [x] E2E Core API & Mock Server tests pass (`npm run test:e2e` — `2/2` suites).
- [x] Load, rate-limit, DB-write mix, and 1,000-VU stress runs executed on local `i5-8250U / 7.91 GB RAM` with raw outputs recorded in `tests/load/results/`.
