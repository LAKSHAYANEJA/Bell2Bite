from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .logic import interpret_query_canonical, rank_candidates_canonical
from .schemas import (
    AssistantInterpretRequest,
    AssistantInterpretResponse,
    RankRecommendationsRequest,
    RankRecommendationsResponse,
)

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
        "service": "intelligence",
        "version": "1.0.0",
        "llm_mode": "deterministic_rules",
    }


@app.post("/v1/recommendations/rank", response_model=RankRecommendationsResponse)
def rank_recommendations(
    payload: RankRecommendationsRequest,
) -> RankRecommendationsResponse:
    return rank_candidates_canonical(payload)


@app.post("/v1/assistant/interpret", response_model=AssistantInterpretResponse)
def interpret_assistant(
    payload: AssistantInterpretRequest,
) -> AssistantInterpretResponse:
    return interpret_query_canonical(payload)
