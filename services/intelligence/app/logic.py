import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from .schemas import (
    AssistantIntent,
    AssistantInterpretRequest,
    AssistantInterpretResponse,
    BudgetBand,
    CampusZone,
    DiscoveryFilterInput,
    ProviderFreshness,
    RankRecommendationsRequest,
    RankRecommendationsResponse,
    RankedCandidate,
    ReasonCode,
    ScoreBand,
)

IST = timezone(timedelta(hours=5, minutes=30))

DISALLOWED_TRANSACTION_PATTERNS = re.compile(
    r"\b(order now|place order|pay|checkout|upi|card|wallet|refund|book table|approve request|delete timetable)\b",
    re.IGNORECASE,
)

BUDGET_ORDER: Dict[BudgetBand, int] = {
    BudgetBand.UNDER_100: 1,
    BudgetBand.BAND_100_200: 2,
    BudgetBand.BAND_200_350: 3,
    BudgetBand.BAND_350_PLUS: 4,
}

CUISINE_KEYWORDS: List[Tuple[str, str]] = [
    ("south indian", "south_indian"),
    ("dosa", "south_indian"),
    ("idli", "south_indian"),
    ("north indian", "north_indian"),
    ("thali", "north_indian"),
    ("bowl", "bowls"),
    ("healthy", "healthy"),
    ("salad", "salads"),
    ("wrap", "wraps"),
    ("roll", "wraps"),
    ("biryani", "biryani"),
    ("pizza", "pizza"),
]

DIETARY_KEYWORDS: List[Tuple[str, str]] = [
    ("vegan", "vegan"),
    ("jain", "jain"),
    ("eggetarian", "eggetarian"),
    ("high protein", "high_protein"),
    ("protein", "high_protein"),
    ("vegetarian", "veg"),
    ("veg", "veg"),
]

ZONE_KEYWORDS: List[Tuple[str, CampusZone]] = [
    ("south gate", CampusZone.SOUTH_GATE),
    ("north quad", CampusZone.NORTH_QUAD),
    ("central canteen", CampusZone.CENTRAL_CANTEEN),
    ("canteen", CampusZone.CENTRAL_CANTEEN),
    ("engineering", CampusZone.ENGINEERING_BLOCK),
    ("hostel", CampusZone.HOSTEL_ZONE),
    ("library", CampusZone.LIBRARY_PLAZA),
]


def now_ist_iso() -> str:
    return datetime.now(IST).isoformat(timespec="seconds")


def _budget_band_for_inr(amount_inr: int) -> BudgetBand:
    if amount_inr <= 100:
        return BudgetBand.UNDER_100
    if amount_inr <= 200:
        return BudgetBand.BAND_100_200
    if amount_inr <= 350:
        return BudgetBand.BAND_200_350
    return BudgetBand.BAND_350_PLUS


def rank_candidates_canonical(
    payload: RankRecommendationsRequest,
) -> RankRecommendationsResponse:
    """Statelessly rank provider candidates against a bounded meal window and filters."""
    filter_cuisines = {cu.lower() for cu in payload.filters.cuisines}
    filter_dietary = {d.lower() for d in payload.filters.dietary_tags}

    scored: List[Tuple[Tuple[int, int, int, int, str], RankedCandidate]] = []

    for c in payload.candidates:
        reasons: List[ReasonCode] = []
        score = 0

        fits_window = (
            c.is_available
            and c.estimated_total_minutes <= payload.meal_window.available_minutes
        )

        if not c.is_available:
            score -= 100
        elif fits_window:
            spare = payload.meal_window.available_minutes - c.estimated_total_minutes
            score += 4 if spare >= 10 else 3
            reasons.append(ReasonCode.FITS_TIME_WINDOW)
        else:
            score -= 2

        within_band = (
            payload.filters.budget_band is None
            or BUDGET_ORDER[c.budget_band] <= BUDGET_ORDER[payload.filters.budget_band]
        )
        within_minor = (
            payload.filters.max_budget_minor is None
            or c.estimated_price_minor <= payload.filters.max_budget_minor
        )
        if within_band and within_minor:
            score += 2
            reasons.append(ReasonCode.WITHIN_BUDGET)
        else:
            score -= 1

        cand_cuisines = {cu.lower() for cu in c.cuisines}
        if filter_cuisines:
            if filter_cuisines & cand_cuisines:
                score += 2
                reasons.append(ReasonCode.MATCHES_CUISINE)
            else:
                score -= 1

        cand_dietary = {d.lower() for d in c.dietary_tags}
        if filter_dietary:
            if filter_dietary.issubset(cand_dietary):
                score += 2
                reasons.append(ReasonCode.MATCHES_DIETARY)
            else:
                score -= 3

        if payload.filters.area_id is not None and c.area_id == payload.filters.area_id:
            score += 1
            reasons.append(ReasonCode.NEAR_CAMPUS_ZONE)

        if c.freshness == ProviderFreshness.PROVIDER_LIVE:
            score += 1
            reasons.append(ReasonCode.FRESH_PROVIDER_DATA)
        elif c.freshness == ProviderFreshness.PROVIDER_CACHED:
            reasons.append(ReasonCode.CACHED_PROVIDER_DATA)
        else:
            reasons.append(ReasonCode.DEMO_FALLBACK_DATA)

        if not c.is_available:
            score_band = ScoreBand.LOW
        elif fits_window and score >= 5:
            score_band = ScoreBand.HIGH
        elif fits_window or score >= 3:
            score_band = ScoreBand.MEDIUM
        else:
            score_band = ScoreBand.LOW

        sort_key = (
            1 if c.is_available else 0,
            1 if fits_window else 0,
            score,
            -c.estimated_total_minutes,
            c.candidate_id,
        )
        ranked = RankedCandidate(
            candidate_id=c.candidate_id,
            score_band=score_band,
            reason_codes=reasons,
            estimated_total_minutes=c.estimated_total_minutes,
            freshness=c.freshness,
        )
        scored.append((sort_key, ranked))

    scored.sort(
        key=lambda item: (item[0][0], item[0][1], item[0][2], item[0][3]),
        reverse=True,
    )

    return RankRecommendationsResponse(
        ranked_candidates=[item[1] for item in scored],
        model_version="bell2bite-intelligence-v1",
        fallback_used=False,
        generated_at=now_ist_iso(),
    )


def _pick_allowed_intent(
    desired: List[AssistantIntent],
    allowed: List[AssistantIntent],
) -> AssistantIntent:
    for candidate in desired:
        if candidate in allowed:
            return candidate
    if AssistantIntent.CLARIFY_TIME_WINDOW in allowed:
        return AssistantIntent.CLARIFY_TIME_WINDOW
    return allowed[0]


def interpret_query_canonical(
    payload: AssistantInterpretRequest,
) -> AssistantInterpretResponse:
    """Safely extract canonical discovery filters without transaction authority."""
    q = payload.user_text.strip()
    if DISALLOWED_TRANSACTION_PATTERNS.search(q):
        return AssistantInterpretResponse(
            intent=_pick_allowed_intent(
                [AssistantIntent.UNSUPPORTED], payload.allowed_intents
            ),
            structured_filters=DiscoveryFilterInput(),
            clarification_needed=False,
            safe_response="Assistant only sets discovery filters — it cannot place orders, pay, approve Open Tables, or edit your timetable.",
        )

    lower = q.lower()
    budget_match = re.search(
        r"(?:under|below|max|less than|<=|₹|rs\.?)\s*(\d{2,4})", q, re.IGNORECASE
    )
    max_budget_minor: Optional[int] = None
    budget_band: Optional[BudgetBand] = None
    if budget_match:
        inr_val = int(budget_match.group(1))
        if inr_val > 0:
            max_budget_minor = inr_val * 100
            budget_band = _budget_band_for_inr(inr_val)

    cuisines: List[str] = []
    for kw, slug in CUISINE_KEYWORDS:
        if kw in lower and slug not in cuisines:
            cuisines.append(slug)

    dietary_tags: List[str] = []
    for kw, tag in DIETARY_KEYWORDS:
        if re.search(rf"\b{re.escape(kw)}\b", lower) and tag not in dietary_tags:
            dietary_tags.append(tag)

    explicit_area: Optional[CampusZone] = None
    for kw, zone in ZONE_KEYWORDS:
        if kw in lower:
            explicit_area = zone
            break

    filters = DiscoveryFilterInput(
        budget_band=budget_band,
        max_budget_minor=max_budget_minor,
        cuisines=cuisines,
        dietary_tags=dietary_tags,
        area_id=explicit_area,
    )

    has_signal = bool(
        budget_band is not None
        or max_budget_minor is not None
        or cuisines
        or dietary_tags
        or filters.area_id is not None
    )

    if not has_signal:
        return AssistantInterpretResponse(
            intent=_pick_allowed_intent(
                [AssistantIntent.CLARIFY_TIME_WINDOW, AssistantIntent.FILTER_CUISINE],
                payload.allowed_intents,
            ),
            structured_filters=DiscoveryFilterInput(),
            clarification_needed=True,
            safe_response="Try specifying a budget, cuisine, or diet (for example: 'veg south indian under ₹100').",
        )

    desired: List[AssistantIntent] = []
    if budget_band is not None or max_budget_minor is not None:
        desired.append(AssistantIntent.FILTER_BUDGET)
    if dietary_tags:
        desired.append(AssistantIntent.FILTER_DIETARY)
    if cuisines:
        desired.append(AssistantIntent.FILTER_CUISINE)
    desired.append(AssistantIntent.CLARIFY_TIME_WINDOW)

    chosen_intent = _pick_allowed_intent(desired, payload.allowed_intents)
    parts: List[str] = []
    if dietary_tags:
        parts.append(", ".join(dietary_tags))
    if cuisines:
        parts.append(", ".join(c.replace("_", " ") for c in cuisines))
    if max_budget_minor is not None:
        parts.append(f"under ₹{max_budget_minor // 100}")
    if filters.area_id is not None:
        parts.append(f"near {filters.area_id.value.replace('_', ' ')}")

    summary = " ".join(parts) if parts else "matching"
    return AssistantInterpretResponse(
        intent=chosen_intent,
        structured_filters=filters,
        clarification_needed=False,
        safe_response=f"Applying discovery filters for {summary}.",
    )
