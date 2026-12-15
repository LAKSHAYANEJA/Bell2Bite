from __future__ import annotations

from datetime import date as DateType
from datetime import datetime
from enum import Enum
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ISO_TIMESTAMP_PATTERN = (
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$"
)
ISO_DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}$"
HHMM_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"
SLUG_PATTERN = r"^[a-z0-9_]+$"


class BudgetBand(str, Enum):
    UNDER_100 = "under_100"
    BAND_100_200 = "100_200"
    BAND_200_350 = "200_350"
    BAND_350_PLUS = "350_plus"


class Weekday(str, Enum):
    MON = "mon"
    TUE = "tue"
    WED = "wed"
    THU = "thu"
    FRI = "fri"
    SAT = "sat"
    SUN = "sun"


class CampusZone(str, Enum):
    NORTH_QUAD = "north_quad"
    SOUTH_GATE = "south_gate"
    CENTRAL_CANTEEN = "central_canteen"
    ENGINEERING_BLOCK = "engineering_block"
    HOSTEL_ZONE = "hostel_zone"
    LIBRARY_PLAZA = "library_plaza"


class UserRole(str, Enum):
    STUDENT = "student"
    PARTNER_VIEWER = "partner_viewer"
    ADMIN = "admin"


class UserStatus(str, Enum):
    ACTIVE = "active"
    SUSPENDED = "suspended"
    DELETED = "deleted"


class MealWindowStatus(str, Enum):
    CALCULATED = "calculated"
    FREE_DAY = "free_day"
    NO_TIMETABLE = "no_timetable"


class ShortGapReason(str, Enum):
    BELOW_SAFETY_BUFFER = "below_safety_buffer"
    TOO_SHORT_FOR_MEAL = "too_short_for_meal"


class OpenTableStatus(str, Enum):
    OPEN = "open"
    FULL = "full"
    CANCELLED = "cancelled"
    EXPIRED = "expired"
    COMPLETED = "completed"


class OpenTableVisibility(str, Enum):
    CAMPUS_OPT_IN = "campus_opt_in"
    INVITE_ONLY = "invite_only"


class JoinRequestStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


class JoinRequestDecision(str, Enum):
    ACCEPT = "accept"
    DECLINE = "decline"
    CANCEL = "cancel"


class InteractionEventType(str, Enum):
    RECOMMENDATION_VIEWED = "recommendation_viewed"
    RESTAURANT_CLICKED = "restaurant_clicked"
    FILTER_APPLIED = "filter_applied"
    OPEN_TABLE_CREATED = "open_table_created"
    JOIN_REQUEST_CREATED = "join_request_created"
    JOIN_REQUEST_ACCEPTED = "join_request_accepted"
    DINING_INTENT_COMPLETED = "dining_intent_completed"


class TimeBucket(str, Enum):
    BREAKFAST_08_10 = "breakfast_08_10"
    MIDDAY_10_12 = "midday_10_12"
    LUNCH_12_14 = "lunch_12_14"
    AFTERNOON_14_16 = "afternoon_14_16"
    EVENING_16_19 = "evening_16_19"
    DINNER_19_22 = "dinner_19_22"
    LATE_22_00 = "late_22_00"


class DataSourceType(str, Enum):
    CONSENTED_TELEMETRY = "consented_telemetry"
    SYNTHETIC_DEMO = "synthetic_demo"
    CAMPUS_SURVEY = "campus_survey"


class AggregateFreshness(str, Enum):
    RECENT_AGGREGATE = "recent_aggregate"
    STALE_AGGREGATE = "stale_aggregate"
    SYNTHETIC_FIXTURE = "synthetic_fixture"


class CountBand(str, Enum):
    BAND_10_24 = "10-24"
    BAND_25_49 = "25-49"
    BAND_50_99 = "50-99"
    BAND_100_PLUS = "100+"


class ProviderFreshness(str, Enum):
    PROVIDER_LIVE = "provider_live"
    PROVIDER_CACHED = "provider_cached"
    DEMO_FIXTURE = "demo_fixture"
    PROVIDER_UNAVAILABLE = "provider_unavailable"


class ScoreBand(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ReasonCode(str, Enum):
    FITS_TIME_WINDOW = "fits_time_window"
    WITHIN_BUDGET = "within_budget"
    MATCHES_CUISINE = "matches_cuisine"
    MATCHES_DIETARY = "matches_dietary"
    NEAR_CAMPUS_ZONE = "near_campus_zone"
    FRESH_PROVIDER_DATA = "fresh_provider_data"
    CACHED_PROVIDER_DATA = "cached_provider_data"
    DEMO_FALLBACK_DATA = "demo_fallback_data"


class ErrorCode(str, Enum):
    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHENTICATED = "UNAUTHENTICATED"
    FORBIDDEN = "FORBIDDEN"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    RATE_LIMITED = "RATE_LIMITED"
    UPSTREAM_UNAVAILABLE = "UPSTREAM_UNAVAILABLE"
    UPSTREAM_TIMEOUT = "UPSTREAM_TIMEOUT"
    INTERNAL_ERROR = "INTERNAL_ERROR"


class AssistantIntent(str, Enum):
    FILTER_CUISINE = "filter_cuisine"
    FILTER_BUDGET = "filter_budget"
    FILTER_DIETARY = "filter_dietary"
    CLARIFY_TIME_WINDOW = "clarify_time_window"
    UNSUPPORTED = "unsupported"


IsoTimestampStr = Annotated[str, Field(pattern=ISO_TIMESTAMP_PATTERN)]
IsoDateStr = Annotated[str, Field(pattern=ISO_DATE_PATTERN)]
LocalTimeHHMM = Annotated[str, Field(pattern=HHMM_PATTERN)]
SlugStr = Annotated[str, Field(min_length=2, max_length=40, pattern=SLUG_PATTERN)]


class ContractModel(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class PaginationMeta(ContractModel):
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)
    total: int = Field(ge=0)
    has_more: bool


class ErrorDetail(ContractModel):
    field: str | None = None
    issue: str = Field(min_length=1)


class ErrorBody(ContractModel):
    code: ErrorCode
    message: str = Field(min_length=1)
    request_id: str = Field(min_length=1)
    details: list[ErrorDetail] = Field(default_factory=list)


class ApiErrorResponse(ContractModel):
    error: ErrorBody


class UserPreferences(ContractModel):
    cuisine_preferences: list[SlugStr] = Field(max_length=15)
    budget_band: BudgetBand
    max_budget_minor: int | None = Field(default=None, ge=0)
    currency: Literal["INR"] = "INR"
    dietary_preferences: list[SlugStr] = Field(max_length=15)
    default_safety_buffer_minutes: int = Field(ge=5, le=60)
    default_min_window_minutes: int = Field(ge=10, le=120)


class ConsentState(ContractModel):
    analytics_consent: bool
    analytics_consent_updated_at: IsoTimestampStr | None = None
    social_visibility_opt_in: bool
    ai_assist_consent: bool
    consent_version: str = Field(min_length=1)


class UserProfile(ContractModel):
    id: UUID
    display_name: str = Field(min_length=2, max_length=60)
    campus_zone_id: CampusZone | None = None
    role: UserRole
    status: UserStatus
    created_at: IsoTimestampStr


class MeResponse(ContractModel):
    user: UserProfile
    preferences: UserPreferences
    consent: ConsentState


class TimetableSlotInput(ContractModel):
    weekday: Weekday
    start_time: LocalTimeHHMM
    end_time: LocalTimeHHMM
    label: str = Field(min_length=1, max_length=80)
    course_code: str | None = Field(default=None, max_length=24)
    campus_zone: CampusZone | None = None
    is_active: bool = True

    @model_validator(mode="after")
    def validate_time_order(self) -> "TimetableSlotInput":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be strictly after start_time")
        return self


class TimetableSlot(ContractModel):
    id: UUID
    weekday: Weekday
    start_time: LocalTimeHHMM
    end_time: LocalTimeHHMM
    label: str = Field(min_length=1, max_length=80)
    course_code: str | None = None
    campus_zone: CampusZone | None = None
    is_active: bool


class TimetableResponse(ContractModel):
    user_id: UUID
    timezone: str = Field(min_length=1)
    safety_buffer_minutes: int = Field(ge=5, le=60)
    min_window_minutes: int = Field(ge=10, le=120)
    timetable_version: int = Field(ge=0)
    updated_at: IsoTimestampStr | None = None
    slots: list[TimetableSlot]


class PutTimetableRequest(ContractModel):
    timezone: str = Field(min_length=1, max_length=64)
    safety_buffer_minutes: int | None = Field(default=None, ge=5, le=60)
    min_window_minutes: int | None = Field(default=None, ge=10, le=120)
    expected_version: int | None = Field(default=None, ge=0)
    slots: list[TimetableSlotInput] = Field(max_length=120)


class MealWindow(ContractModel):
    id: str = Field(min_length=1)
    start: LocalTimeHHMM
    end: LocalTimeHHMM
    start_at: IsoTimestampStr
    end_at: IsoTimestampStr
    available_minutes: int = Field(ge=0)
    next_class_at: LocalTimeHHMM | None = None
    next_class_start_at: IsoTimestampStr | None = None
    next_class_label: str | None = None
    safety_buffer_minutes: int = Field(ge=0)
    calculation_version: Literal["1.0"] = "1.0"


class ShortGap(ContractModel):
    start: LocalTimeHHMM
    end: LocalTimeHHMM
    raw_minutes: int = Field(ge=0)
    usable_minutes: int = Field(ge=0)
    next_class_at: LocalTimeHHMM
    reason: ShortGapReason


class MealWindowsResponse(ContractModel):
    date: IsoDateStr
    timezone: str = Field(min_length=1)
    weekday: Weekday
    status: MealWindowStatus
    calculation_version: Literal["1.0"] = "1.0"
    timetable_version: int = Field(ge=0)
    cache_hit: bool
    computed_at: IsoTimestampStr
    windows: list[MealWindow]
    short_gaps: list[ShortGap]

    @field_validator("date")
    @classmethod
    def check_calendar_date(cls, value: str) -> str:
        DateType.fromisoformat(value)
        return value


class OpenTablePublicSummary(ContractModel):
    id: UUID
    title: str = Field(min_length=3, max_length=100)
    host_user_id: UUID
    host_display_name: str = Field(min_length=2, max_length=60)
    start_at: IsoTimestampStr
    end_at: IsoTimestampStr | None = None
    expires_at: IsoTimestampStr
    area_id: CampusZone
    area_label: str = Field(min_length=1)
    cuisine: SlugStr
    budget_band: BudgetBand
    capacity: int = Field(ge=2, le=12)
    seats_taken: int = Field(ge=1, le=12)
    remaining_seats: int = Field(ge=0, le=11)
    visibility: OpenTableVisibility
    house_rules: str | None = None
    status: OpenTableStatus
    viewer_is_host: bool
    viewer_request_status: JoinRequestStatus | None = None
    created_at: IsoTimestampStr


class JoinRequest(ContractModel):
    id: UUID
    open_table_id: UUID
    requester_id: UUID
    requester_display_name: str = Field(min_length=2, max_length=60)
    status: JoinRequestStatus
    note: str | None = None
    created_at: IsoTimestampStr
    decided_at: IsoTimestampStr | None = None


class OpenTableParticipant(ContractModel):
    user_id: UUID
    display_name: str = Field(min_length=2, max_length=60)
    role: Literal["host", "guest"]


class OpenTableDetail(OpenTablePublicSummary):
    venue_note: str | None = None
    accepted_participants: list[OpenTableParticipant]
    join_requests: list[JoinRequest]


class OpenTableListResponse(ContractModel):
    items: list[OpenTablePublicSummary]
    pagination: PaginationMeta
    sort: Literal["start_at_asc_id_asc"]


class CreateOpenTableRequest(ContractModel):
    title: str = Field(min_length=3, max_length=100)
    start_at: IsoTimestampStr
    end_at: IsoTimestampStr | None = None
    area_id: CampusZone
    cuisine: SlugStr
    budget_band: BudgetBand
    capacity: int = Field(ge=2, le=12)
    visibility: OpenTableVisibility = OpenTableVisibility.CAMPUS_OPT_IN
    house_rules: str | None = Field(default=None, max_length=280)
    venue_note: str | None = Field(default=None, max_length=280)


class CreateJoinRequest(ContractModel):
    note: str | None = Field(default=None, max_length=200)


class DecideJoinRequest(ContractModel):
    decision: JoinRequestDecision


class FoodInteractionEventInput(ContractModel):
    model_config = ConfigDict(extra="forbid")

    event_type: InteractionEventType
    coarse_area: CampusZone
    occurred_at: IsoTimestampStr | None = None
    cuisine: SlugStr = "unspecified"
    budget_band: BudgetBand | None = None


class EventIngestResponse(ContractModel):
    recorded: bool
    event_id: UUID | None = None
    reason: Literal["recorded", "analytics_consent_not_granted"]
    time_bucket: TimeBucket | None = None
    coarse_area: CampusZone


class CraveGraphInsightItem(ContractModel):
    id: UUID
    period: str = Field(min_length=1)
    cohort_key: str = Field(min_length=1)
    coarse_area: CampusZone
    area_label: str = Field(min_length=1)
    cuisine: str = Field(min_length=1)
    time_bucket: TimeBucket
    budget_band: BudgetBand
    count_band: CountBand
    cohort_size_band: CountBand
    source: DataSourceType
    source_version: str = Field(min_length=1)
    is_synthetic: bool
    freshness: AggregateFreshness
    computed_at: IsoTimestampStr
    limitations: str = Field(min_length=1)


class SuppressionSummary(ContractModel):
    min_cohort_threshold: int = Field(ge=10)
    suppressed_buckets_count: int = Field(ge=0)
    note: str = Field(min_length=1)


class CraveGraphInsightsResponse(ContractModel):
    items: list[CraveGraphInsightItem]
    pagination: PaginationMeta
    sort: Literal["period_desc_cohort_asc"]
    suppression_summary: SuppressionSummary


class RestaurantCandidate(ContractModel):
    candidate_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    cuisines: list[SlugStr] = Field(min_length=1)
    dietary_tags: list[SlugStr]
    estimated_price_minor: int = Field(ge=0)
    currency: Literal["INR"] = "INR"
    budget_band: BudgetBand
    estimated_total_minutes: int = Field(gt=0)
    area_id: CampusZone
    is_available: bool
    freshness: ProviderFreshness
    provider_updated_at: IsoTimestampStr | None = None
    provider_url: str | None = None


class DiscoveryFilterInput(ContractModel):
    budget_band: BudgetBand | None = None
    max_budget_minor: int | None = Field(default=None, ge=0)
    cuisines: list[SlugStr] = Field(default_factory=list)
    dietary_tags: list[SlugStr] = Field(default_factory=list)
    area_id: CampusZone | None = None


class FreshnessContext(ContractModel):
    provider_mode: Literal["live_mcp", "demo_adapter", "unavailable"]
    fetched_at: IsoTimestampStr


class RankRecommendationsRequest(ContractModel):
    meal_window: MealWindow
    filters: DiscoveryFilterInput
    candidates: list[RestaurantCandidate]
    freshness_context: FreshnessContext


class RankedCandidate(ContractModel):
    candidate_id: str = Field(min_length=1)
    score_band: ScoreBand
    reason_codes: list[ReasonCode] = Field(min_length=1)
    estimated_total_minutes: int = Field(gt=0)
    freshness: ProviderFreshness


class RankRecommendationsResponse(ContractModel):
    ranked_candidates: list[RankedCandidate]
    model_version: str = Field(min_length=1)
    fallback_used: bool
    generated_at: IsoTimestampStr


class AssistantContext(ContractModel):
    available_minutes: int | None = Field(default=None, ge=0)
    campus_zone: CampusZone | None = None


class AssistantInterpretRequest(ContractModel):
    user_text: str = Field(min_length=1, max_length=400)
    allowed_context: AssistantContext
    allowed_intents: list[AssistantIntent] = Field(min_length=1)


class AssistantInterpretResponse(ContractModel):
    intent: AssistantIntent
    structured_filters: DiscoveryFilterInput
    clarification_needed: bool
    safe_response: str = Field(min_length=1)


class DiscoveryRestaurantItem(RestaurantCandidate):
    score_band: ScoreBand
    reason_codes: list[ReasonCode] = Field(min_length=1)
    fits_meal_window: bool


class DiscoveryRestaurantsResponse(ContractModel):
    date: IsoDateStr
    meal_window: MealWindow | None = None
    items: list[DiscoveryRestaurantItem]
    freshness: ProviderFreshness
    provider_mode: Literal["live_mcp", "demo_adapter", "unavailable"]
    model_version: str = Field(min_length=1)
    fallback_used: bool
    generated_at: IsoTimestampStr


def validate_iso_timestamp(value: str) -> datetime:
    return datetime.fromisoformat(value)
