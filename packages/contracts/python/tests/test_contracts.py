import json
import sys
import unittest
from pathlib import Path

from pydantic import ValidationError

PYTHON_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = PYTHON_ROOT.parents[2]
sys.path.insert(0, str(PYTHON_ROOT))

from bell2bite_contracts.models import (  # noqa: E402
    ApiErrorResponse,
    CraveGraphInsightsResponse,
    DiscoveryRestaurantsResponse,
    FoodInteractionEventInput,
    MealWindowsResponse,
    MeResponse,
    OpenTableDetail,
    OpenTableListResponse,
    PutTimetableRequest,
    RankRecommendationsRequest,
    RankRecommendationsResponse,
    TimetableResponse,
)


def load_fixture(name: str) -> dict:
    return json.loads((REPO_ROOT / "fixtures" / name).read_text(encoding="utf-8"))


class TestPythonContractParity(unittest.TestCase):
    def test_positive_fixtures_validate(self) -> None:
        MeResponse.model_validate(load_fixture("me.json"))
        TimetableResponse.model_validate(load_fixture("timetable.json"))
        MealWindowsResponse.model_validate(load_fixture("meal-windows.json"))
        OpenTableListResponse.model_validate(load_fixture("open-tables-list.json"))
        OpenTableDetail.model_validate(load_fixture("open-table-detail.json"))
        CraveGraphInsightsResponse.model_validate(load_fixture("cravegraph-insights.json"))
        DiscoveryRestaurantsResponse.model_validate(
            load_fixture("discovery-restaurants.json")
        )
        RankRecommendationsRequest.model_validate(
            load_fixture("recommendations-rank-request.json")
        )
        RankRecommendationsResponse.model_validate(
            load_fixture("recommendations-rank-response.json")
        )

    def test_canonical_error_fixtures_validate(self) -> None:
        errors = load_fixture("errors.json")
        self.assertGreaterEqual(len(errors), 7)
        for key, payload in errors.items():
            parsed = ApiErrorResponse.model_validate(payload)
            self.assertTrue(parsed.error.request_id, f"Missing request_id on {key}")

    def test_negative_rejections_match_typescript_contracts(self) -> None:
        # 1. Inverted timetable slot
        with self.assertRaises(ValidationError):
            PutTimetableRequest.model_validate(
                {
                    "timezone": "Asia/Kolkata",
                    "slots": [
                        {
                            "weekday": "mon",
                            "start_time": "14:00",
                            "end_time": "13:00",
                            "label": "Inverted Class",
                        }
                    ],
                }
            )

        # 2. Naive timestamp without offset + forbidden extra PII field
        with self.assertRaises(ValidationError):
            FoodInteractionEventInput.model_validate(
                {
                    "event_type": "restaurant_clicked",
                    "coarse_area": "north_quad",
                    "occurred_at": "2026-12-15T12:30:00",
                }
            )

        with self.assertRaises(ValidationError):
            FoodInteractionEventInput.model_validate(
                {
                    "event_type": "restaurant_clicked",
                    "coarse_area": "north_quad",
                    "gps_lat": 28.5,
                }
            )

        # 3. Unknown enum value
        with self.assertRaises(ValidationError):
            FoodInteractionEventInput.model_validate(
                {
                    "event_type": "unknown_event",
                    "coarse_area": "north_quad",
                }
            )

        # 4. Invalid calendar date
        mw = load_fixture("meal-windows.json")
        mw["date"] = "2026-02-30"
        with self.assertRaises(ValidationError):
            MealWindowsResponse.model_validate(mw)


if __name__ == "__main__":
    unittest.main()
