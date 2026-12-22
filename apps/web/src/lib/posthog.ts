"use client";

const ANON_ID_KEY = "bell2bite_ph_anon_id_v1";

let activeApiKey = "";
let activeHost = "https://us.i.posthog.com";

export function initPostHogConfig(key?: string | null, host?: string | null): void {
  activeApiKey = (key ?? "").trim();
  const normalizedHost = (host ?? "").trim().replace(/\/+$/, "");
  if (normalizedHost) {
    activeHost = normalizedHost;
  }
}

function getOrCreateAnonId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const existing = window.localStorage.getItem(ANON_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `b2b_${crypto.randomUUID()}`
        : `b2b_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(ANON_ID_KEY, generated);
    return generated;
  } catch {
    return "b2b_ephemeral";
  }
}

function sanitizeRoute(rawPath: string): string {
  const base = rawPath.split("?")[0] || "/";
  const cleaned = base.replace(/[^a-zA-Z0-9/_-]/g, "").slice(0, 80);
  return cleaned.startsWith("/") ? cleaned : "/";
}

/**
 * Zero-dependency, consent-gated PostHog HTTP capture helper.
 * Sends strictly non-PII product events and does nothing when POSTHOG_KEY is unset.
 */
export function capturePostHogEvent(
  event: string,
  properties: Record<string, string | number | boolean | null> = {},
  analyticsOptIn = true
): void {
  if (typeof window === "undefined" || !activeApiKey || !analyticsOptIn) return;
  const route = sanitizeRoute(window.location.pathname || "/");
  const payload = JSON.stringify({
    api_key: activeApiKey,
    event,
    distinct_id: getOrCreateAnonId(),
    properties: {
      ...properties,
      $lib: "bell2bite-web-lite",
      $current_url: `${window.location.origin}${route}`,
      $pathname: route,
      $process_person_profile: false,
    },
    timestamp: new Date().toISOString(),
  });

  void fetch(`${activeHost}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
    credentials: "omit",
  }).catch(() => undefined);
}
