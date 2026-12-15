# `apps/web` — Person 2 Ownership

This directory is owned by **Person 2 (Experience, AI & Swiggy Integration)** for the Next.js + React + TypeScript + Tailwind + TanStack Query + Zod web application (`http://localhost:3000`).

Person 1 has intentionally left this directory unimplemented per blueprint boundary rules ("No direct edits to another person's owned module without coordination").

## To Build Against Person 1 Contracts Now
1. Inspect shared TypeScript/Zod schemas in [`packages/contracts`](../../packages/contracts) and [`docs/api-contracts.md`](../../docs/api-contracts.md).
2. Run the mock Core API server (`npm run mock:api` on port `4010`) or start the live Fastify Core API (`npm run dev:core-api` on port `4000`).
3. Do not duplicate business-critical meal-window calculations, Open Table capacity rules, or analytics cohort rules in frontend state.
