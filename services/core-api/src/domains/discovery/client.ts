import {
  AssistantInterpretResponseSchema,
  RankRecommendationsResponseSchema,
  type AssistantIntent,
  type AssistantInterpretRequest,
  type AssistantInterpretResponse,
  type BudgetBand,
  type CampusZone,
  type DiscoveryRestaurantItem,
  type DiscoveryRestaurantsResponse,
  type MealWindow,
  type ProviderFreshness,
  type RankRecommendationsResponse,
  type ReasonCode,
  type RestaurantCandidate,
} from '@bell2bite/contracts';
import {
  createSwiggyFoodProviderClient,
  DEMO_CAMPUS_CANDIDATES,
} from '@bell2bite/swiggy-mcp';
import type { AppConfig } from '../../config.js';
import type { TelemetryRegistry } from '../../telemetry.js';

export const DEMO_FALLBACK_CATALOG: RestaurantCandidate[] = DEMO_CAMPUS_CANDIDATES;

export interface BoundedDownstreamClient {
  fetchCandidates(filters: {
    area_id?: CampusZone | null;
    cuisine?: string | null;
    budget_band?: BudgetBand | null;
  }): Promise<{
    candidates: RestaurantCandidate[];
    provider_mode: 'live_mcp' | 'demo_adapter' | 'unavailable';
    freshness: ProviderFreshness;
  }>;
  rankWithIntelligence(params: {
    mealWindow: MealWindow;
    filters: {
      budget_band?: BudgetBand | null;
      max_budget_minor?: number | null;
      cuisines: string[];
      dietary_tags: string[];
      area_id?: CampusZone | null;
    };
    candidates: RestaurantCandidate[];
    providerMode: 'live_mcp' | 'demo_adapter' | 'unavailable';
  }): Promise<RankRecommendationsResponse>;
  interpretWithIntelligence(
    request: AssistantInterpretRequest
  ): Promise<AssistantInterpretResponse>;
}

const BUDGET_ORDER: Record<BudgetBand, number> = {
  under_100: 1,
  '100_200': 2,
  '200_350': 3,
  '350_plus': 4,
};

const DISALLOWED_ASSISTANT_PATTERNS =
  /\b(order now|place order|pay|checkout|upi|card|wallet|refund|book table|approve request|delete timetable)\b/i;

export function deterministicFallbackRank(params: {
  mealWindow: MealWindow;
  filters: {
    budget_band?: BudgetBand | null;
    max_budget_minor?: number | null;
    cuisines: string[];
    dietary_tags: string[];
    area_id?: CampusZone | null;
  };
  candidates: RestaurantCandidate[];
}): RankRecommendationsResponse {
  const scored = params.candidates.map((c) => {
    const reasons: ReasonCode[] = [];
    let score = 0;

    if (c.is_available && c.estimated_total_minutes <= params.mealWindow.available_minutes) {
      reasons.push('fits_time_window');
      score += 3;
    }

    const withinBand =
      !params.filters.budget_band ||
      BUDGET_ORDER[c.budget_band] <= BUDGET_ORDER[params.filters.budget_band];
    const withinMinor =
      params.filters.max_budget_minor == null ||
      c.estimated_price_minor <= params.filters.max_budget_minor;
    if (withinBand && withinMinor) {
      reasons.push('within_budget');
      score += 2;
    }

    if (
      params.filters.cuisines.length > 0 &&
      c.cuisines.some((cu) => params.filters.cuisines.includes(cu))
    ) {
      reasons.push('matches_cuisine');
      score += 2;
    }

    if (
      params.filters.dietary_tags.length > 0 &&
      params.filters.dietary_tags.every((d) => c.dietary_tags.includes(d))
    ) {
      reasons.push('matches_dietary');
      score += 1;
    }

    if (params.filters.area_id && c.area_id === params.filters.area_id) {
      reasons.push('near_campus_zone');
      score += 1;
    }

    if (c.freshness === 'provider_live') {
      reasons.push('fresh_provider_data');
    } else if (c.freshness === 'provider_cached') {
      reasons.push('cached_provider_data');
    } else {
      reasons.push('demo_fallback_data');
    }

    const score_band = score >= 5 ? 'high' : score >= 3 ? 'medium' : 'low';
    return {
      score,
      item: {
        candidate_id: c.candidate_id,
        score_band,
        reason_codes: reasons,
        estimated_total_minutes: c.estimated_total_minutes,
        freshness: c.freshness,
      } as const,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.item.estimated_total_minutes - b.item.estimated_total_minutes
  );

  return {
    ranked_candidates: scored.map((s) => s.item),
    model_version: 'core-deterministic-fallback-v1',
    fallback_used: true,
    generated_at: new Date().toISOString(),
  };
}

function pickAllowedIntent(
  desired: AssistantIntent[],
  allowed: AssistantIntent[]
): AssistantIntent {
  for (const candidate of desired) {
    if (allowed.includes(candidate)) return candidate;
  }
  if (allowed.includes('clarify_time_window')) return 'clarify_time_window';
  return allowed[0];
}

export function deterministicFallbackInterpret(
  request: AssistantInterpretRequest
): AssistantInterpretResponse {
  const q = request.user_text.trim();
  if (DISALLOWED_ASSISTANT_PATTERNS.test(q)) {
    return {
      intent: pickAllowedIntent(['unsupported'], request.allowed_intents),
      structured_filters: { cuisines: [], dietary_tags: [] },
      clarification_needed: false,
      safe_response:
        'Assistant only sets discovery filters — it cannot place orders, pay, approve Open Tables, or edit your timetable.',
    };
  }

  const lower = q.toLowerCase();
  const budgetMatch = q.match(/(?:under|below|max|less than|<=|₹|rs\.?)\s*(\d{2,4})/i);
  const inrVal = budgetMatch ? Number(budgetMatch[1]) : null;
  const maxBudgetMinor = inrVal && inrVal > 0 ? inrVal * 100 : null;
  const budgetBand: BudgetBand | null =
    inrVal == null
      ? null
      : inrVal <= 100
        ? 'under_100'
        : inrVal <= 200
          ? '100_200'
          : inrVal <= 350
            ? '200_350'
            : '350_plus';

  const cuisinePairs: Array<[string, string]> = [
    ['south indian', 'south_indian'],
    ['dosa', 'south_indian'],
    ['idli', 'south_indian'],
    ['north indian', 'north_indian'],
    ['thali', 'north_indian'],
    ['bowl', 'bowls'],
    ['healthy', 'healthy'],
    ['salad', 'salads'],
    ['wrap', 'wraps'],
    ['roll', 'wraps'],
    ['biryani', 'biryani'],
    ['pizza', 'pizza'],
  ];
  const cuisines: string[] = [];
  for (const [kw, slug] of cuisinePairs) {
    if (lower.includes(kw) && !cuisines.includes(slug)) {
      cuisines.push(slug);
    }
  }

  const dietaryPairs: Array<[string, string]> = [
    ['vegan', 'vegan'],
    ['jain', 'jain'],
    ['eggetarian', 'eggetarian'],
    ['high protein', 'high_protein'],
    ['protein', 'high_protein'],
    ['vegetarian', 'veg'],
    ['veg', 'veg'],
  ];
  const dietaryTags: string[] = [];
  for (const [kw, tag] of dietaryPairs) {
    if (new RegExp(`\\b${kw}\\b`, 'i').test(lower) && !dietaryTags.includes(tag)) {
      dietaryTags.push(tag);
    }
  }

  const zonePairs: Array<[string, CampusZone]> = [
    ['south gate', 'south_gate'],
    ['north quad', 'north_quad'],
    ['central canteen', 'central_canteen'],
    ['canteen', 'central_canteen'],
    ['engineering', 'engineering_block'],
    ['hostel', 'hostel_zone'],
    ['library', 'library_plaza'],
  ];
  let areaId: CampusZone | null = null;
  for (const [kw, zone] of zonePairs) {
    if (lower.includes(kw)) {
      areaId = zone;
      break;
    }
  }

  const hasSignal =
    budgetBand !== null ||
    maxBudgetMinor !== null ||
    cuisines.length > 0 ||
    dietaryTags.length > 0 ||
    areaId !== null;

  if (!hasSignal) {
    return {
      intent: pickAllowedIntent(
        ['clarify_time_window', 'filter_cuisine'],
        request.allowed_intents
      ),
      structured_filters: { cuisines: [], dietary_tags: [] },
      clarification_needed: true,
      safe_response:
        "Try specifying a budget, cuisine, or diet (for example: 'veg south indian under ₹100').",
    };
  }

  const desired: AssistantIntent[] = [];
  if (budgetBand !== null || maxBudgetMinor !== null) desired.push('filter_budget');
  if (dietaryTags.length > 0) desired.push('filter_dietary');
  if (cuisines.length > 0) desired.push('filter_cuisine');
  desired.push('clarify_time_window');

  return {
    intent: pickAllowedIntent(desired, request.allowed_intents),
    structured_filters: {
      budget_band: budgetBand,
      max_budget_minor: maxBudgetMinor,
      cuisines,
      dietary_tags: dietaryTags,
      area_id: areaId,
    },
    clarification_needed: false,
    safe_response: 'Applied safe discovery filters (deterministic fallback).',
  };
}

export function createDownstreamClient(
  config: AppConfig,
  telemetry: TelemetryRegistry
): BoundedDownstreamClient {
  let consecutiveFailures = 0;
  let circuitOpenUntilMs = 0;

  const adapterUrl =
    config.FOOD_PROVIDER_ADAPTER_URL.trim() || config.SWIGGY_MCP_URL.trim();
  const providerClient = createSwiggyFoodProviderClient({
    adapterUrl,
    authToken: config.SWIGGY_MCP_TOKEN,
    timeoutMs: config.FOOD_PROVIDER_TIMEOUT_MS,
  });

  return {
    async fetchCandidates(filters) {
      const startHr = process.hrtime.bigint();
      const result = await providerClient.searchNormalized(filters);
      const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;

      if (!adapterUrl) {
        telemetry.providerCallDurationMs.observe(
          { mode: 'demo_adapter', outcome: 'demo_fallback' },
          elapsedMs
        );
      } else if (result.provider_mode === 'unavailable') {
        telemetry.providerCallDurationMs.observe(
          { mode: 'unavailable', outcome: 'fallback' },
          elapsedMs
        );
      } else {
        telemetry.providerCallDurationMs.observe(
          { mode: result.provider_mode, outcome: 'success' },
          elapsedMs
        );
      }

      return {
        candidates: result.candidates,
        provider_mode: result.provider_mode,
        freshness: result.freshness,
      };
    },

    async rankWithIntelligence(params) {
      const now = Date.now();
      const startHr = process.hrtime.bigint();

      if (now < circuitOpenUntilMs) {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        telemetry.intelligenceCallDurationMs.observe(
          { outcome: 'circuit_open' },
          elapsedMs
        );
        return deterministicFallbackRank(params);
      }

      try {
        const res = await fetch(
          `${config.INTELLIGENCE_BASE_URL.replace(/\/$/, '')}/v1/recommendations/rank`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              meal_window: params.mealWindow,
              filters: params.filters,
              candidates: params.candidates,
              freshness_context: {
                provider_mode: params.providerMode,
                fetched_at: new Date().toISOString(),
              },
            }),
            signal: AbortSignal.timeout(config.INTELLIGENCE_TIMEOUT_MS),
          }
        );

        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        if (!res.ok) {
          throw new Error(`Intelligence HTTP ${res.status}`);
        }
        const json = await res.json();
        const parsed = RankRecommendationsResponseSchema.parse(json);
        consecutiveFailures = 0;
        telemetry.intelligenceCallDurationMs.observe({ outcome: 'success' }, elapsedMs);
        return parsed;
      } catch (err) {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        consecutiveFailures += 1;
        if (consecutiveFailures >= config.INTELLIGENCE_CIRCUIT_BREAKER_THRESHOLD) {
          circuitOpenUntilMs = Date.now() + config.INTELLIGENCE_CIRCUIT_BREAKER_RESET_MS;
        }
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        telemetry.intelligenceCallDurationMs.observe(
          { outcome: isTimeout ? 'timeout' : 'fallback' },
          elapsedMs
        );
        return deterministicFallbackRank(params);
      }
    },

    async interpretWithIntelligence(request) {
      const now = Date.now();
      const startHr = process.hrtime.bigint();

      if (now < circuitOpenUntilMs) {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        telemetry.intelligenceCallDurationMs.observe(
          { outcome: 'circuit_open' },
          elapsedMs
        );
        return deterministicFallbackInterpret(request);
      }

      try {
        const res = await fetch(
          `${config.INTELLIGENCE_BASE_URL.replace(/\/$/, '')}/v1/assistant/interpret`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request),
            signal: AbortSignal.timeout(config.INTELLIGENCE_TIMEOUT_MS),
          }
        );

        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        if (!res.ok) {
          throw new Error(`Intelligence HTTP ${res.status}`);
        }
        const json = await res.json();
        const parsed = AssistantInterpretResponseSchema.parse(json);
        consecutiveFailures = 0;
        telemetry.intelligenceCallDurationMs.observe({ outcome: 'success' }, elapsedMs);
        return parsed;
      } catch (err) {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        consecutiveFailures += 1;
        if (consecutiveFailures >= config.INTELLIGENCE_CIRCUIT_BREAKER_THRESHOLD) {
          circuitOpenUntilMs = Date.now() + config.INTELLIGENCE_CIRCUIT_BREAKER_RESET_MS;
        }
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        telemetry.intelligenceCallDurationMs.observe(
          { outcome: isTimeout ? 'timeout' : 'fallback' },
          elapsedMs
        );
        return deterministicFallbackInterpret(request);
      }
    },
  };
}

export function mergeDiscoveryResults(params: {
  date: string;
  mealWindow: MealWindow | null;
  candidates: RestaurantCandidate[];
  ranked: RankRecommendationsResponse | null;
  providerMode: 'live_mcp' | 'demo_adapter' | 'unavailable';
  freshness: ProviderFreshness;
}): DiscoveryRestaurantsResponse {
  if (!params.mealWindow || !params.ranked) {
    return {
      date: params.date,
      meal_window: null,
      items: [],
      freshness: params.freshness,
      provider_mode: params.providerMode,
      model_version: 'core-deterministic-fallback-v1',
      fallback_used: true,
      generated_at: new Date().toISOString(),
    };
  }

  const byId = new Map(params.candidates.map((c) => [c.candidate_id, c]));
  const items: DiscoveryRestaurantItem[] = [];

  for (const r of params.ranked.ranked_candidates) {
    const base = byId.get(r.candidate_id);
    if (!base) continue;
    items.push({
      ...base,
      score_band: r.score_band,
      reason_codes: r.reason_codes,
      fits_meal_window:
        base.is_available &&
        r.estimated_total_minutes <= params.mealWindow.available_minutes,
    });
  }

  return {
    date: params.date,
    meal_window: params.mealWindow,
    items,
    freshness: params.freshness,
    provider_mode: params.providerMode,
    model_version: params.ranked.model_version,
    fallback_used: params.ranked.fallback_used,
    generated_at: params.ranked.generated_at,
  };
}
