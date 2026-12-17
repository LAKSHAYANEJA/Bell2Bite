# GCP Always-Free Deployment Guide (`$0/month` Target)

This guide deploys **Core API** (`services/core-api`), **Workers** (`services/workers`), **Cloud Pub/Sub**, and **Cloud Scheduler** directly from **GitHub Actions** — no local Docker Desktop, no local `gcloud` CLI, and zero extra disk usage on `F:`.

---

## Architecture Cost Map (Strict Always-Free Guardrails)

> **Important if sharing an existing GCP Billing Account:** Google Cloud Always-Free limits (`Cloud Run`, `Artifact Registry 0.5 GB`, `Cloud Scheduler 3 jobs`, `Pub/Sub 10 GiB`) apply **across the entire Billing Account**, not per project. Check your other projects' current usage in **Billing → Reports** so combined usage stays inside these monthly allowances and consumes **`0` trial credits**:

| Component | GCP Service / Host | Always-Free Limit (Billing Account) | How This Repo Protects Zero-Credit Usage |
| :--- | :--- | :--- | :--- |
| **Core API + Workers** | **Cloud Run** | `2M` req, `180k` vCPU-sec, `360k` GiB-sec/mo, `1 GiB` NA egress | Workflow locks to Tier-1 regions (`us-central1` default), `--min-instances=0`, `256Mi` RAM, `--no-cpu-boost`. |
| **Async Events** | **Cloud Pub/Sub** | `10 GiB/month` throughput | Push subscription delivers to `bell2bite-workers` `/pubsub/push` with DLQ `bell2bite-domain-events-dlq`. |
| **Scheduled Flush & Aggregation** | **GitHub Actions Cron** *(or optional Cloud Scheduler)* | `3` Cloud Scheduler jobs/mo | Default `enable_gcp_scheduler: false` uses [workers-cron.yml](../.github/workflows/workers-cron.yml) (`0` GCP Scheduler jobs!). |
| **Container Registry** | **Artifact Registry** | `0.5 GB/month` storage | Slim `--omit=dev` Alpine images + pruning keeping only newest `1` digest per service. Check if existing projects already use `> 0.35 GB`. |
| **PostgreSQL** | **Neon Free Tier** | `0.5 GB` storage (`$0` forever) | **Never create Cloud SQL** when protecting trial credits (Cloud SQL has no Always-Free tier). |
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

Create a free project on [neon.tech](https://neon.tech) (`us-east-2` / AWS Ohio sits close to `us-central1`, zero credit card, `$0` forever). Copy the **Pooled** PostgreSQL connection string (`postgresql://...?sslmode=require`).

*(Do not create GCP Cloud SQL if you want zero trial credits spent — Cloud SQL has no Always-Free tier.)*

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
   - `region`: `us-central1` (Always-Free Tier-1 region)
   - `enable_gcp_scheduler`: `false` (keeps `0` GCP Cloud Scheduler jobs used; leave `false` to use free GitHub cron instead)
   - `run_migrations`: `true`
   - `seed_demo`: `true` (first staging run only, to populate `maya`/`arjun`/`rohan` demo accounts)
3. Copy the **`Core API HTTPS URL`** and **`Workers Service URL`** printed in the workflow Summary.
4. Save **`Core API HTTPS URL`** as GitHub variable/secret **`EXPO_PUBLIC_CORE_API_URL`** (and optionally **`Workers Service URL`** as **`WORKERS_URL`** so [workers-cron.yml](../.github/workflows/workers-cron.yml) flushes outbox/aggregation automatically without using GCP Cloud Scheduler quota).
5. Run **BELL2BITE EAS Cloud Build** (`android`, `preview`) to download your APK pointing to your live GCP Cloud Run backend!
