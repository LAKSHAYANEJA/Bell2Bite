# Infrastructure & Deployment Operations (Person 1)

## Services Managed
- **PostgreSQL (`postgres:16-alpine`)**: Primary durable store for users, timetables, Open Tables, join requests, moderation blocks/reports, consented interaction events, and demand aggregates.
- **Redis (`redis:7-alpine`)**: Cache-aside store for timetable, meal-window, Open Table discovery, and CRAVEGRAPH insights + rate limiting. Never the sole transactional store.
- **Core API (`services/core-api`)**: Fastify API with OpenAPI `/docs`, `/health`, `/ready`, and `/metrics`.
- **Workers (`services/workers`)**: Async Cloud Run worker handling transactional `domain_outbox_events` publishing to GCP Pub/Sub, idempotent `/pubsub/push` processing, and periodic CRAVEGRAPH aggregation.
- **Prometheus (`monitoring` profile)**: Scrapes `core-api:4000/metrics` and evaluates SLO alert rules.

## GCP Always-Free Cloud Run + Pub/Sub Deployment
See [gcp-always-free-setup.md](./gcp-always-free-setup.md) and [../.github/workflows/gcp-deploy.yml](../.github/workflows/gcp-deploy.yml) for deploying Core API + Workers + Pub/Sub + Cloud Scheduler without running Docker Desktop locally.

## Fresh Clone Commands
```bash
cp .env.example .env
docker compose up --build -d
npm run db:migrate
npm run db:seed
```

## Backup & Recovery Verification
```bash
# Logical backup before demo freeze
pg_dump "$DATABASE_URL" --format=custom --file=backup_bell2bite.dump

# Restore verification into scratch DB
pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup_bell2bite.dump
```
