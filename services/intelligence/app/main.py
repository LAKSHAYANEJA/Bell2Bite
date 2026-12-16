from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .logic import interpret_query_deterministic, now_ist_iso, rank_candidates_deterministic
from .schemas import InterpretRequest, InterpretResponse, RankRequest, RankResponse

app = FastAPI(title="BELL2BITE Intelligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "bell2bite-intelligence",
        "version": "1.0.0",
        "llm_mode": "deterministic_fallback",
    }


@app.post("/v1/recommendations/rank", response_model=RankResponse)
def rank_recommendations(payload: RankRequest) -> RankResponse:
    ranked = rank_candidates_deterministic(
        meal_window=payload.meal_window,
        preferences=payload.preferences,
        filters=payload.filters,
        candidates=payload.candidates,
    )
    return RankResponse(
        ranked_candidates=ranked,
        generated_at=now_ist_iso(),
        fallback_used=True,
    )


@app.post("/v1/assistant/interpret", response_model=InterpretResponse)
def interpret_assistant(payload: InterpretRequest) -> InterpretResponse:
    return interpret_query_deterministic(payload.query_text)
