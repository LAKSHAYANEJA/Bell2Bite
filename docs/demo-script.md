# Demo Script & Reset Runbook — BELL2BITE Ecosystem

**Purpose:** Repeatable end-to-end walkthrough aligned with the 7-step submission video sequence (Blueprint v2.0 Section 14, Blueprint v1.0 Section 16).  
**Important:** All seeded accounts, timetables, Open Tables, and `synthetic_demo` CRAVEGRAPH datasets are fictional demo data and must be stated honestly as demo data during the walkthrough.

---

## 1. Pre-Demo Reset Procedure

Before any rehearsal or recording, reset PostgreSQL and Redis caches to a clean deterministic state:

```bash
# Option A: Using Docker Compose
docker compose up -d postgres redis core-api
npm run db:reset

# Option B: Local Node + DB
npm run db:reset
npm run dev:core-api
```

Verify health & readiness before starting:

```bash
curl -s http://localhost:4000/health
curl -s http://localhost:4000/ready
```

---

## 2. Seeded Demo Accounts

| Demo Account | Display Name | Role | What It Demonstrates |
| :--- | :--- | :--- | :--- |
| `maya` | Maya K. | `student` | Primary student with Tuesday/Monday overlapping lab + tight breaks; host of Open Table |
| `arjun` | Arjun R. | `student` | Second student who discovers Maya's Open Table and sends a join request |
| `rohan` | Rohan S. | `student` | Third student (used in capacity-full / moderation / privacy tests) |
| `canteen_partner` | Campus Dining Insights | `partner_viewer` | Views cohort-safe CRAVEGRAPH demand insights |

Obtain JWTs for API verification or curl walkthrough:

```bash
MAYA_TOKEN=$(curl -s -X POST http://localhost:4000/v1/auth/demo-session -H "Content-Type: application/json" -d '{"account":"maya"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.access_token)")
ARJUN_TOKEN=$(curl -s -X POST http://localhost:4000/v1/auth/demo-session -H "Content-Type: application/json" -d '{"account":"arjun"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.access_token)")
```

---

## 3. Walkthrough Sequence (Core API + Integrated UI)

1. **Student Home & Next Meal Window:**
   - Call `GET /v1/me` and `GET /v1/meal-windows?date=2026-12-15` as `maya`.
   - Shows merged overlapping morning classes (`09:00–11:00` + `10:30–12:40`), excluded 10-min short gap (`13:30–13:40`), and safe lunch window `12:40–13:15` (`35` available minutes before `13:30` next class with `15`-min safety buffer).
2. **Edit Timetable & Observe Window Change:**
   - Call `PUT /v1/timetable` updating or removing the afternoon slot, then re-fetch `GET /v1/meal-windows?date=2026-12-15` to show recalculated window and bumped `timetable_version`.
3. **Food Discovery with Reason Codes & Freshness Label:**
   - Call `GET /v1/discovery/restaurants?date=2026-12-15` as `maya`.
   - Point out explicit `freshness` (`provider_live`, `provider_cached`, or `demo_fixture`), `fallback_used`, and `reason_codes` (`fits_time_window`, `within_budget`). State honestly whether MCP is live or simulated.
4. **AFTERCLASS Open Table (Create -> Request -> Host Approval):**
   - As `maya`: `POST /v1/open-tables` creating a 4-seat South Indian lunch table at `south_gate`.
   - As `arjun`: `GET /v1/open-tables` (note `venue_note` is hidden before acceptance!), then `POST /v1/open-tables/{id}/requests`.
   - As `maya`: `PATCH /v1/open-tables/{id}/requests/{requestId}` with `{"decision":"accept"}`.
   - As `arjun`: `GET /v1/open-tables/{id}` now reveals `venue_note` and updates remaining seats (`2` remaining).
5. **CRAVEGRAPH Cohort-Safe Insight & Consent:**
   - Call `GET /v1/cravegraph/insights?period=2026-W51` as `canteen_partner` or `maya`.
   - Point out `count_band`, `cohort_size_band`, `source: "synthetic_demo"` (or `consented_telemetry`), `freshness`, `limitations`, and `suppression_summary` (`min_cohort_threshold: 10`, showing small cohorts were suppressed).
   - Demonstrate revoking analytics consent via `PATCH /v1/me/consent` (`{"analytics_consent": false}`) and confirming `POST /v1/events` returns `recorded: false`.
6. **Close:** Summarize validated/hypothesis problem metrics and pilot guardrails cleanly without unmeasured claims.
