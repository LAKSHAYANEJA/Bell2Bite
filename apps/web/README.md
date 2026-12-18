# `@bell2bite/web` — Next.js Campus Web Client

Next.js 15 + React 19 + Tailwind v4 web application integrated directly with `services/core-api` (shared PostgreSQL database, timetables, Open Tables, CRAVEGRAPH insights, and AI-assist discovery).

## Configuration & Runtime
- Set `CORE_API_URL` / `NEXT_PUBLIC_CORE_API_URL` to your `services/core-api` HTTPS endpoint (e.g. `http://localhost:4000` locally or the Cloud Run `bell2bite-core-api` URL in staging).
- `/api/config` exposes public runtime configuration (`coreApiUrl`, `allowDemoAuth`) with zero server secrets bundled client-side.
- Build standalone container (`output: 'standalone'`) via `apps/web/Dockerfile`, or run locally with:
  ```bash
  cd apps/web
  npm ci
  npm run typecheck
  npm run dev
  ```
