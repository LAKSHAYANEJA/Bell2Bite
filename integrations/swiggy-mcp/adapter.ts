export type AdapterErrorCode =
  | "unavailable"
  | "rate_limited"
  | "invalid_request"
  | "unauthorised"
  | "timeout";

export interface SwiggyAdapterResult<T> {
  ok: boolean;
  source_mode: "swiggy_mcp" | "demo_swiggy_adapter";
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

export interface SwiggyFoodAdapter {
  searchRestaurants(params: {
    area: string;
    cuisine?: string;
    maxBudgetInr?: number;
  }): Promise<SwiggyAdapterResult<unknown[]>>;
}

export function mapUpstreamError(statusOrMsg: number | string): AdapterErrorCode {
  if (typeof statusOrMsg === "number") {
    if (statusOrMsg === 401 || statusOrMsg === 403) return "unauthorised";
    if (statusOrMsg === 429) return "rate_limited";
    if (statusOrMsg === 400 || statusOrMsg === 422) return "invalid_request";
    if (statusOrMsg === 408 || statusOrMsg === 504) return "timeout";
    return "unavailable";
  }
  const lower = statusOrMsg.toLowerCase();
  if (lower.includes("timeout") || lower.includes("abort")) return "timeout";
  if (lower.includes("401") || lower.includes("403") || lower.includes("auth")) return "unauthorised";
  if (lower.includes("429") || lower.includes("rate")) return "rate_limited";
  if (lower.includes("400") || lower.includes("invalid")) return "invalid_request";
  return "unavailable";
}

/**
 * Clearly labelled DemoSwiggyAdapter used when live Swiggy MCP credentials/tools are not enabled.
 * Never claims simulated data as live Swiggy API responses.
 */
export class DemoSwiggyAdapter implements SwiggyFoodAdapter {
  constructor(private readonly fixtureCandidates: unknown[]) {}

  async searchRestaurants(params: {
    area: string;
    cuisine?: string;
    maxBudgetInr?: number;
  }): Promise<SwiggyAdapterResult<unknown[]>> {
    const start = Date.now();
    if (!params.area || params.area.trim().length === 0) {
      return {
        ok: false,
        source_mode: "demo_swiggy_adapter",
        is_live: false,
        freshness_label: "Demo Fixture • Invalid Query",
        fetched_at: new Date().toISOString(),
        latency_ms: Date.now() - start,
        error: { code: "invalid_request", message: "Campus/area parameter is required." },
      };
    }

    return {
      ok: true,
      source_mode: "demo_swiggy_adapter",
      is_live: false,
      freshness_label: "DemoSwiggyAdapter • Synthetic Campus Fixture",
      fetched_at: new Date().toISOString(),
      latency_ms: Date.now() - start,
      data: this.fixtureCandidates,
    };
  }
}
