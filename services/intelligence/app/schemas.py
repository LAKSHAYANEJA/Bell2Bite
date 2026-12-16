from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class MealWindowInput(BaseModel):
    usable_minutes: int = Field(ge=0, default=35)
    safety_buffer_minutes: int = Field(ge=0, default=10)


class PreferencesInput(BaseModel):
    dietary: str = "ALL"
    budget_band_inr: int = Field(gt=0, default=160)
    favorite_cuisines: List[str] = Field(default_factory=list)


class FilterInput(BaseModel):
    max_budget_inr: Optional[int] = None
    cuisine: Optional[str] = None
    veg_only: Optional[bool] = None
    max_eta_minutes: Optional[int] = None


class CandidateInput(BaseModel):
    id: str
    restaurant_name: str
    area_zone: str
    cuisines: List[str]
    is_veg_friendly: bool
    rating: float = 4.0
    prep_minutes: int = Field(ge=0)
    delivery_minutes: int = Field(ge=0)
    distance_km: float = Field(ge=0)
    price_for_one_inr: int = Field(gt=0)
    is_available: bool = True
    unavailable_reason: Optional[str] = None
    source_mode: str = "demo_swiggy_adapter"
    freshness_label: str = "Demo Fixture"
    fetched_at: str = ""
    swiggy_deeplink: Optional[str] = None
    menu_highlights: list = Field(default_factory=list)


class RankRequest(BaseModel):
    meal_window: MealWindowInput
    preferences: PreferencesInput
    filters: FilterInput = Field(default_factory=FilterInput)
    candidates: List[CandidateInput] = Field(default_factory=list)


class RankedCandidateOut(CandidateInput):
    rank: int
    score: int
    score_band: Literal["HIGH", "GOOD", "TIGHT"]
    fits_window: bool
    total_eta_minutes: int
    buffer_remaining_minutes: int
    reason_codes: List[str]
    reason_labels: List[str]


class RankResponse(BaseModel):
    ranked_candidates: List[RankedCandidateOut]
    model_version: str = "bell2bite-deterministic-v1"
    generated_at: str
    fallback_used: bool = True


class InterpretRequest(BaseModel):
    query_text: str = Field(min_length=1, max_length=240)
    allowed_context: str = "bell2bite_discovery"


class InterpretResponse(BaseModel):
    intent: Literal["filter_food", "find_quick_bite", "find_open_table", "unsupported"]
    filters: FilterInput
    clarification_needed: bool = False
    clarification_prompt: Optional[str] = None
    safe_message: str
    fallback_used: bool = True
