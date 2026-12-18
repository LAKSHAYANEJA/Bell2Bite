import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
REPO_ROOT = Path(__file__).resolve().parents[3]


def test_health() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "intelligence"


def test_rank_matches_canonical_fixture_contract() -> None:
    fixture = json.loads(
        (REPO_ROOT / "fixtures" / "recommendations-rank-request.json").read_text(
            encoding="utf-8"
        )
    )
    fixture["candidates"].extend(
        [
            {
                "candidate_id": "slow_biryani",
                "name": "Slow Biryani",
                "cuisines": ["biryani"],
                "dietary_tags": [],
                "estimated_price_minor": 24000,
                "currency": "INR",
                "budget_band": "200_350",
                "estimated_total_minutes": 50,
                "area_id": "hostel_zone",
                "is_available": True,
                "freshness": "demo_fixture",
                "provider_updated_at": "2026-12-15T07:09:00Z",
                "provider_url": None,
            },
            {
                "candidate_id": "paused_salad",
                "name": "Paused Salad",
                "cuisines": ["salads"],
                "dietary_tags": ["veg"],
                "estimated_price_minor": 14000,
                "currency": "INR",
                "budget_band": "100_200",
                "estimated_total_minutes": 18,
                "area_id": "north_quad",
                "is_available": False,
                "freshness": "demo_fixture",
                "provider_updated_at": "2026-12-15T07:09:00Z",
                "provider_url": None,
            },
        ]
    )

    res = client.post("/v1/recommendations/rank", json=fixture)
    assert res.status_code == 200
    body = res.json()
    assert body["fallback_used"] is False
    ranked = body["ranked_candidates"]
    assert ranked[0]["candidate_id"] == "rest_123"
    assert ranked[0]["score_band"] == "high"
    assert "fits_time_window" in ranked[0]["reason_codes"]
    assert ranked[-1]["candidate_id"] == "paused_salad"
    assert ranked[-1]["score_band"] == "low"


def test_assistant_rejects_transactions_and_parses_canonical_filters() -> None:
    allowed = [
        "filter_cuisine",
        "filter_budget",
        "filter_dietary",
        "clarify_time_window",
        "unsupported",
    ]
    blocked = client.post(
        "/v1/assistant/interpret",
        json={
            "user_text": "order now and pay with UPI",
            "allowed_context": {"available_minutes": 35, "campus_zone": "south_gate"},
            "allowed_intents": allowed,
        },
    )
    assert blocked.status_code == 200
    assert blocked.json()["intent"] == "unsupported"

    valid = client.post(
        "/v1/assistant/interpret",
        json={
            "user_text": "veg south indian dosa under 120 near south gate",
            "allowed_context": {"available_minutes": 35, "campus_zone": "south_gate"},
            "allowed_intents": allowed,
        },
    )
    assert valid.status_code == 200
    data = valid.json()
    assert data["intent"] == "filter_budget"
    assert data["clarification_needed"] is False
    assert data["structured_filters"]["max_budget_minor"] == 12000
    assert data["structured_filters"]["budget_band"] == "100_200"
    assert "south_indian" in data["structured_filters"]["cuisines"]
    assert "veg" in data["structured_filters"]["dietary_tags"]
    assert data["structured_filters"]["area_id"] == "south_gate"
