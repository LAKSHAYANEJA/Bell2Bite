# BELL2BITE — Campus Schedule-Aware Food Ecosystem

A production-deployed, multi-surface campus & local break-time dining platform built for the **Swiggy Challenge**:

- **BELL2BITE:** Timetable gap engine & time-bounded food discovery (live campus kitchens + optional **Swiggy Builders Club MCP** OAuth 2.1 PKCE integration)
- **AFTERCLASS:** Opt-in social dining ("Open Table") on an interactive **MapLibre GL JS** campus map with real hosts, seat safety, and partner accept/decline workflows
- **PARTNER & UNIVERSITY ADMIN PORTAL (`/partner/`):** Vue 3 SPA for shop/canteen/booth owners to manage live menus, stock-outs, closures, instant pickup orders, staff rights, and official campus landmark spots
- **CRAVEGRAPH:** Consent-gated, k-anonymous (`>= 10` distinct daily actors) campus demand trends

---

## Architecture & Live Surfaces

| Surface / Service | Stack | Path(s) | Status |
| :--- | :--- | :--- | :--- |
| **Student & Faculty Web App** | Next.js 15, React 19, Vue 3 islands, MapLibre GL | `apps/web/` | Deployed (Cloud Run, `512Mi`) |
| **Partner / University Admin Portal** | Vue 3 + Vite SPA (served at `/partner/`) | `apps/partner-web/` | Deployed (bundled in Web) |
| **Mobile App (Android / iOS)** | Expo React Native, TanStack Query, SecureStore | `apps/mobile/`, `packages/mobile-ui/` | CI Green & EAS-Ready |
| **Core API** | Fastify 5, Node 22, PostgreSQL, Redis, SSE | `services/core-api/` | Deployed (Cloud Run, `256Mi`) |
| **Async Workers** | Fastify, Pub/Sub Outbox (`SKIP LOCKED`), CraveGraph | `services/workers/` | Deployed (Cloud Run, `256Mi`) |
| **Intelligence Service** | Python 3.12, FastAPI, Pydantic | `services/intelligence/` | Deployed (Cloud Run, `256Mi`) |
| **Swiggy MCP Integration** | OAuth 2.1 + S256 PKCE, Streamable HTTP JSON-RPC 2.0 | `integrations/swiggy-mcp/` | Live (`localhost` whitelisted; Cloud Run URL pending Builders Club allowlist) |
| **Shared Contracts & Packages** | Zod, OpenAPI 3.1, Pydantic, Design Tokens, API Client | `packages/*`, `fixtures/` | Verified (`tsc` + unit tests) |
| **Observability & Quality** | Prometheus, Grafana, OTel `traceparent`, PostHog (optional `$0`), k6, Playwright | `monitoring/`, `tests/load/`, `tests/playwright/` | Automated in CI |

> **Swiggy MCP Whitelisting Status:** Our OAuth 2.1 PKCE + Dynamic Client Registration flow (`https://mcp.swiggy.com/food`) reaches Swiggy's live authorization server cleanly and encrypts tokens at rest with AES-256-GCM. `http://localhost:4000/v1/swiggy-mcp/oauth/callback` is pre-whitelisted by Swiggy for local walkthroughs; our production Cloud Run callback URI is submitted for Builders Club allowlisting.

---

## Verified CI, Testing & Performance Proof

- **CI Workflows (All Green on `main` & `dev`):**
  - `BELL2BITE Cloud Verification`: Python Pydantic contracts, FastAPI `pytest`, monorepo build/typecheck, Docker Compose Postgres + Redis integration/privacy/E2E tests, Vue 3 Partner build, Next.js 15 standalone build, and **Playwright headless Chromium E2E** (jargon guard, `/privacy`, `/partner/`, Web timing).
  - `BELL2BITE Mobile & Shared Packages CI`: Shared packages, Expo mobile TypeScript, Jest tests, and non-localhost config guards.
  - `BELL2BITE Workers Trigger`: Zero-quota GitHub Actions scheduled outbox publisher & CraveGraph aggregator.
  - `BELL2BITE Scheduled Uptime & Latency Probe ($0)`: Free 30-minute probe checking `/health`, `/ready`, `/login`, and `/privacy` once `CORE_API_URL` & `WEB_URL` GitHub Variables are set.
- **Measured `k6` Benchmarks:**
  - Isolated Fastify Core API (`heavy-throughput.js`, 1,000 VUs / 65s): **215,116 requests** at **3,308.88 req/s**, **0.00% failed requests**, `p95 = 424.42ms`.
  - SSE Concurrency (`sse-concurrency.js`, 250 VUs / 25s): **29,483 SSE handshakes** at **1,177.55 req/s**, **0.00% failed**, `p95 = 5.29ms`.
  - Live Cloud Run Staging Safe Probe (`live-staging-safe.js`, 5 VUs / 10s, `us-central1`): **60/60 checks passed (`0.00%` failed)** — `/health` `p95 = 365.65ms`, `/ready` `p95 = 533.90ms`, `/v1/venues` `p95 = 461.59ms`.
- **Store & Privacy Compliance:** Public `/privacy` page, in-app permanent account deletion (`DELETE /v1/me`) on Web & Mobile, AES-256-GCM encrypted OAuth vault, strict Pino secret redaction, and cohort suppression (`>= 10` distinct daily actors).

---

## Quick Start (Fresh Clone)

### 1. Environment Setup

```bash
cp .env.example .env
npm install
npm run build
```

### 2. Option A — Docker Compose (Recommended for Full Stack + Monitoring)

```bash
docker compose up --build -d
npm run db:migrate
npm run db:seed

# Optional local Prometheus + Grafana (port 3001) + Jaeger OTLP (port 16686)
docker compose --profile monitoring up --build -d
```

### 3. Option B — Local PostgreSQL + Redis (Direct Node Execution)

```bash
npm run db:migrate
npm run db:seed
npm run dev:core-api
```

### 4. Contract Mock Server (Zero DB Required)

```bash
npm run mock:api
# Serves canonical fixtures & /v1/telemetry/web-vitals at http://localhost:4010
```

---

## Verification, Testing & Load Benchmarks

```bash
# Build, typecheck, contract tests & unit/security tests
npm run build
npm run typecheck
npm test
npm run test:shared

# Integration, privacy & Core API E2E tests (requires PostgreSQL + Redis)
npm run test:integration
npm run test:privacy
npm run test:e2e

# k6 load suites (use live-staging-safe.js for bounded <=5 VU staging probes)
npm run load:smoke
npm run load:normal
npm run load:stress
k6 run tests/load/heavy-throughput.js
k6 run tests/load/sse-concurrency.js
```

---

## Free-Tier Operations (Uptime & PostHog Analytics)

- **Uptime Monitoring (`$0`):**
  1. Set GitHub Actions Variables **`CORE_API_URL`** and **`WEB_URL`** to activate `.github/workflows/uptime-monitor.yml` (30-min checks against `/health`, `/ready`, `/login`, `/privacy`).
  2. Optionally add a free external monitor (e.g., UptimeRobot or Better Stack free tier) pinging `${CORE_API_URL}/health` every 5 minutes for instant email alerts.
- **PostHog Product Analytics (`$0` Free Plan — 1M events/month hard cap):**
  - Zero npm dependency, consent-gated (`profile.consents.cravegraph_analytics_opt_in`), sends no PII (`email`, `name`, `phone`, or tokens).
  - Set optional GitHub Variables **`POSTHOG_KEY`** (`phc_...`) and **`POSTHOG_HOST`** (default `https://us.i.posthog.com`), then redeploy.

---

## Key Documentation

- [Product Requirements](docs/product-requirements.md)
- [API Contracts](docs/api-contracts.md)
- [Data Dictionary](docs/data-dictionary.md)
- [Privacy & Safety](docs/privacy-and-safety.md)
- [GCP Always-Free Setup](infrastructure/gcp-always-free-setup.md)
- [Architecture Decisions](docs/decisions.md)
- [Demo Script](docs/demo-script.md)
- [Release Checklist](docs/release-checklist.md)
