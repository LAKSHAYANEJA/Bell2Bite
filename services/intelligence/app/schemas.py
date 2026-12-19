import sys
from pathlib import Path


def _ensure_contracts_path() -> None:
    app_dir = Path(__file__).resolve().parent
    candidates = [app_dir.parent / "contracts_py"]
    for ancestor in app_dir.parents:
        candidates.append(ancestor / "packages" / "contracts" / "python")

    for candidate in candidates:
        if (candidate / "bell2bite_contracts").is_dir():
            text = str(candidate)
            if text not in sys.path:
                sys.path.insert(0, text)
            return


_ensure_contracts_path()

from bell2bite_contracts.models import (  # noqa: E402, F401
    AssistantContext,
    AssistantIntent,
    AssistantInterpretRequest,
    AssistantInterpretResponse,
    BudgetBand,
    CampusZone,
    DiscoveryFilterInput,
    FreshnessContext,
    MealWindow,
    ProviderFreshness,
    RankRecommendationsRequest,
    RankRecommendationsResponse,
    RankedCandidate,
    ReasonCode,
    RestaurantCandidate,
    ScoreBand,
)
