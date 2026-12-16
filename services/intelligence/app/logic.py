import re
from datetime import datetime, timezone, timedelta
from typing import List

from .schemas import (
    CandidateInput,
    FilterInput,
    InterpretResponse,
    MealWindowInput,
    PreferencesInput,
    RankedCandidateOut,
)

IST = timezone(timedelta(hours=5, minutes=30))

DISALLOWED_TRANSACTION_PATTERNS = re.compile(
    r"\b(order now|place order|pay|checkout|upi|card|book table|approve request|delete timetable)\b",
    re.IGNORECASE,
)


def now_ist_iso() -> str:
    return datetime.now(IST).isoformat(timespec="seconds")


def rank_candidates_deterministic(
    meal_window: MealWindowInput,
    preferences: PreferencesInput,
    filters: FilterInput,
    candidates: List[CandidateInput],
) -> List[RankedCandidateOut]:
    """Deterministically rank food candidates by meal-window fit, budget, cuisine, diet, and availability."""
    effective_budget = filters.max_budget_inr or preferences.budget_band_inr
    veg_required = (
        filters.veg_only
        if filters.veg_only is not None
        else preferences.dietary in {"VEG", "VEGAN", "JAIN"}
    )
    max_eta = filters.max_eta_minutes or meal_window.usable_minutes

    scored: List[RankedCandidateOut] = []
    for c in candidates:
        total_eta = c.prep_minutes + c.delivery_minutes
        buffer_remaining = meal_window.usable_minutes - total_eta
        fits_window = c.is_available and total_eta <= max_eta and buffer_remaining >= 0

        score = 50
        reasons_codes: List[str] = []
        reason_labels: List[str] = []

        if not c.is_available:
            score -= 45
            reasons_codes.append("KITCHEN_UNAVAILABLE")
            reason_labels.append("Currently paused")
        elif fits_window:
            score += 24 if buffer_remaining >= 10 else 14
            reasons_codes.append("FITS_WINDOW")
            reason_labels.append(f"Fits window (+{buffer_remaining}m spare)")
        else:
            score -= 22
            reasons_codes.append("EXCEEDS_WINDOW")
            reason_labels.append(f"Too tight ({total_eta}m > {meal_window.usable_minutes}m)")

        if c.price_for_one_inr <= effective_budget:
            score += 14
            reasons_codes.append("WITHIN_BUDGET")
            reason_labels.append(f"Under ₹{effective_budget}")
        else:
            score -= 10

        if veg_required:
            if c.is_veg_friendly:
                score += 8
                reasons_codes.append("DIET_MATCH")
                reason_labels.append("Veg friendly")
            else:
                score -= 25

        preferred_set = {x.lower() for x in preferences.favorite_cuisines}
        cand_cuisines = {x.lower() for x in c.cuisines}
        if filters.cuisine and filters.cuisine.lower() not in cand_cuisines:
            score -= 14
        elif preferred_set & cand_cuisines:
            score += 8
            reasons_codes.append("CUISINE_MATCH")
            reason_labels.append("Matches favorites")

        if c.distance_km <= 1.0:
            score += 5
            reasons_codes.append("NEAR_CAMPUS")
            reason_labels.append(f"{c.distance_km:.1f} km away")

        if c.rating >= 4.5:
            score += 3

        clamped = max(0, min(100, score))
        band = "HIGH" if clamped >= 80 and fits_window else ("GOOD" if clamped >= 60 and c.is_available else "TIGHT")

        scored.append(
            RankedCandidateOut(
                **c.model_dump(),
                rank=0,
                score=clamped,
                score_band=band,
                fits_window=fits_window,
                total_eta_minutes=total_eta,
                buffer_remaining_minutes=buffer_remaining,
                reason_codes=reasons_codes,
                reason_labels=reason_labels[:3],
            )
        )

    scored.sort(key=lambda item: (item.is_available, item.fits_window, item.score), reverse=True)
    for idx, item in enumerate(scored, start=1):
        item.rank = idx
    return scored


def interpret_query_deterministic(query_text: str) -> InterpretResponse:
    """Safely parse natural-language food/table filters without transaction execution authority."""
    q = query_text.strip()
    if DISALLOWED_TRANSACTION_PATTERNS.search(q):
        return InterpretResponse(
            intent="unsupported",
            filters=FilterInput(),
            clarification_needed=False,
            safe_message="Assistant only sets discovery filters — it cannot place orders, process payments, or modify timetables.",
            fallback_used=True,
        )

    budget_match = re.search(r"(?:under|below|max|₹|rs\.?)\s*(\d{2,3})", q, re.IGNORECASE)
    eta_match = re.search(r"(\d{1,2})\s*(?:min|mins|minutes)", q, re.IGNORECASE)
    veg_only = True if re.search(r"\b(veg|vegetarian|vegan)\b", q, re.IGNORECASE) else None

    cuisine = None
    for kw, label in [
        ("dosa", "South Indian"),
        ("south indian", "South Indian"),
        ("bowl", "Bowls"),
        ("roll", "Wraps"),
        ("wrap", "Wraps"),
        ("biryani", "Biryani"),
        ("salad", "Salads"),
    ]:
        if kw in q.lower():
            cuisine = label
            break

    if re.search(r"\b(open table|group|afterclass|join|split)\b", q, re.IGNORECASE):
        return InterpretResponse(
            intent="find_open_table",
            filters=FilterInput(
                max_budget_inr=int(budget_match.group(1)) if budget_match else None,
                cuisine=cuisine,
                veg_only=veg_only,
            ),
            safe_message="Showing matching AFTERCLASS Open Tables based on your criteria.",
            fallback_used=True,
        )

    parsed_filters = FilterInput(
        max_budget_inr=int(budget_match.group(1)) if budget_match else None,
        cuisine=cuisine,
        veg_only=veg_only,
        max_eta_minutes=int(eta_match.group(1)) if eta_match else None,
    )
    has_any = any(v is not None for v in parsed_filters.model_dump().values())

    if not has_any:
        return InterpretResponse(
            intent="filter_food",
            filters=parsed_filters,
            clarification_needed=True,
            clarification_prompt="Try adding a budget, time, or food type (e.g. 'veg under 140 in 25 min' or 'south indian').",
            safe_message="No strict filter detected; showing full schedule-ranked feed.",
            fallback_used=True,
        )

    intent = "find_quick_bite" if parsed_filters.max_eta_minutes else "filter_food"
    return InterpretResponse(
        intent=intent,
        filters=parsed_filters,
        clarification_needed=False,
        safe_message="Applied deterministic discovery filters.",
        fallback_used=True,
    )
