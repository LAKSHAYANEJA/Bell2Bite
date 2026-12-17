# GCP Always-Free Deployment Guide (`$0/month` Target)

This guide deploys **Core API** (`services/core-api`), **Workers** (`services/workers`), **Cloud Pub/Sub**, and **Cloud Scheduler** directly from **GitHub Actions** — no local Docker Desktop, no local `gcloud` CLI, and zero extra disk usage on `F:`.

---

## Architecture Cost Map (Always-Free Guardrails)

| Component | GCP Service / Host | Always-Free Limit | Notes |
| :--- | :--- | :--- | :--- |
| **Core API + Workers** | **Cloud Run** | `2M` requests, `180k` vCPU-sec, `360k` GiB-sec/month (tier-1 regions such as `us-central1`) | Uses `--min-instances=0` + `--cpu-boost` (`~1–2s` cold start). Only set `min_instances=1` while spending free trial credits. |
| **Async Events** | **Cloud Pub/Sub** | `10 GiB/month` throughput | Push subscription triggers `/pubsub/push` on `bell2bite-workers` with DLQ `bell2bite-domain-events-dlq`. |
| **Scheduled Flush & Aggregation** | **Cloud Scheduler** | `3` jobs/month per billing account | Workflow creates exactly `2` jobs (`bell2bite-publish-outbox` every 2m, `bell2bite-cravegraph-agg` every 15m). |
| **Container Registry** | **Artifact Registry** | `0.5 GB/month` storage | Workflow prunes older digests (keeps newest 2 per image) to stay under `0.5 GB`. |
| **PostgreSQL** | **Neon Free Tier** *(or Cloud SQL on trial credits)* | `0.5 GB` storage (`$0` forever on Neon) | Cloud SQL has **no** Always-Free tier after 90-day credits expire; Neon auto-wakes in `~0.5–2s`. |
| **Redis** | *Omitted for `$0` tier* | N/A | `REDIS_ENABLED=false` uses `createNoopCache()` cleanly while `/ready` stays HTTP `200`. |

---

## Step 1 — Create GCP Project & Billing Budget Alert First

1. Open [console.cloud.google.com](https://console.cloud.google.com) and create a project (e.g. `bell2bite-mvp`). Note the **Project ID** (`GCP_PROJECT_ID`).
2. Link a billing account (required even for Always-Free quotas; new accounts also receive `$300` 90-day trial credits).
3. Immediately open **Billing → Budgets & alerts → Create budget**:
   - Set budget amount to **`$1` or `$5`** (or `₹100`).
   - Add alerts at `50%`, `90%`, and `100%` of actual + forecasted spend.

---

## Step 2 — Create Free PostgreSQL (`DATABASE_URL`)

Choose one:
- **Option A (`$0` forever, recommended):** Create a free project on [neon.tech](https://neon.tech) (`us-east-2` / AWS Ohio sits close to `us-central1`). Copy the **Pooled** PostgreSQL connection string (`postgresql://...?sslmode=require`).
- **Option B (All-GCP on `$300` trial credits):** Create a smallest Cloud SQL PostgreSQL 16 instance (`db-f1-micro` / Enterprise Sandbox), enable public IP authorized networks or Cloud SQL proxy, and create database `bell2bite`. Remember to delete/stop it before trial credits expire.

---

## Step 3 — Create GCP Deploy Service Account (`GCP_SA_KEY`)

1. In GCP Console, open **IAM & Admin → Service Accounts → Create service account**:
   - Name: `bell2bite-github-deploy`
2. Grant these roles on your project:
   - `Browser` (`roles/browser`)
   - `Cloud Run Admin` (`roles/run.admin`)
   - `Artifact Registry Administrator` (`roles/artifactregistry.admin`)
   - `Pub/Sub Admin` (`roles/pubsub.admin`)
   - `Cloud Scheduler Admin` (`roles/cloudscheduler.admin`)
   - `Service Usage Admin` (`roles/serviceusage.serviceUsageAdmin`)
   - `Service Account User` (`roles/iam.serviceAccountUser`)
3. Open the created service account → **Keys → Add key → Create new key → JSON** and download it.
   - **Never commit this JSON file to Git.**

---

## Step 4 — Add GitHub Repository Secrets

In GitHub repo **Settings → Secrets and variables → Actions → Repository secrets**, add:

| Secret Name | Value |
| :--- | :--- |
| `GCP_PROJECT_ID` | Your GCP Project ID from Step 1 |
| `GCP_SA_KEY` | Full contents of the JSON key downloaded in Step 3 |
| `DATABASE_URL` | Your Neon (`sslmode=require`) or Cloud SQL PostgreSQL connection string |
| `JWT_SECRET` | Any random string of **32+ characters** |
| `CRAVEGRAPH_AGGREGATION_SALT` | Any random string of **32+ characters** |
| `WORKER_AUTH_TOKEN` | Any random string of **24+ characters** (protects `/jobs/*` and `/pubsub/push`) |

*(Optional: only add `REDIS_URL` if you later provision Memorystore or Upstash Redis; omit it for `$0` staging.)*

---

## Step 5 — Deploy & Connect Your Mobile APK

1. Ensure the latest commits are pushed to **`main`** (GitHub Actions only lists `workflow_dispatch` workflows present on the default branch).
2. Open GitHub **Actions → BELL2BITE GCP Always-Free Deploy → Run workflow**:
   - `environment`: `staging`
   - `region`: `us-central1` (Always-Free tier-1 region)
   - `min_instances`: `0` (Always-Free; pick `1` only for temporary live demos using trial credits)
   - `run_migrations`: `true`
   - `seed_demo`: `true` (first staging run only, to populate `maya`/`arjun`/`rohan` demo accounts)
3. Copy the **`Core API HTTPS URL`** printed in the workflow Summary (e.g. `https://bell2bite-core-api-....run.app`).
4. Save it as GitHub variable/secret **`EXPO_PUBLIC_CORE_API_URL`** (or paste into `core_api_url` when running **BELL2BITE EAS Cloud Build**).
5. Run **BELL2BITE EAS Cloud Build** (`android`, `preview`) to download your APK pointing to your live GCP Cloud Run backend!
