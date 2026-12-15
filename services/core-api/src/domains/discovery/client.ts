import {
  RankRecommendationsResponseSchema,
  RestaurantCandidateSchema,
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
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import type { TelemetryRegistry } from '../../telemetry.js';

const DEMO_FALLBACK_CATALOG: RestaurantCandidate[] = [
  {
    candidate_id: 'rest_123',
    name: 'Udupi Campus Express',
    cuisines: ['south_indian'],
    dietary_tags: ['veg'],
    estimated_price_minor: 9000,
    currency: 'INR',
    budget_band: 'under_100',
    estimated_total_minutes: 22,
    area_id: 'south_gate',
    is_available: true,
    freshness: 'demo_fixture',
    provider_updated_at: '2026-12-15T07:00:00Z',
    provider_url: null,
  },
  {
    candidate_id: 'rest_456',
    name: 'Quad Bowl Bar',
    cuisines: ['bowls', 'healthy'],
    dietary_tags: ['veg', 'vegan'],
    estimated_price_minor: 16000,
    currency: 'INR',
    budget_band: '100_200',
    estimated_total_minutes: 28,
    area_id: 'north_quad',
    is_available: true,
    freshness: 'demo_fixture',
    provider_updated_at: '2026-12-15T07:00:00Z',
    provider_url: null,
  },
  {
    candidate_id: 'rest_789',
    name: 'Central Thali Counter',
    cuisines: ['north_indian'],
    dietary_tags: ['veg', 'eggetarian'],
    estimated_price_minor: 14000,
    currency: 'INR',
    budget_band: '100_200',
    estimated_total_minutes: 18,
    area_id: 'central_canteen',
    is_available: true,
    freshness: 'demo_fixture',
    provider_updated_at: '2026-12-15T07:00:00Z',
    provider_url: null,
  },
  {
    candidate_id: 'rest_999',
    name: 'Slow Stone Pizzeria (Outside Short Window)',
    cuisines: ['pizza'],
    dietary_tags: ['veg'],
    estimated_price_minor: 36000,
    currency: 'INR',
    budget_band: '350_plus',
    estimated_total_minutes: 45,
    area_id: 'hostel_zone',
    is_available: true,
    freshness: 'demo_fixture',
    provider_updated_at: '2026-12-15T07:00:00Z',
    provider_url: null,
  },
];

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
}

const BUDGET_ORDER: Record<BudgetBand, number> = {
  under_100: 1,
  '100_200': 2,
  '200_350': 3,
  '350_plus': 4,
};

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

export function createDownstreamClient(
  config: AppConfig,
  telemetry: TelemetryRegistry
): BoundedDownstreamClient {
  let consecutiveFailures = 0;
  let circuitOpenUntilMs = 0;

  return {
    async fetchCandidates(filters) {
      const startHr = process.hrtime.bigint();
      if (!config.FOOD_PROVIDER_ADAPTER_URL) {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        telemetry.providerCallDurationMs.observe(
          { mode: 'demo_adapter', outcome: 'demo_fallback' },
          elapsedMs
        );
        return {
          candidates: DEMO_FALLBACK_CATALOG.filter((c) => {
            if (filters.cuisine && !c.cuisines.includes(filters.cuisine)) return false;
            return true;
          }),
          provider_mode: 'demo_adapter',
          freshness: 'demo_fixture',
        };
      }

      try {
        const url = new URL('/v1/provider/restaurants', config.FOOD_PROVIDER_ADAPTER_URL);
        if (filters.area_id) url.searchParams.set('area_id', filters.area_id);
        if (filters.cuisine) url.searchParams.set('cuisine', filters.cuisine);

        const res = await fetch(url, {
          signal: AbortSignal.timeout(config.FOOD_PROVIDER_TIMEOUT_MS),
        });
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        if (!res.ok) {
          telemetry.providerCallDurationMs.observe(
            { mode: 'live_mcp', outcome: 'error' },
            elapsedMs
          );
          throw new Error(`Provider HTTP ${res.status}`);
        }
        const json = await res.json();
        const parsed = z.array(RestaurantCandidateSchema).parse(json.items ?? json);
        const mode = (json.provider_mode as 'live_mcp' | 'demo_adapter') ?? 'live_mcp';
        const freshness = (json.freshness as ProviderFreshness) ?? 'provider_live';
        telemetry.providerCallDurationMs.observe(
          { mode, outcome: 'success' },
          elapsedMs
        );
        return { candidates: parsed, provider_mode: mode, freshness };
      } catch {
        const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
        telemetry.providerCallDurationMs.observe(
          { mode: 'unavailable', outcome: 'fallback' },
          elapsedMs
        );
        return {
          candidates: DEMO_FALLBACK_CATALOG.map((c) => ({
            ...c,
            freshness: 'provider_unavailable',
          })),
          provider_mode: 'unavailable',
          freshness: 'provider_unavailable',
        };
      }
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
