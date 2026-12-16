# BELL2BITE — Campus Schedule-Aware Food Ecosystem

One coherent campus food ecosystem delivered through contract-first parallel execution:

- **BELL2BITE**: Schedule-aware meal window calculation & time-bounded food discovery
- **AFTERCLASS**: Opt-in social dining ("Open Table") with host approval, capacity safety, and moderation
- **CRAVEGRAPH**: Consent-aware, cohort-protected campus demand intelligence

---

## Ownership Boundaries (Two-Person Blueprint)

| Area | Path(s) | Owner | Status |
| :--- | :--- | :--- | :--- |
| Core API (Fastify + TypeScript) | `services/core-api/` | **Person 1** | Implemented |
| PostgreSQL Schema, Migrations & Seeds | `database/migrations/`, `database/seeds/`, `database/scripts/` | **Person 1** | Implemented |
| Shared Contracts & Fixtures + Mock Server | `packages/contracts/`, `fixtures/` | **Person 1** (joint review) | Implemented |
| Infrastructure, Compose, CI, Monitoring | `docker-compose.yml`, `infrastructure/`, `monitoring/`, `.github/` | **Person 1** | Implemented |
| Unit, Privacy, E2E API & k6 Load Tests | `services/core-api/test/`, `tests/e2e/`, `tests/load/` | **Person 1** | Implemented |
| Documentation & Release Checklist | `docs/` | **Person 1** (joint review) | Implemented |
| Shared Design Tokens, Domain & API Client | `packages/design-tokens/`, `packages/domain/`, `packages/api-client/` | **Shared** | Implemented |
| Mobile App & Native UI (Expo + React Native) | `apps/mobile/`, `packages/mobile-ui/` | **Person 2** | Implemented |
| Next.js Frontend & UI Primitives | `apps/web/`, `packages/ui/` | **Person 2** | Reserved for P2 |
| FastAPI Intelligence & Ranking/LLM | `services/intelligence/` | **Person 2** | Reserved for P2 |
| Swiggy MCP Adapter & Demo Adapter | `integrations/swiggy-mcp/` | **Person 2** | Reserved for P2 |

---

## Ports & Service URLs

| Service | Port | Owner | Health / Docs |
| :--- | :--- | :--- | :--- |
| Frontend (`apps/web`) | `3000` | P2 | `http://localhost:3000` |
| Core API (`services/core-api`) | `4000` | P1 | `http://localhost:4000/health`, `/ready`, `/docs`, `/openapi.json`, `/metrics` |
| Mock Core API (`fixtures/mock-server.mjs`) | `4010` | P1 (for P2) | `http://localhost:4010/health` |
| Intelligence API (`services/intelligence`) | `8000` | P2 | `http://localhost:8000/health` |
| PostgreSQL | `5432` | P1 | `localhost:5432/bell2bite` |
| Redis | `6379` | P1 | `localhost:6379` |
| Prometheus (`monitoring`) | `9090` | P1 | `http://localhost:9090` |

---

## Quick Start (Fresh Clone)

### 1. Environment Setup

```bash
cp .env.example .env
npm install
npm run build
```

### 2. Option A — Docker Compose (Recommended for Integrated Environment)

```bash
docker compose up --build -d
```

Then run migrations and demo seeds:

```bash
npm run db:migrate
npm run db:seed
```

To run with the monitoring profile (Prometheus):

```bash
docker compose --profile monitoring up --build -d
```

### 3. Option B — Local PostgreSQL + Redis (Direct Node Execution)

Ensure PostgreSQL (`bell2bite` database) and Redis are running and configured in `.env`, then:

```bash
npm run db:migrate
npm run db:seed
npm run dev:core-api
```

### 4. For Person 2 — Start Mock API Server Immediately (No DB Required)

Person 2 can build `apps/web` and `services/intelligence` against the frozen contracts and realistic fixtures immediately:

```bash
npm run mock:api
# Serves canonical fixtures at http://localhost:4010
```

---

## Demo Accounts & Reset

Seeded demo accounts (synthetic demo data; requires `ALLOW_DEMO_AUTH=true`):

| Account Key | Display Name | Role | Purpose |
| :--- | :--- | :--- | :--- |
| `maya` | Maya K. | `student` | Primary student / Open Table host |
| `arjun` | Arjun R. | `student` | Second student / Open Table requester |
| `rohan` | Rohan S. | `student` | Third student / capacity & moderation testing |
| `canteen_partner` | Campus Dining Insights | `partner_viewer` | Partner-facing CRAVEGRAPH aggregate viewer |

Issue a short-lived demo JWT in local/staging mode:

```bash
curl -X POST http://localhost:4000/v1/auth/demo-session \
  -H "Content-Type: application/json" \
  -d '{"account":"maya"}'
```

Reset the database cleanly to initial demo state before walkthroughs:

```bash
npm run db:reset
```

---

## Verification, Testing & Load Benchmarks

```bash
# Contract validation (Zod schemas + JSON fixtures + OpenAPI consistency)
npm run test:contracts

# Domain unit tests (meal-window edge cases, Open Table state machine, privacy/cohort suppression)
npm run test:unit

# Integration & privacy tests (requires live PostgreSQL + Redis configured via env)
npm run test:integration
npm run test:privacy

# End-to-end Core API journey tests
npm run test:e2e

# k6 load tests (requires k6 installed and core-api running)
npm run load:smoke
npm run load:normal
npm run load:stress
```

---

## Key Documentation

- [Product Requirements](docs/product-requirements.md)
- [API Contracts](docs/api-contracts.md)
- [Data Dictionary](docs/data-dictionary.md)
- [Privacy & Safety](docs/privacy-and-safety.md)
- [Architecture Decisions](docs/decisions.md)
- [Demo Script](docs/demo-script.md)
- [Release Checklist](docs/release-checklist.md)
