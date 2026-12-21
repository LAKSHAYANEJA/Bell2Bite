import { z } from 'zod';
import {
  ProviderFreshnessEnum,
  RestaurantCandidateSchema,
  type BudgetBand,
  type CampusZone,
  type ProviderFreshness,
  type RestaurantCandidate,
} from '@bell2bite/contracts';

export type AdapterErrorCode =
  | 'unavailable'
  | 'rate_limited'
  | 'invalid_request'
  | 'unauthorised'
  | 'timeout';

export interface SwiggyAdapterResult<T> {
  ok: boolean;
  source_mode: 'swiggy_mcp' | 'demo_swiggy_adapter';
  is_live: boolean;
  freshness_label: string;
  fetched_at: string;
  latency_ms: number;
  data?: T;
  error?: {
    code: AdapterErrorCode;
    message: string;
  };
}

export interface NormalizedProviderSearchResult {
  candidates: RestaurantCandidate[];
  provider_mode: 'live_mcp' | 'demo_adapter' | 'unavailable';
  freshness: ProviderFreshness;
  error_code?: AdapterErrorCode;
}

export interface SwiggyFoodAdapter {
  searchRestaurants(params: {
    area: string;
    cuisine?: string;
    maxBudgetInr?: number;
  }): Promise<SwiggyAdapterResult<RestaurantCandidate[]>>;
}

export interface NormalizedProviderAdapter {
  searchNormalized(params: {
    area_id?: CampusZone | null;
    cuisine?: string | null;
    budget_band?: BudgetBand | null;
  }): Promise<NormalizedProviderSearchResult>;
}

const UpstreamEnvelopeSchema = z.object({
  provider_mode: z.enum(['live_mcp', 'demo_adapter']).optional(),
  freshness: ProviderFreshnessEnum.optional(),
  items: z.array(RestaurantCandidateSchema).optional(),
});

export function buildDemoCampusCandidates(
  updatedAtIso = new Date().toISOString()
): RestaurantCandidate[] {
  return [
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
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
    {
      candidate_id: 'rest_456',
      name: 'Quad Bowl Bar',
      cuisines: ['bowls', 'healthy'],
      dietary_tags: ['veg', 'vegan', 'high_protein'],
      estimated_price_minor: 16000,
      currency: 'INR',
      budget_band: '100_200',
      estimated_total_minutes: 28,
      area_id: 'north_quad',
      is_available: true,
      freshness: 'demo_fixture',
      provider_updated_at: updatedAtIso,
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
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
    {
      candidate_id: 'cand_dosa_hub',
      name: 'Madras Express Tiffins',
      cuisines: ['south_indian'],
      dietary_tags: ['veg'],
      estimated_price_minor: 9900,
      currency: 'INR',
      budget_band: 'under_100',
      estimated_total_minutes: 16,
      area_id: 'engineering_block',
      is_available: true,
      freshness: 'demo_fixture',
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
    {
      candidate_id: 'cand_wrap_craft',
      name: 'RollCraft Wraps & Subs',
      cuisines: ['wraps'],
      dietary_tags: ['veg', 'high_protein'],
      estimated_price_minor: 14900,
      currency: 'INR',
      budget_band: '100_200',
      estimated_total_minutes: 26,
      area_id: 'library_plaza',
      is_available: true,
      freshness: 'demo_fixture',
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
    {
      candidate_id: 'cand_salad_bar',
      name: 'CrispBox Cold Salads',
      cuisines: ['salads', 'healthy'],
      dietary_tags: ['veg', 'vegan'],
      estimated_price_minor: 17500,
      currency: 'INR',
      budget_band: '100_200',
      estimated_total_minutes: 20,
      area_id: 'north_quad',
      is_available: true,
      freshness: 'demo_fixture',
      provider_updated_at: updatedAtIso,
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
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
    {
      candidate_id: 'cand_biryani_slow',
      name: 'Nawab Handi Biryani',
      cuisines: ['biryani', 'north_indian'],
      dietary_tags: ['eggetarian'],
      estimated_price_minor: 22900,
      currency: 'INR',
      budget_band: '200_350',
      estimated_total_minutes: 48,
      area_id: 'hostel_zone',
      is_available: true,
      freshness: 'demo_fixture',
      provider_updated_at: updatedAtIso,
      provider_url: null,
    },
  ];
}

export const DEMO_CAMPUS_CANDIDATES: RestaurantCandidate[] =
  buildDemoCampusCandidates('2026-12-15T07:00:00Z');

export function mapUpstreamError(statusOrMsg: number | string): AdapterErrorCode {
  if (typeof statusOrMsg === 'number') {
    if (statusOrMsg === 401 || statusOrMsg === 403) return 'unauthorised';
    if (statusOrMsg === 429) return 'rate_limited';
    if (statusOrMsg === 400 || statusOrMsg === 422) return 'invalid_request';
    if (statusOrMsg === 408 || statusOrMsg === 504) return 'timeout';
    return 'unavailable';
  }
  const lower = statusOrMsg.toLowerCase();
  if (lower.includes('timeout') || lower.includes('abort')) return 'timeout';
  if (lower.includes('401') || lower.includes('403') || lower.includes('auth')) return 'unauthorised';
  if (lower.includes('429') || lower.includes('rate')) return 'rate_limited';
  if (lower.includes('400') || lower.includes('invalid')) return 'invalid_request';
  return 'unavailable';
}

/**
 * Clearly labelled DemoSwiggyAdapter used when live Swiggy MCP credentials/tools are not enabled.
 * Never claims simulated data as live Swiggy API responses.
 */
export class DemoSwiggyAdapter implements SwiggyFoodAdapter, NormalizedProviderAdapter {
  constructor(private readonly fixtureCandidates?: RestaurantCandidate[]) {}

  async searchNormalized(params: {
    area_id?: CampusZone | null;
    cuisine?: string | null;
    budget_band?: BudgetBand | null;
  }): Promise<NormalizedProviderSearchResult> {
    const catalog = this.fixtureCandidates ?? buildDemoCampusCandidates();
    const filtered = catalog.filter((c) => {
      if (params.cuisine && !c.cuisines.includes(params.cuisine)) return false;
      return true;
    });

    return {
      candidates: filtered,
      provider_mode: 'demo_adapter',
      freshness: 'demo_fixture',
    };
  }

  async searchRestaurants(params: {
    area: string;
    cuisine?: string;
    maxBudgetInr?: number;
  }): Promise<SwiggyAdapterResult<RestaurantCandidate[]>> {
    const start = Date.now();
    if (!params.area || params.area.trim().length === 0) {
      return {
        ok: false,
        source_mode: 'demo_swiggy_adapter',
        is_live: false,
        freshness_label: 'Demo Fixture • Invalid Query',
        fetched_at: new Date().toISOString(),
        latency_ms: Date.now() - start,
        error: { code: 'invalid_request', message: 'Campus/area parameter is required.' },
      };
    }

    const catalog = this.fixtureCandidates ?? buildDemoCampusCandidates();
    const maxMinor =
      params.maxBudgetInr !== undefined ? Math.round(params.maxBudgetInr * 100) : null;
    const cuisineNeedle = params.cuisine?.trim().toLowerCase();

    const filtered = catalog.filter((c) => {
      if (cuisineNeedle && !c.cuisines.some((cu) => cu.toLowerCase() === cuisineNeedle)) {
        return false;
      }
      if (maxMinor !== null && c.estimated_price_minor > maxMinor) {
        return false;
      }
      return true;
    });

    return {
      ok: true,
      source_mode: 'demo_swiggy_adapter',
      is_live: false,
      freshness_label: 'DemoSwiggyAdapter • Synthetic Campus Fixture',
      fetched_at: new Date().toISOString(),
      latency_ms: Date.now() - start,
      data: filtered,
    };
  }
}

/**
 * Bounded HTTP Swiggy MCP bridge adapter with Zod validation and safe fallback on outage.
 */
export class HttpSwiggyMcpAdapter implements NormalizedProviderAdapter {
  constructor(
    private readonly options: {
      baseUrl: string;
      authToken?: string;
      timeoutMs?: number;
      fallbackCandidates?: RestaurantCandidate[];
    }
  ) {}

  async searchNormalized(params: {
    area_id?: CampusZone | null;
    cuisine?: string | null;
    budget_band?: BudgetBand | null;
  }): Promise<NormalizedProviderSearchResult> {
    try {
      const url = new URL('/v1/provider/restaurants', this.options.baseUrl);
      if (params.area_id) url.searchParams.set('area_id', params.area_id);
      if (params.cuisine) url.searchParams.set('cuisine', params.cuisine);
      if (params.budget_band) url.searchParams.set('budget_band', params.budget_band);

      const headers: Record<string, string> = { Accept: 'application/json' };
      if (this.options.authToken?.trim()) {
        headers.Authorization = `Bearer ${this.options.authToken.trim()}`;
      }

      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 1200),
      });

      if (!res.ok) {
        const code = mapUpstreamError(res.status);
        throw Object.assign(new Error(`Provider HTTP ${res.status}`), { code });
      }

      const raw = await res.json();
      const envelope = UpstreamEnvelopeSchema.safeParse(raw);
      const candidateList = Array.isArray(raw)
        ? z.array(RestaurantCandidateSchema).parse(raw)
        : z.array(RestaurantCandidateSchema).parse(envelope.success ? (envelope.data.items ?? []) : []);

      return {
        candidates: candidateList,
        provider_mode: envelope.success ? (envelope.data.provider_mode ?? 'live_mcp') : 'live_mcp',
        freshness: envelope.success ? (envelope.data.freshness ?? 'provider_live') : 'provider_live',
      };
    } catch (err) {
      const code: AdapterErrorCode =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? (err.code as AdapterErrorCode)
          : mapUpstreamError(err instanceof Error ? err.message : 'unavailable');
      const fallback = (this.options.fallbackCandidates ?? buildDemoCampusCandidates()).map(
        (c) => ({
          ...c,
          freshness: 'provider_unavailable' as const,
        })
      );
      return {
        candidates: fallback,
        provider_mode: 'unavailable',
        freshness: 'provider_unavailable',
        error_code: code,
      };
    }
  }
}

export {
  buildSwiggyAuthorizeUrl,
  discoverSwiggyOAuthMetadata,
  exchangeSwiggyAuthCode,
  generatePkcePair,
  refreshSwiggyAccessToken,
  registerSwiggyOAuthClient,
  SwiggyMcpJsonRpcClient,
  type McpToolDefinition,
  type SwiggyMcpSearchResult,
  type SwiggyOAuthServerMetadata,
  type SwiggyOAuthTokenResponse,
  type SwiggyRegisteredClient,
} from './mcp-protocol.js';

export function createSwiggyFoodProviderClient(options: {
  adapterUrl?: string;
  authToken?: string;
  timeoutMs?: number;
  fallbackCandidates?: RestaurantCandidate[];
}): NormalizedProviderAdapter {
  const url = options.adapterUrl?.trim();
  if (url) {
    return new HttpSwiggyMcpAdapter({
      baseUrl: url,
      authToken: options.authToken,
      timeoutMs: options.timeoutMs,
      fallbackCandidates: options.fallbackCandidates,
    });
  }
  return new DemoSwiggyAdapter(options.fallbackCandidates);
}
