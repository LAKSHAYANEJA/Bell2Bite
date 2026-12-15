# `services/intelligence` — Person 2 Ownership

This directory is owned by **Person 2 (Experience, AI & Swiggy Integration)** for the Python + FastAPI recommendation ranking and constrained LLM interpretation service (`http://localhost:8000`).

Person 1 has intentionally left this directory unimplemented per blueprint boundary rules ("Person 1 does not build a second recommendation stack").

## Integration Contract for Person 2
- FastAPI must implement:
  - `POST /v1/recommendations/rank`
  - `POST /v1/assistant/interpret`
  - `GET /health`
- Exact Pydantic v2 schemas and JSON examples live in [`packages/contracts/python/bell2bite_contracts`](../../packages/contracts/python/bell2bite_contracts) and [`packages/contracts/openapi/intelligence-api.openapi.json`](../../packages/contracts/openapi/intelligence-api.openapi.json).
- Core API calls FastAPI with a strict timeout (`INTELLIGENCE_TIMEOUT_MS`, default `800ms`) and circuit breaker, degrading safely to deterministic availability filtering when FastAPI is offline.
