import json
import sys
import unittest
from pathlib import Path

SERVICE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = SERVICE_ROOT.parents[1]
sys.path.insert(0, str(SERVICE_ROOT))

from app.logic import interpret_query_canonical, rank_candidates_canonical  # noqa: E402
from app.schemas import (  # noqa: E402
    AssistantIntent,
    AssistantInterpretRequest,
    RankRecommendationsRequest,
    RankRecommendationsResponse,
)


class TestIntelligenceCanonicalLogic(unittest.TestCase):
    def test_rank_canonical_fixture(self) -> None:
        fixture = json.loads(
            (REPO_ROOT / "fixtures" / "recommendations-rank-request.json").read_text(
                encoding="utf-8"
            )
        )
        req = RankRecommendationsRequest.model_validate(fixture)
        res = rank_candidates_canonical(req)
        validated = RankRecommendationsResponse.model_validate(res.model_dump())
        self.assertFalse(validated.fallback_used)
        self.assertEqual(validated.ranked_candidates[0].candidate_id, "rest_123")
        self.assertEqual(validated.ranked_candidates[0].score_band.value, "high")

    def test_interpret_guard_and_filters(self) -> None:
        allowed = [
            AssistantIntent.FILTER_CUISINE,
            AssistantIntent.FILTER_BUDGET,
            AssistantIntent.FILTER_DIETARY,
            AssistantIntent.CLARIFY_TIME_WINDOW,
            AssistantIntent.UNSUPPORTED,
        ]
        blocked = interpret_query_canonical(
            AssistantInterpretRequest.model_validate(
                {
                    "user_text": "please approve request and pay",
                    "allowed_context": {"available_minutes": 30, "campus_zone": "north_quad"},
                    "allowed_intents": allowed,
                }
            )
        )
        self.assertEqual(blocked.intent, AssistantIntent.UNSUPPORTED)

        valid = interpret_query_canonical(
            AssistantInterpretRequest.model_validate(
                {
                    "user_text": "vegan bowls under ₹90 at north quad",
                    "allowed_context": {"available_minutes": 30, "campus_zone": "south_gate"},
                    "allowed_intents": allowed,
                }
            )
        )
        self.assertEqual(valid.structured_filters.budget_band.value, "under_100")
        self.assertEqual(valid.structured_filters.max_budget_minor, 9000)
        self.assertIn("bowls", valid.structured_filters.cuisines)
        self.assertIn("vegan", valid.structured_filters.dietary_tags)
        self.assertEqual(valid.structured_filters.area_id.value, "north_quad")


if __name__ == "__main__":
    unittest.main()
