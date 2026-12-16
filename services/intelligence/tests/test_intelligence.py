from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "bell2bite-intelligence"


def test_rank_filters_slow_and_unavailable_lower() -> None:
    payload = {
        "meal_window": {"usable_minutes": 30, "safety_buffer_minutes": 10},
        "preferences": {"dietary": "VEG", "budget_band_inr": 150, "favorite_cuisines": ["South Indian"]},
        "filters": {},
        "candidates": [
            {
                "id": "fast_dosa",
                "restaurant_name": "Madras Express",
                "area_zone": "Campus",
                "cuisines": ["South Indian"],
                "is_veg_friendly": True,
                "rating": 4.6,
                "prep_minutes": 7,
                "delivery_minutes": 9,
                "distance_km": 0.3,
                "price_for_one_inr": 99,
                "is_available": True,
            },
            {
                "id": "slow_biryani",
                "restaurant_name": "Slow Biryani",
                "area_zone": "Highway",
                "cuisines": ["Biryani"],
                "is_veg_friendly": False,
                "rating": 4.2,
                "prep_minutes": 25,
                "delivery_minutes": 25,
                "distance_km": 3.5,
                "price_for_one_inr": 240,
                "is_available": True,
            },
            {
                "id": "paused_salad",
                "restaurant_name": "Paused Salad",
                "area_zone": "Park",
                "cuisines": ["Salads"],
                "is_veg_friendly": True,
                "rating": 4.7,
                "prep_minutes": 8,
                "delivery_minutes": 10,
                "distance_km": 1.0,
                "price_for_one_inr": 140,
                "is_available": False,
            },
        ],
    }
    res = client.post("/v1/recommendations/rank", json=payload)
    assert res.status_code == 200
    ranked = res.json()["ranked_candidates"]
    assert ranked[0]["id"] == "fast_dosa"
    assert ranked[0]["fits_window"] is True
    assert "FITS_WINDOW" in ranked[0]["reason_codes"]
    assert ranked[-1]["id"] == "paused_salad"


def test_assistant_rejects_transactions_and_parses_filters() -> None:
    blocked = client.post("/v1/assistant/interpret", json={"query_text": "order now and pay with UPI"})
    assert blocked.status_code == 200
    assert blocked.json()["intent"] == "unsupported"

    valid = client.post("/v1/assistant/interpret", json={"query_text": "veg dosa under 120 in 20 min"})
    assert valid.status_code == 200
    data = valid.json()
    assert data["intent"] == "find_quick_bite"
    assert data["filters"]["max_budget_inr"] == 120
    assert data["filters"]["max_eta_minutes"] == 20
    assert data["filters"]["veg_only"] is True
    assert data["filters"]["cuisine"] == "South Indian"
