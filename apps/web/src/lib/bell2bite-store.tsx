"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fixtures from "../contracts/fixtures.json";
import type {
  CraveGraphInsight,
  DemoAccountKey,
  FoodCandidate,
  MealWindow,
  OpenTable,
  RankedFoodCandidate,
  TimetableSlot,
  UserProfile,
} from "../contracts";
import {
  budgetBandToInr,
  coreApiFetch,
  createDemoJwt,
  cuisineLabelToSlug,
  cuisineSlugToLabel,
  dietaryTagsToMode,
  fetchRuntimeConfig,
  getTodayIstDate,
  getWeekdayFromIsoDate,
  inrToBudgetBand,
  mapCoreCraveGraph,
  mapCoreDiscoveryItem,
  mapCoreMealWindows,
  mapCoreOpenTable,
  mapCoreTimetableSlots,
  modeToDietaryTags,
  type CoreAssistantResponse,
  type CoreCraveGraphResponse,
  type CoreDiscoveryResponse,
  type CoreMealWindowsResponse,
  type CoreMeResponse,
  type CoreOpenTableDetail,
  type CoreOpenTableSummary,
  type CoreTimetableResponse,
  zoneToLabel,
} from "./core-api";

const AUTH_STORAGE_KEY = "bell2bite_web_auth_v2";
const TRAY_STORAGE_KEY = "bell2bite_web_tray_v2";

interface StoredAuth {
  account: DemoAccountKey;
  accessToken: string;
}

export function computeMealWindows(
  slots: TimetableSlot[],
  safetyBufferMin: number,
  weekday: TimetableSlot["weekday"] = "TUE"
): MealWindow[] {
  const daySlots = [...slots]
    .filter((s) => s.weekday === weekday)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  if (daySlots.length === 0) {
    return [
      {
        id: "mw_open",
        label: "Open Campus Day Window",
        start_time: "12:00",
        end_time: "14:00",
        total_gap_minutes: 120,
        safety_buffer_minutes: safetyBufferMin,
        usable_minutes: Math.max(0, 120 - safetyBufferMin),
        next_class_title: "No classes scheduled",
        next_class_time: "Free Day",
        is_active: true,
      },
    ];
  }

  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const windows: MealWindow[] = [];
  for (let i = 0; i < daySlots.length - 1; i++) {
    const curr = daySlots[i];
    const next = daySlots[i + 1];
    const gap = toMin(next.start_time) - toMin(curr.end_time);
    if (gap >= 20) {
      windows.push({
        id: `mw_${curr.id}_${next.id}`,
        label: gap >= 40 ? "Prime Lunch Break" : "Quick Class Gap",
        start_time: curr.end_time,
        end_time: next.start_time,
        total_gap_minutes: gap,
        safety_buffer_minutes: safetyBufferMin,
        usable_minutes: Math.max(0, gap - safetyBufferMin),
        next_class_title: `${next.course_code} • ${next.course_title}`,
        next_class_time: next.start_time,
        is_active: windows.length === 0,
      });
    }
  }

  const last = daySlots[daySlots.length - 1];
  windows.push({
    id: `mw_after_${last.id}`,
    label: "After-Class Window",
    start_time: last.end_time,
    end_time: "22:00",
    total_gap_minutes: Math.max(45, toMin("22:00") - toMin(last.end_time)),
    safety_buffer_minutes: safetyBufferMin,
    usable_minutes: Math.max(35, toMin("22:00") - toMin(last.end_time) - safetyBufferMin),
    next_class_title: "Classes done for the day",
    next_class_time: "Done",
    is_active: windows.length === 0,
  });

  return windows;
}

export function deterministicRankFallback(
  mealWindow: MealWindow,
  profile: UserProfile,
  filters: { maxBudgetInr?: number; cuisine?: string; vegOnly?: boolean; maxEta?: number },
  candidates: FoodCandidate[]
): RankedFoodCandidate[] {
  const effectiveBudget = filters.maxBudgetInr ?? profile.budget_band_inr;
  const vegRequired =
    filters.vegOnly !== undefined
      ? filters.vegOnly
      : ["VEG", "VEGAN", "JAIN"].includes(profile.dietary);
  const maxEta = filters.maxEta ?? mealWindow.usable_minutes;

  const scored: RankedFoodCandidate[] = candidates.map((c) => {
    const totalEta = c.prep_minutes + c.delivery_minutes;
    const bufferRemaining = mealWindow.usable_minutes - totalEta;
    const fitsWindow = c.is_available && totalEta <= maxEta && bufferRemaining >= 0;

    let score = 50;
    const reasonCodes: string[] = [];
    const reasonLabels: string[] = [];

    if (!c.is_available) {
      score -= 45;
      reasonCodes.push("KITCHEN_UNAVAILABLE");
      reasonLabels.push("Currently paused");
    } else if (fitsWindow) {
      score += bufferRemaining >= 10 ? 24 : 14;
      reasonCodes.push("FITS_WINDOW");
      reasonLabels.push(`Fits window (+${bufferRemaining}m spare)`);
    } else {
      score -= 22;
      reasonCodes.push("EXCEEDS_WINDOW");
      reasonLabels.push(`Too tight (${totalEta}m > ${mealWindow.usable_minutes}m)`);
    }

    if (c.price_for_one_inr <= effectiveBudget) {
      score += 14;
      reasonCodes.push("WITHIN_BUDGET");
      reasonLabels.push(`Under ₹${effectiveBudget}`);
    } else {
      score -= 10;
    }

    if (vegRequired) {
      if (c.is_veg_friendly) {
        score += 8;
        reasonCodes.push("DIET_MATCH");
        reasonLabels.push("Veg friendly");
      } else {
        score -= 25;
      }
    }

    const favSet = new Set(profile.favorite_cuisines.map((x) => x.toLowerCase()));
    const hasCuisineMatch = c.cuisines.some((x) => favSet.has(x.toLowerCase()));
    if (filters.cuisine && !c.cuisines.some((x) => x.toLowerCase() === filters.cuisine?.toLowerCase())) {
      score -= 14;
    } else if (hasCuisineMatch) {
      score += 8;
      reasonCodes.push("CUISINE_MATCH");
      reasonLabels.push("Matches favorites");
    }

    if (c.distance_km <= 1.0) {
      score += 5;
      reasonCodes.push("NEAR_CAMPUS");
      reasonLabels.push(`${c.distance_km.toFixed(1)} km away`);
    }
    if (c.rating >= 4.5) score += 3;

    const clamped = Math.max(0, Math.min(100, score));
    const scoreBand =
      clamped >= 80 && fitsWindow ? "HIGH" : clamped >= 60 && c.is_available ? "GOOD" : "TIGHT";

    return {
      ...c,
      rank: 0,
      score: clamped,
      score_band: scoreBand,
      fits_window: fitsWindow,
      total_eta_minutes: totalEta,
      buffer_remaining_minutes: bufferRemaining,
      reason_codes: reasonCodes,
      reason_labels: reasonLabels.slice(0, 3),
    };
  });

  scored.sort((a, b) => {
    if (a.is_available !== b.is_available) return a.is_available ? -1 : 1;
    if (a.fits_window !== b.fits_window) return a.fits_window ? -1 : 1;
    return b.score - a.score;
  });

  return scored.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export interface TrayItem {
  candidateId: string;
  restaurantName: string;
  dishId: string;
  dishName: string;
  priceInr: number;
  prepMinutes: number;
  deliveryMinutes: number;
  swiggyDeeplink?: string;
  qty: number;
}

export interface DishRatingInfo {
  avg: number;
  count: number;
  tags: string[];
  userRating?: number;
}

export interface ActiveBreakOrder {
  orderId: string;
  restaurantName: string;
  candidateId: string;
  items: { dishId: string; dishName: string; qty: number }[];
  totalInr: number;
  etaMinutes: number;
  stageIndex: 0 | 1 | 2 | 3;
  rated: boolean;
}

const DEFAULT_DISH_RATINGS: Record<string, DishRatingInfo> = {
  m1: { avg: 4.6, count: 128, tags: ["⚡ Fast Prep", "💪 High Protein"] },
  m2: { avg: 4.5, count: 94, tags: ["🌿 Vegan", "🔥 Served Hot"] },
  m3: { avg: 4.7, count: 215, tags: ["⚡ Express", "⭐ Student #1"] },
  m4: { avg: 4.5, count: 162, tags: ["💸 Under ₹80", "🌿 Light"] },
  m5: { avg: 4.3, count: 76, tags: ["🏃 Grab & Go", "🔥 Smoky"] },
  m6: { avg: 4.5, count: 112, tags: ["🍲 Slow Cook", "⏰ 45m+ Break"] },
  m7: { avg: 4.7, count: 89, tags: ["🥗 Fresh Bowl", "🌿 Pure Veg"] },
};

interface Bell2BiteContextValue {
  coreApiUrl: string;
  coreSyncStatus: "connecting" | "live" | "fallback";
  syncNotice: string | null;
  activePersona: DemoAccountKey;
  selectedDate: string;
  setSelectedDate: (isoDate: string) => void;
  switchDemoAccount: (account: DemoAccountKey) => Promise<void>;
  refreshAll: () => Promise<void>;
  profile: UserProfile;
  timetable: TimetableSlot[];
  mealWindows: MealWindow[];
  activeWindowId: string;
  setActiveWindowId: (id: string) => void;
  activeWindow: MealWindow;
  candidates: RankedFoodCandidate[];
  openTables: OpenTable[];
  craveGraph: CraveGraphInsight;
  blockedHosts: string[];
  intelligenceStatus: "checking" | "live" | "fallback";
  providerMode: "live_mcp" | "demo_adapter" | "unavailable";
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => Promise<void>;
  removeTimetableSlot: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  createOpenTable: (input: {
    title: string;
    meal_time_label: string;
    cuisine: string;
    budget_band_inr: number;
    coarse_area: string;
    max_seats: number;
    area_id?: string;
    start_at?: string;
    venue_note?: string;
    house_rules?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  requestJoinTable: (tableId: string, note: string) => Promise<{ ok: boolean; message: string }>;
  decideJoinRequest: (
    tableId: string,
    requestId: string,
    action: "ACCEPTED" | "DECLINED"
  ) => Promise<{ ok: boolean; message: string }>;
  cancelMyTable: (tableId: string) => Promise<{ ok: boolean; message: string }>;
  blockHost: (hostName: string, hostUserId?: string, tableId?: string) => Promise<void>;
  interpretAssistantQuery: (query: string) => Promise<{
    intent: string;
    filters: { max_budget_inr?: number; cuisine?: string; veg_only?: boolean; max_eta_minutes?: number };
    safe_message: string;
    clarification_prompt?: string;
  }>;
  rankCandidatesLive: (filters: {
    maxBudgetInr?: number;
    cuisine?: string;
    vegOnly?: boolean;
  }) => Promise<{ ranked: RankedFoodCandidate[]; source: "fastapi" | "local_fallback" }>;
  recordFoodEvent: (event: {
    event_type:
      | "recommendation_viewed"
      | "restaurant_clicked"
      | "filter_applied"
      | "open_table_created"
      | "join_request_created"
      | "join_request_accepted"
      | "dining_intent_completed";
    coarse_area?: string;
    cuisine?: string;
    budget_band?: string;
  }) => Promise<void>;
  tray: TrayItem[];
  addToTray: (item: Omit<TrayItem, "qty">) => void;
  updateTrayQty: (dishId: string, delta: number) => void;
  clearTray: () => void;
  dishRatings: Record<string, DishRatingInfo>;
  activeOrder: ActiveBreakOrder | null;
  placeDemoBreakOrder: () => void;
  advanceDemoOrderStage: () => void;
  submitVerifiedDishRatings: (ratings: Record<string, number>) => void;
  dismissActiveOrder: () => void;
  resetDemoState: () => void;
}

const Bell2BiteContext = createContext<Bell2BiteContextValue | null>(null);
const queryClient = new QueryClient();

export function Bell2BiteProvider({ children }: { children: React.ReactNode }) {
  const [coreApiUrl, setCoreApiUrl] = useState<string>(
    (process.env.NEXT_PUBLIC_CORE_API_URL || "https://bell2bite-core-api-zd2i5ijpdq-uc.a.run.app").replace(/\/+$/, "")
  );
  const [token, setToken] = useState<string | null>(null);
  const [activePersona, setActivePersona] = useState<DemoAccountKey>("maya");
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIstDate());
  const [coreSyncStatus, setCoreSyncStatus] = useState<"connecting" | "live" | "fallback">("connecting");
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(fixtures.me as UserProfile);
  const [timetable, setTimetable] = useState<TimetableSlot[]>(fixtures.timetable as TimetableSlot[]);
  const [timetableTimezone, setTimetableTimezone] = useState<string>("Asia/Kolkata");
  const [timetableMinWindow, setTimetableMinWindow] = useState<number>(15);
  const [timetableVersion, setTimetableVersion] = useState<number>(0);

  const [backendMealWindows, setBackendMealWindows] = useState<MealWindow[] | null>(null);
  const [backendCandidates, setBackendCandidates] = useState<RankedFoodCandidate[] | null>(null);
  const [openTables, setOpenTables] = useState<OpenTable[]>(fixtures.open_tables as OpenTable[]);
  const [craveGraph, setCraveGraph] = useState<CraveGraphInsight>(fixtures.cravegraph as CraveGraphInsight);
  const [blockedHosts, setBlockedHosts] = useState<string[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string>("");
  const [intelligenceStatus, setIntelligenceStatus] = useState<"checking" | "live" | "fallback">("checking");
  const [providerMode, setProviderMode] = useState<"live_mcp" | "demo_adapter" | "unavailable">("demo_adapter");

  const [tray, setTray] = useState<TrayItem[]>([]);
  const [dishRatings, setDishRatings] = useState<Record<string, DishRatingInfo>>(DEFAULT_DISH_RATINGS);
  const [activeOrder, setActiveOrder] = useState<ActiveBreakOrder | null>(null);

  const loadFromCoreApi = useCallback(
    async (baseUrl: string, bearer: string, dateStr: string) => {
      try {
        const [meRes, ttRes, mwRes, discRes, cgRes] = await Promise.all([
          coreApiFetch<CoreMeResponse>(baseUrl, "/v1/me", { token: bearer }),
          coreApiFetch<CoreTimetableResponse>(baseUrl, "/v1/timetable", { token: bearer }),
          coreApiFetch<CoreMealWindowsResponse>(baseUrl, `/v1/meal-windows?date=${encodeURIComponent(dateStr)}`, { token: bearer }),
          coreApiFetch<CoreDiscoveryResponse>(baseUrl, `/v1/discovery/restaurants?date=${encodeURIComponent(dateStr)}`, { token: bearer }),
          coreApiFetch<CoreCraveGraphResponse>(baseUrl, "/v1/cravegraph/insights?period=2026-W51&include_synthetic=true", { token: bearer }),
        ]);

        const mappedProfile: UserProfile = {
          id: meRes.user.id,
          display_name: meRes.user.display_name,
          campus: zoneToLabel(meRes.user.campus_zone_id),
          campus_zone_id: meRes.user.campus_zone_id,
          role: meRes.user.role,
          dietary: dietaryTagsToMode(meRes.preferences.dietary_preferences),
          budget_band_inr: budgetBandToInr(meRes.preferences.budget_band, meRes.preferences.max_budget_minor),
          favorite_cuisines: meRes.preferences.cuisine_preferences.map(cuisineSlugToLabel),
          safety_buffer_minutes: meRes.preferences.default_safety_buffer_minutes,
          consents: {
            afterclass_opt_in: meRes.consent.social_visibility_opt_in,
            cravegraph_analytics_opt_in: meRes.consent.analytics_consent,
            ai_assist_consent: meRes.consent.ai_assist_consent,
          },
        };
        setProfile(mappedProfile);

        setTimetable(mapCoreTimetableSlots(ttRes.slots));
        setTimetableTimezone(ttRes.timezone || "Asia/Kolkata");
        setTimetableMinWindow(ttRes.min_window_minutes || 15);
        setTimetableVersion(ttRes.timetable_version);

        const mappedWindows = mapCoreMealWindows(mwRes);
        setBackendMealWindows(mappedWindows);
        const usableMinutes = mappedWindows[0]?.usable_minutes ?? 35;

        setIntelligenceStatus(discRes.fallback_used ? "fallback" : "live");
        setProviderMode(discRes.provider_mode);
        setBackendCandidates(
          discRes.items.map((item, idx) => mapCoreDiscoveryItem(item, idx, usableMinutes))
        );

        setCraveGraph(mapCoreCraveGraph(cgRes));

        // Open tables are restricted to students/admins (partner_viewer gets 403)
        if (meRes.user.role !== "partner_viewer") {
          try {
            const [otRes, blkRes] = await Promise.all([
              coreApiFetch<{ items: CoreOpenTableSummary[] }>(baseUrl, "/v1/open-tables?include_full=true&limit=30", { token: bearer }),
              coreApiFetch<{ items: Array<{ blocked_user_id: string }> }>(baseUrl, "/v1/moderation/blocks", { token: bearer }),
            ]);

            const detailPairs = await Promise.all(
              otRes.items
                .filter((t) => t.viewer_is_host || t.viewer_request_status === "accepted")
                .map(async (t) => {
                  try {
                    const detail = await coreApiFetch<CoreOpenTableDetail>(baseUrl, `/v1/open-tables/${t.id}`, { token: bearer });
                    return [t.id, detail] as const;
                  } catch {
                    return [t.id, undefined] as const;
                  }
                })
            );
            const detailMap = new Map(detailPairs);
            setOpenTables(otRes.items.map((t) => mapCoreOpenTable(t, detailMap.get(t.id))));
            setBlockedHosts(blkRes.items.map((b) => b.blocked_user_id));
          } catch {
            setOpenTables([]);
          }
        } else {
          setOpenTables([]);
        }

        setCoreSyncStatus("live");
        setSyncNotice(null);
      } catch (err) {
        setCoreSyncStatus("fallback");
        setIntelligenceStatus("fallback");
        setSyncNotice(
          err instanceof Error
            ? `Core API unreachable (${err.message}); showing demo fixtures.`
            : "Core API unreachable; showing demo fixtures."
        );
      }
    },
    []
  );

  // Restore tray and authenticate against live Core API on mount
  useEffect(() => {
    try {
      const savedTray = localStorage.getItem(TRAY_STORAGE_KEY);
      if (savedTray) {
        const parsed = JSON.parse(savedTray);
        if (Array.isArray(parsed)) setTray(parsed);
      }
    } catch {
      // ignore corrupt tray storage
    }

    let cancelled = false;
    (async () => {
      const cfg = await fetchRuntimeConfig();
      if (cancelled) return;
      setCoreApiUrl(cfg.coreApiUrl);

      let stored: StoredAuth | null = null;
      try {
        const raw = localStorage.getItem(AUTH_STORAGE_KEY);
        if (raw) stored = JSON.parse(raw) as StoredAuth;
      } catch {
        stored = null;
      }

      let activeAccount: DemoAccountKey = stored?.account ?? "maya";
      let activeToken = stored?.accessToken ?? null;

      if (!activeToken) {
        try {
          const authRes = await createDemoJwt(cfg.coreApiUrl, activeAccount);
          activeToken = authRes.access_token;
          localStorage.setItem(
            AUTH_STORAGE_KEY,
            JSON.stringify({ account: activeAccount, accessToken: activeToken })
          );
        } catch {
          // handled by fallback notice
        }
      }

      if (cancelled) return;
      setActivePersona(activeAccount);
      setToken(activeToken);

      if (activeToken) {
        try {
          await loadFromCoreApi(cfg.coreApiUrl, activeToken, selectedDate);
        } catch {
          // If stale token expired (401), re-issue fresh demo JWT once
          try {
            const authRes = await createDemoJwt(cfg.coreApiUrl, activeAccount);
            activeToken = authRes.access_token;
            localStorage.setItem(
              AUTH_STORAGE_KEY,
              JSON.stringify({ account: activeAccount, accessToken: activeToken })
            );
            setToken(activeToken);
            await loadFromCoreApi(cfg.coreApiUrl, activeToken, selectedDate);
          } catch {
            // fallback mode active
          }
        }
      } else {
        setCoreSyncStatus("fallback");
        setIntelligenceStatus("fallback");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadFromCoreApi]);

  // Reload meal windows and discovery when selectedDate changes after auth
  useEffect(() => {
    if (!token || coreSyncStatus === "connecting") return;
    void loadFromCoreApi(coreApiUrl, token, selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    try {
      localStorage.setItem(TRAY_STORAGE_KEY, JSON.stringify(tray));
    } catch {
      // ignore storage quota errors
    }
  }, [tray]);

  const switchDemoAccount = useCallback(
    async (account: DemoAccountKey) => {
      setCoreSyncStatus("connecting");
      const authRes = await createDemoJwt(coreApiUrl, account);
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ account, accessToken: authRes.access_token })
      );
      setActivePersona(account);
      setToken(authRes.access_token);
      setActiveWindowId("");
      await loadFromCoreApi(coreApiUrl, authRes.access_token, selectedDate);
    },
    [coreApiUrl, loadFromCoreApi, selectedDate]
  );

  const refreshAll = useCallback(async () => {
    if (!token) return;
    await loadFromCoreApi(coreApiUrl, token, selectedDate);
  }, [coreApiUrl, loadFromCoreApi, selectedDate, token]);

  const mealWindows = useMemo(() => {
    if (backendMealWindows) return backendMealWindows;
    return computeMealWindows(timetable, profile.safety_buffer_minutes, getWeekdayFromIsoDate(selectedDate));
  }, [backendMealWindows, timetable, profile.safety_buffer_minutes, selectedDate]);

  const activeWindow = useMemo(
    () => mealWindows.find((w) => w.id === activeWindowId) ?? mealWindows[0],
    [mealWindows, activeWindowId]
  );

  const candidates = useMemo(() => {
    if (backendCandidates) return backendCandidates;
    return deterministicRankFallback(
      activeWindow,
      profile,
      {},
      fixtures.candidates as FoodCandidate[]
    );
  }, [backendCandidates, activeWindow, profile]);

  const addTimetableSlot = async (slot: Omit<TimetableSlot, "id">) => {
    if (!token) return;
    const nextSlots = [...timetable, { ...slot, id: `local_${Date.now()}` }];
    const payload = {
      timezone: timetableTimezone,
      safety_buffer_minutes: profile.safety_buffer_minutes,
      min_window_minutes: timetableMinWindow,
      expected_version: timetableVersion,
      slots: nextSlots.map((s) => ({
        weekday: s.weekday.toLowerCase(),
        start_time: s.start_time,
        end_time: s.end_time,
        label: s.course_title,
        course_code: s.course_code || null,
        campus_zone: s.campus_zone ?? (profile.campus_zone_id || "north_quad"),
        is_active: true,
      })),
    };
    const updated = await coreApiFetch<CoreTimetableResponse>(coreApiUrl, "/v1/timetable", {
      method: "PUT",
      token,
      body: payload,
    });
    setTimetable(mapCoreTimetableSlots(updated.slots));
    setTimetableVersion(updated.timetable_version);
    await loadFromCoreApi(coreApiUrl, token, selectedDate);
  };

  const removeTimetableSlot = async (id: string) => {
    if (!token) return;
    const remaining = timetable.filter((s) => s.id !== id);
    const payload = {
      timezone: timetableTimezone,
      safety_buffer_minutes: profile.safety_buffer_minutes,
      min_window_minutes: timetableMinWindow,
      expected_version: timetableVersion,
      slots: remaining.map((s) => ({
        weekday: s.weekday.toLowerCase(),
        start_time: s.start_time,
        end_time: s.end_time,
        label: s.course_title,
        course_code: s.course_code || null,
        campus_zone: s.campus_zone ?? null,
        is_active: true,
      })),
    };
    const updated = await coreApiFetch<CoreTimetableResponse>(coreApiUrl, "/v1/timetable", {
      method: "PUT",
      token,
      body: payload,
    });
    setTimetable(mapCoreTimetableSlots(updated.slots));
    setTimetableVersion(updated.timetable_version);
    await loadFromCoreApi(coreApiUrl, token, selectedDate);
  };

  const updateProfile = async (patch: Partial<UserProfile>) => {
    setProfile((prev) => ({
      ...prev,
      ...patch,
      consents: patch.consents ? { ...prev.consents, ...patch.consents } : prev.consents,
    }));
    if (!token) return;

    const prefBody: Record<string, unknown> = {};
    if (patch.display_name !== undefined) prefBody.display_name = patch.display_name;
    if (patch.campus_zone_id !== undefined) prefBody.campus_zone_id = patch.campus_zone_id;
    if (patch.favorite_cuisines !== undefined) {
      prefBody.cuisine_preferences = patch.favorite_cuisines.map(cuisineLabelToSlug);
    }
    if (patch.dietary !== undefined) {
      prefBody.dietary_preferences = modeToDietaryTags(patch.dietary);
    }
    if (patch.budget_band_inr !== undefined) {
      prefBody.budget_band = inrToBudgetBand(patch.budget_band_inr);
      prefBody.max_budget_minor = patch.budget_band_inr * 100;
    }
    if (patch.safety_buffer_minutes !== undefined) {
      prefBody.default_safety_buffer_minutes = patch.safety_buffer_minutes;
    }

    if (Object.keys(prefBody).length > 0) {
      await coreApiFetch<CoreMeResponse>(coreApiUrl, "/v1/me/preferences", {
        method: "PUT",
        token,
        body: prefBody,
      });
    }

    if (patch.consents) {
      await coreApiFetch<CoreMeResponse>(coreApiUrl, "/v1/me/consent", {
        method: "PATCH",
        token,
        body: {
          social_visibility_opt_in: patch.consents.afterclass_opt_in,
          analytics_consent: patch.consents.cravegraph_analytics_opt_in,
          ai_assist_consent: patch.consents.ai_assist_consent,
        },
      });
    }

    await loadFromCoreApi(coreApiUrl, token, selectedDate);
  };

  const recordFoodEvent = async (event: {
    event_type:
      | "recommendation_viewed"
      | "restaurant_clicked"
      | "filter_applied"
      | "open_table_created"
      | "join_request_created"
      | "join_request_accepted"
      | "dining_intent_completed";
    coarse_area?: string;
    cuisine?: string;
    budget_band?: string;
  }) => {
    if (!token || !profile.consents.cravegraph_analytics_opt_in) return;
    try {
      await coreApiFetch(coreApiUrl, "/v1/events", {
        method: "POST",
        token,
        body: {
          event_type: event.event_type,
          coarse_area: event.coarse_area ?? profile.campus_zone_id ?? "north_quad",
          cuisine: event.cuisine ? cuisineLabelToSlug(event.cuisine) : "unspecified",
          budget_band: event.budget_band ?? inrToBudgetBand(profile.budget_band_inr),
          occurred_at: new Date().toISOString(),
        },
      });
    } catch {
      // Never block UI interactions on analytics failure
    }
  };

  const createOpenTable = async (input: {
    title: string;
    meal_time_label: string;
    cuisine: string;
    budget_band_inr: number;
    coarse_area: string;
    max_seats: number;
    area_id?: string;
    start_at?: string;
    venue_note?: string;
    house_rules?: string;
  }) => {
    if (!token) return { ok: false, message: "Not authenticated with Core API." };
    try {
      const startIso =
        input.start_at ||
        new Date(Date.now() + 90 * 60 * 1000).toISOString();
      await coreApiFetch<CoreOpenTableDetail>(coreApiUrl, "/v1/open-tables", {
        method: "POST",
        token,
        body: {
          title: input.title,
          start_at: startIso,
          area_id: input.area_id || profile.campus_zone_id || "south_gate",
          cuisine: cuisineLabelToSlug(input.cuisine),
          budget_band: inrToBudgetBand(input.budget_band_inr),
          capacity: Math.max(2, Math.min(12, input.max_seats)),
          visibility: "campus_opt_in",
          house_rules: input.house_rules || "Prompt meetup before class bell; split cleanly.",
          venue_note: input.venue_note || `${input.coarse_area} meetup spot`,
        },
      });
      await recordFoodEvent({
        event_type: "open_table_created",
        coarse_area: input.area_id || "south_gate",
        cuisine: input.cuisine,
        budget_band: inrToBudgetBand(input.budget_band_inr),
      });
      await loadFromCoreApi(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Open Table published cleanly to shared Neon database!" };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Unable to publish Open Table.",
      };
    }
  };

  const requestJoinTable = async (tableId: string, note: string) => {
    if (!token) return { ok: false, message: "Not authenticated with Core API." };
    try {
      await coreApiFetch(coreApiUrl, `/v1/open-tables/${encodeURIComponent(tableId)}/requests`, {
        method: "POST",
        token,
        body: { note: note.trim() || "Joining for this break!" },
      });
      await recordFoodEvent({ event_type: "join_request_created" });
      await loadFromCoreApi(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Join request sent to host!" };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Could not submit join request.",
      };
    }
  };

  const decideJoinRequest = async (
    tableId: string,
    requestId: string,
    action: "ACCEPTED" | "DECLINED"
  ) => {
    if (!token) return { ok: false, message: "Not authenticated with Core API." };
    try {
      await coreApiFetch(
        coreApiUrl,
        `/v1/open-tables/${encodeURIComponent(tableId)}/requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          token,
          body: { decision: action === "ACCEPTED" ? "accept" : "decline" },
        }
      );
      if (action === "ACCEPTED") {
        await recordFoodEvent({ event_type: "join_request_accepted" });
      }
      await loadFromCoreApi(coreApiUrl, token, selectedDate);
      return { ok: true, message: action === "ACCEPTED" ? "Guest accepted (seat locked)." : "Request declined." };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Failed to process decision.",
      };
    }
  };

  const cancelMyTable = async (tableId: string) => {
    if (!token) return { ok: false, message: "Not authenticated with Core API." };
    try {
      await coreApiFetch(coreApiUrl, `/v1/open-tables/${encodeURIComponent(tableId)}/cancel`, {
        method: "POST",
        token,
      });
      await loadFromCoreApi(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Open Table cancelled." };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Failed to cancel Open Table.",
      };
    }
  };

  const blockHost = async (_hostName: string, hostUserId?: string, tableId?: string) => {
    if (!token || !hostUserId) return;
    try {
      await coreApiFetch(coreApiUrl, "/v1/moderation/blocks", {
        method: "POST",
        token,
        body: { blocked_user_id: hostUserId },
      });
      if (tableId) {
        await coreApiFetch(coreApiUrl, "/v1/moderation/reports", {
          method: "POST",
          token,
          body: {
            target_type: "open_table",
            target_id: tableId,
            reason_code: "harassment",
            details: "Reported and blocked from Web client.",
          },
        }).catch(() => undefined);
      }
      await loadFromCoreApi(coreApiUrl, token, selectedDate);
    } catch {
      // ignore error here; feedback shown by caller
    }
  };

  const interpretAssistantQuery = async (query: string) => {
    if (token && profile.consents.ai_assist_consent) {
      try {
        const res = await coreApiFetch<CoreAssistantResponse>(
          coreApiUrl,
          "/v1/assistant/interpret",
          {
            method: "POST",
            token,
            body: {
              user_text: query,
              allowed_context: {
                available_minutes: activeWindow?.usable_minutes ?? null,
                campus_zone: profile.campus_zone_id ?? null,
              },
              allowed_intents: [
                "filter_cuisine",
                "filter_budget",
                "filter_dietary",
                "clarify_time_window",
                "unsupported",
              ],
            },
          }
        );
        const sf = res.structured_filters;
        return {
          intent: res.intent,
          filters: {
            max_budget_inr: sf.max_budget_minor ? Math.round(sf.max_budget_minor / 100) : undefined,
            cuisine: sf.cuisines?.[0] ? cuisineSlugToLabel(sf.cuisines[0]) : undefined,
            veg_only: sf.dietary_tags?.some((t) => ["veg", "vegan"].includes(t)) ? true : undefined,
          },
          safe_message: res.safe_response,
          clarification_prompt: res.clarification_needed ? res.safe_response : undefined,
        };
      } catch {
        // Fallback deterministically
      }
    }

    const q = query.toLowerCase();
    if (/(order now|place order|pay|checkout|upi|book table)/.test(q)) {
      return {
        intent: "unsupported",
        filters: {},
        safe_message: "Assistant only sets discovery filters — it cannot place orders or process payments.",
      };
    }
    const budgetMatch = q.match(/(?:under|below|max|₹|rs\.?)\s*(\d{2,3})/);
    const etaMatch = q.match(/(\d{1,2})\s*(?:min|mins|minutes)/);
    const veg = /\b(veg|vegetarian|vegan)\b/.test(q) ? true : undefined;
    let cuisine: string | undefined;
    if (q.includes("dosa") || q.includes("south indian")) cuisine = "South Indian";
    else if (q.includes("north indian") || q.includes("thali")) cuisine = "North Indian";
    else if (q.includes("bowl")) cuisine = "Bowls";
    else if (q.includes("roll") || q.includes("wrap")) cuisine = "Wraps";
    else if (q.includes("biryani")) cuisine = "Biryani";
    else if (q.includes("salad")) cuisine = "Salads";

    return {
      intent: etaMatch ? "find_quick_bite" : "filter_food",
      filters: {
        max_budget_inr: budgetMatch ? Number(budgetMatch[1]) : undefined,
        max_eta_minutes: etaMatch ? Number(etaMatch[1]) : undefined,
        veg_only: veg,
        cuisine,
      },
      safe_message: profile.consents.ai_assist_consent
        ? "Applied discovery filters locally."
        : "Applied local keyword filters (enable AI Assist consent in Profile for Intelligence endpoint).",
    };
  };

  const rankCandidatesLive = async (filters: {
    maxBudgetInr?: number;
    cuisine?: string;
    vegOnly?: boolean;
  }): Promise<{ ranked: RankedFoodCandidate[]; source: "fastapi" | "local_fallback" }> => {
    if (token) {
      try {
        const qs = new URLSearchParams({ date: selectedDate });
        if (activeWindow?.id && !activeWindow.id.startsWith("mw_")) {
          qs.set("window_id", activeWindow.id);
        }
        if (filters.cuisine) qs.set("cuisine", cuisineLabelToSlug(filters.cuisine));
        if (filters.maxBudgetInr) qs.set("budget_band", inrToBudgetBand(filters.maxBudgetInr));

        const res = await coreApiFetch<CoreDiscoveryResponse>(
          coreApiUrl,
          `/v1/discovery/restaurants?${qs.toString()}`,
          { token }
        );
        const usable = res.meal_window?.available_minutes ?? activeWindow.usable_minutes;
        setIntelligenceStatus(res.fallback_used ? "fallback" : "live");
        setProviderMode(res.provider_mode);

        const mapped = res.items.map((item, idx) => mapCoreDiscoveryItem(item, idx, usable));
        const filtered = mapped.filter((c) => {
          if (filters.vegOnly && !c.is_veg_friendly) return false;
          if (filters.maxBudgetInr && c.price_for_one_inr > filters.maxBudgetInr) return false;
          return true;
        });

        return {
          ranked: filtered,
          source: res.fallback_used ? "local_fallback" : "fastapi",
        };
      } catch {
        // fallback cleanly
      }
    }

    return {
      ranked: deterministicRankFallback(
        activeWindow,
        profile,
        filters,
        candidates
      ),
      source: "local_fallback",
    };
  };

  const addToTray = (item: Omit<TrayItem, "qty">) => {
    setTray((prev) => {
      const sameRestaurant = prev.length === 0 || prev[0].candidateId === item.candidateId;
      const base = sameRestaurant ? prev : [];
      const existing = base.find((t) => t.dishId === item.dishId);
      if (existing) {
        return base.map((t) => (t.dishId === item.dishId ? { ...t, qty: t.qty + 1 } : t));
      }
      return [...base, { ...item, qty: 1 }];
    });
  };

  const updateTrayQty = (dishId: string, delta: number) => {
    setTray((prev) =>
      prev
        .map((t) => (t.dishId === dishId ? { ...t, qty: t.qty + delta } : t))
        .filter((t) => t.qty > 0)
    );
  };

  const clearTray = () => setTray([]);

  const placeDemoBreakOrder = () => {
    if (tray.length === 0) return;
    const totalInr = tray.reduce((s, t) => s + t.priceInr * t.qty, 0);
    const etaMinutes = Math.max(...tray.map((t) => t.prepMinutes + t.deliveryMinutes));
    setActiveOrder({
      orderId: `SIM-${String(Date.now()).slice(-4)}`,
      restaurantName: tray[0].restaurantName,
      candidateId: tray[0].candidateId,
      items: tray.map((t) => ({ dishId: t.dishId, dishName: t.dishName, qty: t.qty })),
      totalInr,
      etaMinutes,
      stageIndex: 1,
      rated: false,
    });
    setTray([]);
  };

  const advanceDemoOrderStage = () => {
    setActiveOrder((prev) => {
      if (!prev) return null;
      const next = Math.min(3, prev.stageIndex + 1) as 0 | 1 | 2 | 3;
      return { ...prev, stageIndex: next };
    });
  };

  const submitVerifiedDishRatings = (ratings: Record<string, number>) => {
    setDishRatings((prev) => {
      const next = { ...prev };
      for (const [dishId, stars] of Object.entries(ratings)) {
        if (stars < 1 || stars > 5) continue;
        const curr = next[dishId] ?? { avg: 4.5, count: 40, tags: ["Sample Preview"] };
        const newCount = curr.count + 1;
        const newAvg = Number(((curr.avg * curr.count + stars) / newCount).toFixed(1));
        next[dishId] = { ...curr, avg: newAvg, count: newCount, userRating: stars };
      }
      return next;
    });
    setActiveOrder((prev) => (prev ? { ...prev, rated: true } : null));
  };

  const dismissActiveOrder = () => setActiveOrder(null);

  const resetDemoState = () => {
    setDishRatings(DEFAULT_DISH_RATINGS);
    setActiveOrder(null);
    setTray([]);
    void switchDemoAccount("maya");
  };

  return (
    <QueryClientProvider client={queryClient}>
      <Bell2BiteContext.Provider
        value={{
          coreApiUrl,
          coreSyncStatus,
          syncNotice,
          activePersona,
          selectedDate,
          setSelectedDate,
          switchDemoAccount,
          refreshAll,
          profile,
          timetable,
          mealWindows,
          activeWindowId,
          setActiveWindowId,
          activeWindow,
          candidates,
          openTables,
          craveGraph,
          blockedHosts,
          intelligenceStatus,
          providerMode,
          addTimetableSlot,
          removeTimetableSlot,
          updateProfile,
          createOpenTable,
          requestJoinTable,
          decideJoinRequest,
          cancelMyTable,
          blockHost,
          interpretAssistantQuery,
          rankCandidatesLive,
          recordFoodEvent,
          tray,
          addToTray,
          updateTrayQty,
          clearTray,
          dishRatings,
          activeOrder,
          placeDemoBreakOrder,
          advanceDemoOrderStage,
          submitVerifiedDishRatings,
          dismissActiveOrder,
          resetDemoState,
        }}
      >
        {children}
      </Bell2BiteContext.Provider>
    </QueryClientProvider>
  );
}

export function useBell2Bite() {
  const ctx = useContext(Bell2BiteContext);
  if (!ctx) throw new Error("useBell2Bite must be used inside Bell2BiteProvider");
  return ctx;
}
