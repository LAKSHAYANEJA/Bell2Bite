# Product Requirements — BELL2BITE Ecosystem

**Status:** Baseline v1.0 (Aligned to Two-Person Execution Blueprint v2.0)  
**Deadline Window:** 15–22 December 2026 (confirm official cutoff)  
**Delivery Rule:** All three modules (**BELL2BITE**, **CRAVEGRAPH**, **AFTERCLASS**) ship together in one integrated MVP. No module is deferred.

---

## 1. Problem Framing & Campus Research Status

> **Research Integrity Notice:** Primary campus survey (target 50–100 responses) and interviews (target 10–15) must be recorded with exact sample size, method, dates, and limitations before judging claims. Until collected, the pain points below are **explicit working hypotheses**, never fabricated survey findings.

### Working Hypotheses
1. **Schedule fragmentation (BELL2BITE):** Students frequently skip, rush, or delay meals because existing delivery/discovery apps ignore recurring class timetables and next-class arrival buffers.
2. **Group decision friction (AFTERCLASS):** Coordinating post-class meals informally creates group-chat overhead; students want low-friction, opt-in social dining with clear safety boundaries.
3. **Opaque campus demand (CRAVEGRAPH):** Campus food partners lack aggregated visibility into meal demand by time bucket, campus zone, cuisine, and budget band.

---

## 2. Module Scope & Ownership Split

| Module | Required MVP Functionality | Person 1 (Platform & Domain) | Person 2 (UX, AI & MCP) |
| :--- | :--- | :--- | :--- |
| **BELL2BITE** | Timetable CRUD, deterministic meal windows + safety buffer, time-aware food discovery, budget/cuisine/dietary filters, reason codes, freshness labels | Timetable CRUD, interval merge + buffer calculation, discovery API boundary, caching, metrics | Timetable/home UI, filters, restaurant detail, FastAPI ranking, Swiggy MCP / Demo adapter |
| **AFTERCLASS** | Open Table feed, create with time/cuisine/budget/area/capacity, join request, host accept/decline, cancellation, report/block & privacy controls | Open Table persistence, atomic capacity enforcement, join-request state machine, moderation APIs, expiry | Open Table feed, create modal/page, request & host approval UI states |
| **CRAVEGRAPH** | Campus demand overview by period, time bucket, cuisine, budget band, campus zone; minimum cohort suppression (`>= 10`); source/freshness/limitations | Consent-aware event ingestion, cohort-safe aggregation job, suppression logic, insights API | Dashboard charts, filters, cohort/source/limitation cards |

---

## 3. Non-Negotiable Product Rules

1. **Time-aware, not time-promising:** Show a conservative eating window with a `safety_buffer_minutes` before the next class; never promise guaranteed delivery arrival.
2. **Truthful freshness:** Every external food item and aggregate carries explicit `freshness` and `source` metadata (`provider_live`, `provider_cached`, `demo_fixture`, `provider_unavailable`, `consented_telemetry`, `synthetic_demo`).
3. **Privacy by design:** Timetables and individual eating behaviour are private. CRAVEGRAPH aggregates only explicitly consented events (or clearly labelled synthetic demo data) and suppresses cohorts below threshold `10`.
4. **Social safety:** AFTERCLASS is opt-in. Never expose another student's timetable, phone number, or exact GPS location. Enforce host approval, capacity caps, block/report, cancellation, and expiry.
5. **AI is assistive:** FastAPI/LLM never owns transactional state, timetable math, permissions, Open Table approval, or order/payment execution.

---

## 4. Explicitly Out of Scope (MVP)

- Real payment processing, refunds, or guaranteed live order placement unless verified official Swiggy MCP tools & credentials permit it.
- Campus-wide SSO deployment, production KYC, complex trust scores, or unrestricted direct messaging.
- Deep-learning models trained on tiny/synthetic datasets.
- Multi-tenant restaurant SaaS portal (CRAVEGRAPH concise insight API + view suffices).
- Premature infrastructure (Kubernetes, Kafka, multiple transactional databases).

---

## 5. Initial Performance Targets (Targets, Not Claims)

| Metric | Target | Validation Method |
| :--- | :--- | :--- |
| Timetable window calculation | `p95 < 50 ms` | Unit/integration benchmark & k6 |
| Cached Core API read | `p95 < 150 ms` | k6 against running environment |
| Open Table discovery (`GET /v1/open-tables`) | `p95 < 200 ms` | Realistic filter & pagination k6 test |
| Intelligence / MCP calls | Measure `p50/p95/p99` separately | Separate telemetry histograms + timeout/fallback counters |
