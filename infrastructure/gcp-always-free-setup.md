# GCP Always-Free Deployment Guide (`$0/month` Target)

This guide deploys **Core API** (`services/core-api`), **Workers** (`services/workers`), **FastAPI Intelligence** (`services/intelligence`), **Next.js Web** (`apps/web`), **Cloud Pub/Sub**, and **Cloud Scheduler** directly from **GitHub Actions** — no local Docker Desktop, no local `gcloud` CLI, and zero extra disk usage on `F:`.

---

## Architecture Cost Map (Strict Always-Free Guardrails)

> **Important if sharing an existing GCP Billing Account:** Google Cloud Always-Free limits (`Cloud Run`, `Artifact Registry 0.5 GB`, `Cloud Scheduler 3 jobs`, `Pub/Sub 10 GiB`) apply **across the entire Billing Account**, not per project. Check your other projects' current usage in **Billing → Reports** so combined usage stays inside these monthly allowances and consumes **`0` trial credits**:

| Component | GCP Service / Host | Always-Free Limit (Billing Account) | How This Repo Protects Zero-Credit Usage |
| :--- | :--- | :--- | :--- |
| **Core API + Workers + Intelligence + Web** | **Cloud Run** | `2M` req, `180k` vCPU-sec, `360k` GiB-sec/mo, `1 GiB` NA egress | Workflow locks to Tier-1 regions (`us-central1` default), `--min-instances=0`, `256Mi`/`512Mi` RAM, `--no-cpu-boost`. |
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

## Step 3 — Configure Keyless Auth (Workload Identity Federation)

Newer GCP accounts enforce `iam.disableServiceAccountKeyCreation` (no JSON key download needed or allowed). **Workload Identity Federation** (`$0`) lets GitHub Actions authenticate directly with Google Cloud without any static key:

1. Ensure your `bell2bite-github-deploy` service account has these roles:
   - `Browser` (`roles/browser`)
   - `Cloud Run Admin` (`roles/run.admin`)
   - `Artifact Registry Administrator` (`roles/artifactregistry.admin`)
   - `Pub/Sub Admin` (`roles/pubsub.admin`)
   - `Cloud Scheduler Admin` (`roles/cloudscheduler.admin`)
   - `Service Usage Admin` (`roles/serviceusage.serviceUsageAdmin`)
   - `Service Account User` (`roles/iam.serviceAccountUser`)
2. Click the **Cloud Shell (`>_`)** icon in the top-right bar of Google Cloud Console and run this block (replace `project-93fe5be4-9ae1-4b9f-9a6` or `LAKSHAYANEJA/Bell2Bite` if different):
   ```bash
   PROJECT_ID="${DEVSHELL_PROJECT_ID:-project-93fe5be4-9ae1-4b9f-9a6}"
   gcloud config set project "$PROJECT_ID"
   PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
   SA_EMAIL="bell2bite-github-deploy@${PROJECT_ID}.iam.gserviceaccount.com"
   GITHUB_REPO="LAKSHAYANEJA/Bell2Bite"

   gcloud services enable iam.googleapis.com sts.googleapis.com iamcredentials.googleapis.com --project="$PROJECT_ID"

   gcloud iam workload-identity-pools describe github-pool --project="$PROJECT_ID" --location=global >/dev/null 2>&1 || \
     gcloud iam workload-identity-pools create github-pool \
       --project="$PROJECT_ID" \
       --location="global" \
       --display-name="GitHub Actions Pool"

   gcloud iam workload-identity-pools providers describe github-provider --project="$PROJECT_ID" --location=global --workload-identity-pool=github-pool >/dev/null 2>&1 || \
     gcloud iam workload-identity-pools providers create-oidc github-provider \
       --project="$PROJECT_ID" \
       --location="global" \
       --workload-identity-pool="github-pool" \
       --display-name="GitHub Actions OIDC Provider" \
       --issuer-uri="https://token.actions.githubusercontent.com" \
       --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository,attribute.repository_owner=assertion.repository_owner" \
       --attribute-condition="assertion.repository == '${GITHUB_REPO}'"

   gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
     --project="$PROJECT_ID" \
     --role="roles/iam.workloadIdentityUser" \
     --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-pool/attribute.repository/${GITHUB_REPO}"

   echo ""
   echo "GCP_WORKLOAD_IDENTITY_PROVIDER:"
   gcloud iam workload-identity-pools providers describe github-provider \
     --project="$PROJECT_ID" \
     --location="global" \
     --workload-identity-pool="github-pool" \
     --format="value(name)"
   echo "GCP_SERVICE_ACCOUNT:"
   echo "$SA_EMAIL"
   ```
3. Copy the two printed values (`GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_SERVICE_ACCOUNT`).

---

## Step 4 — Add GitHub Repository Secrets

In GitHub repo **Settings → Secrets and variables → Actions → Repository secrets**, add:

| Secret Name | Value |
| :--- | :--- |
| `GCP_PROJECT_ID` | Your GCP Project ID from Step 1 (e.g. `project-93fe5be4-9ae1-4b9f-9a6`) |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full provider path printed in Step 3 (`projects/.../providers/github-provider`) |
| `GCP_SERVICE_ACCOUNT` | `bell2bite-github-deploy@<GCP_PROJECT_ID>.iam.gserviceaccount.com` |
| `DATABASE_URL` | Your Neon (`sslmode=require`) PostgreSQL connection string |
| `JWT_SECRET` | Any random string of **32+ characters** |
| `CRAVEGRAPH_AGGREGATION_SALT` | Any random string of **32+ characters** |
| `WORKER_AUTH_TOKEN` | Any random string of **24+ characters** (protects `/jobs/*` and `/pubsub/push`) |

*(Legacy accounts without `iam.disableServiceAccountKeyCreation` may alternatively use `GCP_SA_KEY`, and `REDIS_URL` stays omitted for `$0` staging.)*

---

## Step 5 — Deploy & Connect Your Mobile APK

1. Ensure the latest commits are pushed to **`main`** (GitHub Actions only lists `workflow_dispatch` workflows present on the default branch).
2. Open GitHub **Actions → BELL2BITE GCP Always-Free Deploy → Run workflow**:
   - `environment`: `staging`
   - `region`: `us-central1` (Always-Free Tier-1 region)
   - `enable_gcp_scheduler`: `false` (keeps `0` GCP Cloud Scheduler jobs used; leave `false` to use free GitHub cron instead)
   - `run_migrations`: `true`
   - `seed_demo`: `true` (first staging run only, to populate `maya`/`arjun`/`rohan` demo accounts)
3. Copy the **`Web App HTTPS URL`**, **`Core API HTTPS URL`**, **`FastAPI Intelligence HTTPS URL`**, and **`Workers Service URL`** printed in the workflow Summary.
4. *(Optional Live Swiggy MCP)* Add GitHub variable `SWIGGY_MCP_URL` (or `FOOD_PROVIDER_ADAPTER_URL`) and secret `SWIGGY_MCP_TOKEN` to switch from `DemoSwiggyAdapter` to live MCP HTTP discovery cleanly.
5. Save **`Core API HTTPS URL`** as GitHub variable/secret **`EXPO_PUBLIC_CORE_API_URL`** (and **`Workers Service URL`** as **`WORKERS_URL`** so [workers-cron.yml](../.github/workflows/workers-cron.yml) flushes outbox/aggregation automatically without using GCP Cloud Scheduler quota).
6. Run **BELL2BITE EAS Cloud Build** (`android`, `preview`) to download your APK pointing to your live GCP Cloud Run backend!
