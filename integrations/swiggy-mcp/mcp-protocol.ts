import crypto from 'node:crypto';
import { z } from 'zod';
import {
  BudgetBandEnum,
  type BudgetBand,
  type CampusZone,
  type RestaurantCandidate,
} from '@bell2bite/contracts';

export interface SwiggyOAuthServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  scopes_supported: string[];
}

export interface SwiggyRegisteredClient {
  client_id: string;
  client_secret?: string;
}

export interface SwiggyOAuthTokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
}

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
}

export interface SwiggyMcpSearchResult {
  candidates: RestaurantCandidate[];
  provider_mode: 'live_mcp' | 'unavailable';
  freshness: 'provider_live' | 'provider_unavailable';
  tool_used?: string;
  error_code?: 'unavailable' | 'rate_limited' | 'unauthorised' | 'timeout' | 'invalid_request';
}

const DEFAULT_OAUTH_METADATA: SwiggyOAuthServerMetadata = {
  issuer: 'https://mcp.swiggy.com/auth',
  authorization_endpoint: 'https://mcp.swiggy.com/auth/authorize',
  token_endpoint: 'https://mcp.swiggy.com/auth/token',
  registration_endpoint: 'https://mcp.swiggy.com/auth/register',
  scopes_supported: ['mcp:tools', 'mcp:resources', 'mcp:prompts'],
};

let cachedOAuthMeta: { value: SwiggyOAuthServerMetadata; expiresAtMs: number } | null =
  null;

export async function discoverSwiggyOAuthMetadata(
  mcpBaseUrl = 'https://mcp.swiggy.com',
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<SwiggyOAuthServerMetadata> {
  if (cachedOAuthMeta && cachedOAuthMeta.expiresAtMs > Date.now()) {
    return cachedOAuthMeta.value;
  }
  try {
    const origin = new URL(mcpBaseUrl).origin;
    const res = await fetchImpl(`${origin}/.well-known/oauth-authorization-server`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<SwiggyOAuthServerMetadata>;
      if (json.authorization_endpoint && json.token_endpoint && json.registration_endpoint) {
        const value: SwiggyOAuthServerMetadata = {
          issuer: json.issuer ?? DEFAULT_OAUTH_METADATA.issuer,
          authorization_endpoint: json.authorization_endpoint,
          token_endpoint: json.token_endpoint,
          registration_endpoint: json.registration_endpoint,
          scopes_supported: Array.isArray(json.scopes_supported)
            ? json.scopes_supported
            : DEFAULT_OAUTH_METADATA.scopes_supported,
        };
        cachedOAuthMeta = { value, expiresAtMs: Date.now() + 3600_000 };
        return value;
      }
    }
  } catch {
    // Fall through to verified default metadata
  }
  return DEFAULT_OAUTH_METADATA;
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  const state = crypto.randomBytes(20).toString('base64url');
  return { codeVerifier, codeChallenge, state };
}

export async function registerSwiggyOAuthClient(params: {
  redirectUri: string;
  clientName?: string;
  mcpBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<SwiggyRegisteredClient> {
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const meta = await discoverSwiggyOAuthMetadata(params.mcpBaseUrl, fetchFn);
  const res = await fetchFn(meta.registration_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_name: params.clientName ?? 'Bell2Bite Campus Dining',
      redirect_uris: [params.redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools',
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Swiggy MCP OAuth client registration failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  const parsed = z
    .object({
      client_id: z.string().min(1),
      client_secret: z.string().optional(),
    })
    .parse(await res.json());
  return parsed;
}

export async function buildSwiggyAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  mcpBaseUrl?: string;
  resource?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const meta = await discoverSwiggyOAuthMetadata(params.mcpBaseUrl, params.fetchImpl);
  const url = new URL(meta.authorization_endpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', 'mcp:tools');
  if (params.resource) {
    url.searchParams.set('resource', params.resource);
  }
  return url.toString();
}

export async function exchangeSwiggyAuthCode(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
  redirectUri: string;
  mcpBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<SwiggyOAuthTokenResponse> {
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const meta = await discoverSwiggyOAuthMetadata(params.mcpBaseUrl, fetchFn);
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
  });
  const res = await fetchFn(meta.token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Swiggy OAuth token exchange failed (${res.status}): ${body.slice(0, 180)}`);
  }
  return (await res.json()) as SwiggyOAuthTokenResponse;
}

export async function refreshSwiggyAccessToken(params: {
  refreshToken: string;
  clientId: string;
  mcpBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<SwiggyOAuthTokenResponse> {
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const meta = await discoverSwiggyOAuthMetadata(params.mcpBaseUrl, fetchFn);
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
    client_id: params.clientId,
  });
  const res = await fetchFn(meta.token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(`Swiggy OAuth refresh failed (${res.status})`);
  }
  return (await res.json()) as SwiggyOAuthTokenResponse;
}

function priceToBudgetBand(inr: number): BudgetBand {
  if (inr <= 100) return BudgetBandEnum.enum.under_100;
  if (inr <= 200) return BudgetBandEnum.enum['100_200'];
  if (inr <= 350) return BudgetBandEnum.enum['200_350'];
  return BudgetBandEnum.enum['350_plus'];
}

function normalizeCuisineSlug(raw: unknown): string {
  const str = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (str.length >= 2 && str.length <= 40) return str;
  return 'indian';
}

function parseJsonRpcPayload(contentType: string, rawText: string): unknown {
  if (contentType.includes('text/event-stream')) {
    const lines = rawText.split(/\r?\n/);
    let lastData: unknown = null;
    for (const line of lines) {
      if (line.startsWith('data:')) {
        const chunk = line.slice(5).trim();
        if (!chunk || chunk === '[DONE]') continue;
        try {
          lastData = JSON.parse(chunk);
        } catch {
          // ignore non-json comment/keepalive frames
        }
      }
    }
    return lastData;
  }
  return rawText ? JSON.parse(rawText) : null;
}

function extractRestaurantRecordsFromToolResult(result: any): Record<string, unknown>[] {
  if (!result || typeof result !== 'object') return [];
  if (Array.isArray(result.structuredContent?.restaurants)) {
    return result.structuredContent.restaurants;
  }
  if (Array.isArray(result.structuredContent?.items)) {
    return result.structuredContent.items;
  }
  if (Array.isArray(result.restaurants)) {
    return result.restaurants;
  }
  const contents = Array.isArray(result.content) ? result.content : [];
  const extracted: Record<string, unknown>[] = [];
  for (const block of contents) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'json' && block.json) {
      const obj = block.json;
      if (Array.isArray(obj)) extracted.push(...obj);
      else if (Array.isArray(obj.restaurants)) extracted.push(...obj.restaurants);
      else if (Array.isArray(obj.items)) extracted.push(...obj.items);
      else if (Array.isArray(obj.data?.restaurants)) extracted.push(...obj.data.restaurants);
      continue;
    }
    if (block.type === 'text' && typeof block.text === 'string') {
      const trimmed = block.text.trim();
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) extracted.push(...parsed);
        else if (Array.isArray(parsed?.restaurants)) extracted.push(...parsed.restaurants);
        else if (Array.isArray(parsed?.items)) extracted.push(...parsed.items);
        else if (Array.isArray(parsed?.data?.restaurants)) extracted.push(...parsed.data.restaurants);
        else if (parsed && typeof parsed === 'object' && parsed.name) extracted.push(parsed);
      } catch {
        // Non-JSON markdown text cannot be relied upon without inventing prices
      }
    }
  }
  return extracted;
}

function buildDynamicToolArgs(
  tool: McpToolDefinition,
  params: {
    query: string;
    locationLabel?: string;
    lat?: number;
    lng?: number;
    cuisine?: string | null;
  }
): Record<string, unknown> {
  const props = tool.inputSchema?.properties ?? {};
  const args: Record<string, unknown> = {};
  const searchQuery = [params.cuisine, params.query].filter(Boolean).join(' ').trim() || 'meals';

  for (const key of Object.keys(props)) {
    const lk = key.toLowerCase();
    if (lk === 'query' || lk === 'search_query' || lk === 'keyword' || lk === 'dish') {
      args[key] = searchQuery;
    } else if (lk === 'location' || lk === 'address' || lk === 'area' || lk === 'city') {
      args[key] = params.locationLabel || 'Bengaluru';
    } else if (lk === 'lat' || lk === 'latitude') {
      if (typeof params.lat === 'number') args[key] = params.lat;
    } else if (lk === 'lng' || lk === 'lon' || lk === 'longitude') {
      if (typeof params.lng === 'number') args[key] = params.lng;
    } else if (lk === 'cuisine') {
      if (params.cuisine) args[key] = params.cuisine;
    } else if (lk === 'limit' || lk === 'max_results' || lk === 'count') {
      args[key] = 10;
    }
  }

  if (Object.keys(args).length === 0) {
    args.query = searchQuery;
    if (params.locationLabel) args.location = params.locationLabel;
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      args.lat = params.lat;
      args.lng = params.lng;
    }
  }
  return args;
}

export class SwiggyMcpJsonRpcClient {
  private sessionId: string | null = null;
  private cachedTools: McpToolDefinition[] | null = null;

  constructor(
    private readonly options: {
      endpointUrl?: string;
      accessToken: string;
      timeoutMs?: number;
      fetchImpl?: typeof fetch;
    }
  ) {}

  private get endpointUrl(): string {
    return this.options.endpointUrl?.trim() || 'https://mcp.swiggy.com/food';
  }

  private get fetchFn(): typeof fetch {
    return this.options.fetchImpl ?? globalThis.fetch;
  }

  private async rpcCall(method: string, params: Record<string, unknown>, id: number): Promise<any> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${this.options.accessToken}`,
    };
    if (this.sessionId) {
      headers['Mcp-Session-Id'] = this.sessionId;
    }

    const res = await this.fetchFn(this.endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params,
      }),
      signal: AbortSignal.timeout(this.options.timeoutMs ?? 2500),
    });

    const nextSession = res.headers.get('mcp-session-id');
    if (nextSession) this.sessionId = nextSession;

    if (!res.ok) {
      const err: any = new Error(`Swiggy MCP HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    const parsed = parseJsonRpcPayload(contentType, text) as any;
    if (parsed?.error) {
      throw new Error(parsed.error.message || 'Swiggy MCP JSON-RPC error');
    }
    return parsed?.result ?? parsed;
  }

  async initializeAndListTools(): Promise<McpToolDefinition[]> {
    if (this.cachedTools) return this.cachedTools;
    await this.rpcCall(
      'initialize',
      {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'Bell2Bite', version: '1.0.0' },
      },
      1
    );
    const listRes = await this.rpcCall('tools/list', {}, 2);
    const tools = Array.isArray(listRes?.tools) ? (listRes.tools as McpToolDefinition[]) : [];
    this.cachedTools = tools;
    return tools;
  }

  async searchFoodCandidates(params: {
    query?: string;
    locationLabel?: string;
    areaId?: CampusZone | null;
    cuisine?: string | null;
    lat?: number;
    lng?: number;
  }): Promise<SwiggyMcpSearchResult> {
    try {
      const tools = await this.initializeAndListTools();
      const discoveryTool =
        tools.find((t) =>
          /(search_restaurants|find_restaurants|list_restaurants|search_food|discover|restaurants|search)/i.test(
            t.name
          )
        ) ?? tools[0];

      if (!discoveryTool) {
        return {
          candidates: [],
          provider_mode: 'live_mcp',
          freshness: 'provider_live',
        };
      }

      const args = buildDynamicToolArgs(discoveryTool, {
        query: params.query || 'lunch',
        locationLabel: params.locationLabel,
        lat: params.lat,
        lng: params.lng,
        cuisine: params.cuisine,
      });

      const callRes = await this.rpcCall(
        'tools/call',
        { name: discoveryTool.name, arguments: args },
        3
      );

      const records = extractRestaurantRecordsFromToolResult(callRes);
      const nowIso = new Date().toISOString();
      const candidates: RestaurantCandidate[] = [];

      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const rawName = String(r.name ?? r.restaurantName ?? r.title ?? '').trim();
        if (!rawName) continue;
        const idRaw = String(r.id ?? r.restaurant_id ?? r.slug ?? `${i}`).replace(/[^a-zA-Z0-9_-]/g, '');
        const rawPriceInr = Number(
          r.costForTwoINR ??
            (typeof r.cost_for_two === 'number' ? r.cost_for_two / 2 : undefined) ??
            r.price_inr ??
            r.price ??
            180
        );
        const estimatedInr = Math.max(40, Math.min(2000, Math.round(Number.isFinite(rawPriceInr) ? rawPriceInr : 180)));
        const etaMins = Math.max(
          8,
          Math.min(
            90,
            Math.round(
              Number(
                r.sla_minutes ??
                  r.delivery_time_minutes ??
                  (r.sla as any)?.deliveryTime ??
                  r.eta_minutes ??
                  28
              ) || 28
            )
          )
        );
        const rawCuisines = Array.isArray(r.cuisines)
          ? r.cuisines.map(normalizeCuisineSlug)
          : [normalizeCuisineSlug(params.cuisine || r.cuisine || 'indian')];

        const dietaryTags: string[] = [];
        if (r.veg === true || r.is_veg === true || r.pureVeg === true) {
          dietaryTags.push('veg');
        }

        const deeplink =
          typeof r.url === 'string' && r.url.startsWith('https://')
            ? r.url
            : `https://www.swiggy.com/search?query=${encodeURIComponent(rawName)}`;

        candidates.push({
          candidate_id: `swiggy_mcp_${idRaw || i}`,
          name: rawName,
          cuisines: rawCuisines.length > 0 ? rawCuisines : ['indian'],
          dietary_tags: dietaryTags,
          estimated_price_minor: estimatedInr * 100,
          currency: 'INR',
          budget_band: priceToBudgetBand(estimatedInr),
          estimated_total_minutes: etaMins,
          area_id: params.areaId ?? 'central_canteen',
          is_available: r.isOpen !== false && r.is_available !== false,
          freshness: 'provider_live',
          provider_updated_at: nowIso,
          provider_url: deeplink,
        });
      }

      return {
        candidates,
        provider_mode: 'live_mcp',
        freshness: 'provider_live',
        tool_used: discoveryTool.name,
      };
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 0;
      const msg = String(err?.message ?? '');
      const errorCode =
        status === 401 || status === 403
          ? 'unauthorised'
          : status === 429
            ? 'rate_limited'
            : msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')
              ? 'timeout'
              : 'unavailable';
      return {
        candidates: [],
        provider_mode: 'unavailable',
        freshness: 'provider_unavailable',
        error_code: errorCode,
      };
    }
  }
}
