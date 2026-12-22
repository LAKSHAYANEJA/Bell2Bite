"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fixtures from "../contracts/fixtures.json";
import type {
  CampusOrderRecord,
  CampusPersona,
  CampusSpot,
  CollegeSummary,
  CraveGraphInsight,
  FoodCandidate,
  MealWindow,
  NotificationItem,
  OpenTable,
  PlaceCandidate,
  RankedFoodCandidate,
  SelectedLocation,
  SwiggyMcpConnectionStatus,
  TimetableSlot,
  UserProfile,
  VendorMenuItemPublic,
  VendorVenuePublic,
} from "../contracts";
import {
  budgetBandToInr,
  coreApiFetch,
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
import { capturePostHogEvent, initPostHogConfig } from "./posthog";

const AUTH_TOKEN_KEY = "bell2bite_student_token_v3";
const TRAY_STORAGE_KEY = "bell2bite_web_tray_v3";

export type AuthStatus = "checking" | "authenticated" | "unauthenticated";

export interface TrayItem {
  restaurantId: string;
  restaurantName: string;
  venueId?: string;
  dishId: string;
  dishName: string;
  priceInr: number;
  qty: number;
  prepMinutes: number;
  etaMinutes: number;
  swiggyDeeplink?: string;
}

export interface DishRatingInfo {
  avg: number;
  count: number;
  userSubmitted?: number;
}

export interface RegisterStepResult {
  status: "verification_sent";
  email: string;
  delivery_channel: "smtp" | "preview_fallback";
  preview_otp?: string;
  message: string;
}

export interface OnboardingPayload {
  campus_name: string;
  campus_persona?: CampusPersona;
  primary_college_id?: string | null;
  selected_locations?: SelectedLocation[];
  campus_zone_id: string;
  department_or_batch?: string;
  phone?: string;
  budget_band_inr: number;
  dietary: UserProfile["dietary"];
  favorite_cuisines: string[];
  default_safety_buffer_minutes: number;
  social_visibility_opt_in: boolean;
  analytics_consent: boolean;
  ai_assist_consent: boolean;
}

interface Bell2BiteContextValue {
  authStatus: AuthStatus;
  coreApiUrl: string;
  loadingData: boolean;
  syncNotice: string | null;
  selectedDate: string;
  setSelectedDate: (dateStr: string) => void;
  profile: UserProfile;
  timetable: TimetableSlot[];
  mealWindows: MealWindow[];
  activeWindow: MealWindow;
  setActiveWindowId: (id: string) => void;
  candidates: RankedFoodCandidate[];
  campusVenues: Array<{ venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] }>;
  campusOrders: CampusOrderRecord[];
  openTables: OpenTable[];
  craveGraph: CraveGraphInsight;
  blockedHosts: string[];
  tray: TrayItem[];
  dishRatings: Record<string, DishRatingInfo>;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  liveToastNotification: NotificationItem | null;
  dismissLiveToast: () => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  collegeSpots: CampusSpot[];
  fetchCollegeSpots: (collegeId: string) => Promise<CampusSpot[]>;
  searchPlaces: (q: string, coords?: { lat: number; lng: number }) => Promise<PlaceCandidate[]>;
  reversePlace: (lat: number, lng: number) => Promise<PlaceCandidate | null>;
  resolveCollege: (candidate: PlaceCandidate) => Promise<CollegeSummary>;
  addToTray: (candidate: FoodCandidate, dish: FoodCandidate["menu_highlights"][number]) => void;
  updateTrayQty: (dishId: string, delta: number) => void;
  clearTray: () => void;
  placeCampusOrder: (note?: string) => Promise<{ ok: boolean; message: string; order?: CampusOrderRecord }>;
  submitVerifiedDishRatings: (ratingsByDish: Record<string, number>) => void;
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => Promise<void>;
  removeTimetableSlot: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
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
    show_on_map?: boolean;
    map_lat?: number;
    map_lng?: number;
    college_id?: string | null;
    campus_spot_id?: string | null;
    custom_spot_name?: string | null;
    target_audience?: "students_primary" | "all_campus";
    partner_venue_id?: string | null;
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
    filters: { max_budget_inr?: number; max_eta_minutes?: number; cuisine?: string; veg_only?: boolean };
    safe_message: string;
    clarification_prompt?: string;
  }>;
  rankCandidatesLive: (filters: {
    maxBudgetInr?: number;
    cuisine?: string;
    vegOnly?: boolean;
  }) => Promise<{ ranked: RankedFoodCandidate[] }>;
  registerAccount: (input: {
    display_name: string;
    email: string;
    password: string;
    account_type?: CampusPersona;
  }) => Promise<RegisterStepResult>;
  resendOtp: (email: string, purpose: "signup_verify" | "password_reset") => Promise<RegisterStepResult>;
  verifyEmailOtp: (email: string, otp: string) => Promise<UserProfile>;
  loginWithPassword: (email: string, password: string) => Promise<UserProfile>;
  requestPasswordResetOtp: (email: string) => Promise<RegisterStepResult>;
  resetPasswordWithOtp: (email: string, otp: string, newPassword: string) => Promise<UserProfile>;
  completeOnboarding: (payload: OnboardingPayload) => Promise<void>;
  signOut: () => void;
  refreshAll: () => Promise<void>;
  swiggyStatus: SwiggyMcpConnectionStatus | null;
  refreshSwiggyStatus: () => Promise<void>;
  startSwiggyConnect: (returnTo?: string) => Promise<{ ok: boolean; message?: string }>;
  disconnectSwiggy: () => Promise<void>;
  deleteMyAccount: () => Promise<{ ok: boolean; message?: string }>;
}

const Bell2BiteContext = createContext<Bell2BiteContextValue | null>(null);

const DEFAULT_DISH_RATINGS: Record<string, DishRatingInfo> = {
  m1: { avg: 4.8, count: 84 },
  m2: { avg: 4.7, count: 63 },
  m3: { avg: 4.6, count: 142 },
  m4: { avg: 4.5, count: 118 },
  m3_hub: { avg: 4.7, count: 96 },
  m5: { avg: 4.4, count: 79 },
  m6: { avg: 4.6, count: 52 },
  m7: { avg: 4.7, count: 47 },
  m_thali: { avg: 4.5, count: 109 },
  m_pizza: { avg: 4.3, count: 38 },
};

const EMPTY_PROFILE: UserProfile = {
  id: "",
  display_name: "Campus Student",
  email: null,
  email_verified: false,
  onboarding_completed: false,
  campus: "Central Campus",
  campus_zone_id: "central_canteen",
  role: "student",
  dietary: "ALL",
  budget_band_inr: 180,
  favorite_cuisines: ["South Indian", "Bowls"],
  safety_buffer_minutes: 15,
  consents: {
    afterclass_opt_in: true,
    cravegraph_analytics_opt_in: true,
    ai_assist_consent: true,
  },
};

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
        label: "Open Campus Day",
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
        label: gap >= 40 ? "Prime Meal Break" : "Quick Class Gap",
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
  activeWindow: MealWindow,
  profile: UserProfile,
  filters: { maxBudgetInr?: number; cuisine?: string; vegOnly?: boolean },
  candidates: FoodCandidate[]
): RankedFoodCandidate[] {
  const effectiveBudget = filters.maxBudgetInr ?? profile.budget_band_inr;
  return candidates
    .map((c): RankedFoodCandidate | null => {
      const totalEta = c.prep_minutes + c.delivery_minutes;
      const bufferRemaining = activeWindow.usable_minutes - totalEta;
      const fitsWindow = c.is_available && bufferRemaining >= 0;

      if (filters.vegOnly && !c.is_veg_friendly) return null;
      if (filters.cuisine && filters.cuisine !== "All" && !c.cuisines.includes(filters.cuisine)) return null;

      let score = 0;
      const reasons: string[] = [];
      if (!c.is_available) {
        score = 5;
        reasons.push(c.unavailable_reason ?? "Kitchen paused");
      } else {
        if (fitsWindow) {
          score += 55 + Math.min(20, bufferRemaining);
          reasons.push(`Arrives ${bufferRemaining}m before class`);
        } else {
          score += 20;
          reasons.push(`Takes ${totalEta}m`);
        }
        if (c.price_for_one_inr <= effectiveBudget) {
          score += 18;
          reasons.push(`Within ₹${effectiveBudget} budget`);
        }
        if (c.cuisines.some((cu) => profile.favorite_cuisines.includes(cu))) {
          score += 10;
          reasons.push("Matches your favorites");
        }
      }

      const clamped = Math.max(5, Math.min(98, score));
      const scoreBand: RankedFoodCandidate["score_band"] = !c.is_available
        ? "TIGHT"
        : fitsWindow && clamped >= 75
        ? "HIGH"
        : fitsWindow
        ? "GOOD"
        : "TIGHT";

      return {
        ...c,
        rank: 0,
        score: clamped,
        score_band: scoreBand,
        fits_window: fitsWindow,
        total_eta_minutes: totalEta,
        buffer_remaining_minutes: bufferRemaining,
        reason_codes: [] as string[],
        reason_labels: reasons.slice(0, 3),
      };
    })
    .filter((item): item is RankedFoodCandidate => item !== null)
    .sort((a, b) => Number(b.fits_window) - Number(a.fits_window) || b.score - a.score)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function mapServerUserToProfile(meRes: CoreMeResponse): UserProfile {
  return {
    id: meRes.user.id,
    display_name: meRes.user.display_name,
    email: meRes.user.email ?? null,
    email_verified: meRes.user.email_verified ?? false,
    onboarding_completed: meRes.user.onboarding_completed ?? false,
    campus: meRes.user.campus_name || zoneToLabel(meRes.user.campus_zone_id),
    campus_name: meRes.user.campus_name ?? null,
    campus_persona: meRes.user.campus_persona ?? "student",
    primary_college_id: meRes.user.primary_college_id ?? null,
    selected_locations: Array.isArray(meRes.user.selected_locations) ? meRes.user.selected_locations : [],
    department_or_batch: meRes.user.department_or_batch ?? null,
    phone: meRes.user.phone ?? null,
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
}

export function Bell2BiteProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 25_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [coreApiUrl, setCoreApiUrl] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIstDate());
  const [loadingData, setLoadingData] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [timetableTimezone, setTimetableTimezone] = useState<string>("Asia/Kolkata");
  const [timetableMinWindow, setTimetableMinWindow] = useState<number>(15);
  const [timetableVersion, setTimetableVersion] = useState<number>(0);

  const [backendMealWindows, setBackendMealWindows] = useState<MealWindow[] | null>(null);
  const [backendCandidates, setBackendCandidates] = useState<RankedFoodCandidate[] | null>(null);
  const [campusVenues, setCampusVenues] = useState<
    Array<{ venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] }>
  >([]);
  const [campusOrders, setCampusOrders] = useState<CampusOrderRecord[]>([]);
  const [openTables, setOpenTables] = useState<OpenTable[]>([]);
  const [craveGraph, setCraveGraph] = useState<CraveGraphInsight>(
    fixtures.cravegraph as unknown as CraveGraphInsight
  );
  const [blockedHosts, setBlockedHosts] = useState<string[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string>("");

  const [tray, setTray] = useState<TrayItem[]>([]);
  const [dishRatings, setDishRatings] = useState<Record<string, DishRatingInfo>>(DEFAULT_DISH_RATINGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [liveToastNotification, setLiveToastNotification] = useState<NotificationItem | null>(null);
  const [collegeSpots, setCollegeSpots] = useState<CampusSpot[]>([]);
  const [swiggyStatus, setSwiggyStatus] = useState<SwiggyMcpConnectionStatus | null>(null);

  const loadFromServer = useCallback(async (baseUrl: string, bearer: string, dateStr: string, silent = false) => {
    if (!silent) setLoadingData(true);
    try {
      const [meRes, ttRes, mwRes, discRes, cgRes, ordersRes, notifRes, swiggyRes] = await Promise.all([
        coreApiFetch<CoreMeResponse>(baseUrl, "/v1/me", { token: bearer }),
        coreApiFetch<CoreTimetableResponse>(baseUrl, "/v1/timetable", { token: bearer }),
        coreApiFetch<CoreMealWindowsResponse>(baseUrl, `/v1/meal-windows?date=${encodeURIComponent(dateStr)}`, { token: bearer }),
        coreApiFetch<CoreDiscoveryResponse>(baseUrl, `/v1/discovery/restaurants?date=${encodeURIComponent(dateStr)}`, { token: bearer }),
        coreApiFetch<CoreCraveGraphResponse>(baseUrl, "/v1/cravegraph/insights?period=2026-W51&include_synthetic=true", { token: bearer }),
        coreApiFetch<{ items: CampusOrderRecord[] }>(baseUrl, "/v1/orders/me", { token: bearer }).catch(() => ({ items: [] })),
        coreApiFetch<{ items: NotificationItem[]; unread_count: number }>(baseUrl, "/v1/notifications", { token: bearer }).catch(() => ({ items: [], unread_count: 0 })),
        coreApiFetch<SwiggyMcpConnectionStatus>(baseUrl, "/v1/swiggy-mcp/status", { token: bearer }).catch(() => null),
      ]);
      setSwiggyStatus(swiggyRes);

      const mappedProfile = mapServerUserToProfile(meRes);
      setProfile(mappedProfile);
      setAuthStatus("authenticated");
      setTimetable(mapCoreTimetableSlots(ttRes.slots));
      setTimetableTimezone(ttRes.timezone || "Asia/Kolkata");
      setTimetableMinWindow(ttRes.min_window_minutes || 15);
      setTimetableVersion(ttRes.timetable_version);
      setNotifications(notifRes.items);
      setUnreadNotificationsCount(notifRes.unread_count);

      const collegeIds = Array.from(
        new Set(
          [
            mappedProfile.primary_college_id,
            ...(mappedProfile.selected_locations ?? []).map((l) => l.college_id),
          ].filter((x): x is string => Boolean(x))
        )
      );
      const firstCoord = mappedProfile.selected_locations?.[0] ?? null;
      const venueQuery = new URLSearchParams();
      if (collegeIds.length > 0) venueQuery.set("college_ids", collegeIds.join(","));
      if (firstCoord) {
        venueQuery.set("lat", String(firstCoord.lat));
        venueQuery.set("lng", String(firstCoord.lng));
      }

      const [venuesRes, spotsRes] = await Promise.all([
        coreApiFetch<{ items: Array<{ venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] }> }>(
          baseUrl,
          `/v1/venues${venueQuery.toString() ? `?${venueQuery.toString()}` : ""}`
        ).catch(() => ({ items: [] })),
        mappedProfile.primary_college_id
          ? coreApiFetch<{ items: CampusSpot[] }>(
              baseUrl,
              `/v1/colleges/${encodeURIComponent(mappedProfile.primary_college_id)}/spots`
            ).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
      ]);

      setCollegeSpots(spotsRes.items);

      const mappedWindows = mapCoreMealWindows(mwRes);
      setBackendMealWindows(mappedWindows);
      const usableMinutes = mappedWindows[0]?.usable_minutes ?? 35;

      const venueByCandId = new Map<string, { venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] }>();
      for (const item of venuesRes.items) {
        venueByCandId.set(`vendor_${item.venue.id}`, item);
      }
      setCampusVenues(venuesRes.items);
      setCampusOrders(ordersRes.items);

      setBackendCandidates(
        discRes.items.map((item, idx) =>
          mapCoreDiscoveryItem(item, idx, usableMinutes, venueByCandId.get(item.candidate_id), firstCoord)
        )
      );

      setCraveGraph(mapCoreCraveGraph(cgRes));

      if (meRes.user.role !== "partner_viewer") {
        try {
          const [otRes, blkRes] = await Promise.all([
            coreApiFetch<{ items: CoreOpenTableSummary[] }>(
              baseUrl,
              "/v1/open-tables?include_full=true&real_only=true&limit=40",
              { token: bearer }
            ),
            coreApiFetch<{ items: Array<{ blocked_user_id: string }> }>(
              baseUrl,
              "/v1/moderation/blocks",
              { token: bearer }
            ),
          ]);

          const detailPairs = await Promise.all(
            otRes.items
              .filter((t) => t.viewer_is_host || t.viewer_request_status === "accepted")
              .map(async (t) => {
                try {
                  const detail = await coreApiFetch<CoreOpenTableDetail>(
                    baseUrl,
                    `/v1/open-tables/${t.id}`,
                    { token: bearer }
                  );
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

      setSyncNotice(null);
      return mappedProfile;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setToken(null);
        setAuthStatus("unauthenticated");
      }
      setSyncNotice(
        err instanceof Error ? err.message : "Could not refresh campus kitchens right now."
      );
      throw err;
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedTray = localStorage.getItem(TRAY_STORAGE_KEY);
      if (savedTray) {
        const parsed = JSON.parse(savedTray);
        if (Array.isArray(parsed)) setTray(parsed);
      }
    } catch {
      // ignore storage issues
    }

    let cancelled = false;
    (async () => {
      const cfg = await fetchRuntimeConfig();
      if (cancelled) return;
      setCoreApiUrl(cfg.coreApiUrl);
      initPostHogConfig(cfg.posthogKey, cfg.posthogHost);

      const savedToken = localStorage.getItem(AUTH_TOKEN_KEY);
      if (!savedToken) {
        setAuthStatus("unauthenticated");
        return;
      }
      setToken(savedToken);
      try {
        await loadFromServer(cfg.coreApiUrl, savedToken, selectedDate);
      } catch {
        // 401 already switches to unauthenticated cleanly
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadFromServer]);

  useEffect(() => {
    if (!token || authStatus !== "authenticated" || !coreApiUrl) return;
    void loadFromServer(coreApiUrl, token, selectedDate).catch(() => undefined);
  }, [selectedDate]);

  useEffect(() => {
    if (!token || authStatus !== "authenticated" || !coreApiUrl) return;
    const stream = new EventSource(
      `${coreApiUrl.replace(/\/+$/, "")}/v1/events/stream?token=${encodeURIComponent(token)}`
    );
    const silentSync = () => {
      void loadFromServer(coreApiUrl, token, selectedDate, true).catch(() => undefined);
    };

    stream.addEventListener("notification", (ev) => {
      try {
        const n = JSON.parse((ev as MessageEvent).data) as NotificationItem;
        setLiveToastNotification(n);
        setNotifications((prev) => [n, ...prev.filter((p) => p.id !== n.id)]);
        setUnreadNotificationsCount((c) => c + 1);
      } catch {
        // ignore
      }
      silentSync();
    });
    stream.addEventListener("order_sync", silentSync);
    stream.addEventListener("afterclass_sync", silentSync);
    stream.addEventListener("campus_sync", silentSync);
    stream.addEventListener("venue_sync", silentSync);

    const poll = setInterval(silentSync, 20_000);
    return () => {
      stream.close();
      clearInterval(poll);
    };
  }, [token, authStatus, coreApiUrl, selectedDate, loadFromServer]);

  useEffect(() => {
    try {
      localStorage.setItem(TRAY_STORAGE_KEY, JSON.stringify(tray));
    } catch {
      // ignore
    }
  }, [tray]);

  const resolveCoreApiUrl = useCallback(async () => {
    if (coreApiUrl) return coreApiUrl;
    const cfg = await fetchRuntimeConfig();
    setCoreApiUrl(cfg.coreApiUrl);
    initPostHogConfig(cfg.posthogKey, cfg.posthogHost);
    return cfg.coreApiUrl;
  }, [coreApiUrl]);

  const establishSession = useCallback(
    async (accessToken: string, baseUrlOverride?: string) => {
      const base = baseUrlOverride || (await resolveCoreApiUrl());
      localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
      setToken(accessToken);
      setActiveWindowId("");
      return loadFromServer(base, accessToken, selectedDate);
    },
    [loadFromServer, resolveCoreApiUrl, selectedDate]
  );

  const registerAccount = async (input: {
    display_name: string;
    email: string;
    password: string;
    account_type?: CampusPersona;
  }) => {
    const base = await resolveCoreApiUrl();
    return coreApiFetch<RegisterStepResult>(base, "/v1/auth/register", {
      method: "POST",
      body: { ...input, account_type: input.account_type ?? "student" },
    });
  };

  const resendOtp = async (email: string, purpose: "signup_verify" | "password_reset") => {
    const base = await resolveCoreApiUrl();
    return coreApiFetch<RegisterStepResult>(base, "/v1/auth/resend-otp", {
      method: "POST",
      body: { email, purpose },
    });
  };

  const verifyEmailOtp = async (email: string, otp: string) => {
    const base = await resolveCoreApiUrl();
    const res = await coreApiFetch<{ access_token: string }>(base, "/v1/auth/verify-email", {
      method: "POST",
      body: { email, otp, account_type: "student" },
    });
    return establishSession(res.access_token, base);
  };

  const loginWithPassword = async (email: string, password: string) => {
    const base = await resolveCoreApiUrl();
    const res = await coreApiFetch<{ access_token: string }>(base, "/v1/auth/login", {
      method: "POST",
      body: { email, password, portal: "student" },
    });
    return establishSession(res.access_token, base);
  };

  const requestPasswordResetOtp = async (email: string) => {
    const base = await resolveCoreApiUrl();
    return coreApiFetch<RegisterStepResult>(base, "/v1/auth/forgot-password", {
      method: "POST",
      body: { email },
    });
  };

  const resetPasswordWithOtp = async (email: string, otp: string, newPassword: string) => {
    const base = await resolveCoreApiUrl();
    const res = await coreApiFetch<{ access_token: string }>(base, "/v1/auth/reset-password", {
      method: "POST",
      body: { email, otp, new_password: newPassword },
    });
    return establishSession(res.access_token, base);
  };

  const completeOnboarding = async (payload: OnboardingPayload) => {
    if (!token) throw new Error("Please sign in again.");
    await coreApiFetch<CoreMeResponse>(coreApiUrl, "/v1/me/onboarding", {
      method: "POST",
      token,
      body: {
        campus_name: payload.campus_name,
        campus_persona: payload.campus_persona ?? "student",
        primary_college_id: payload.primary_college_id ?? null,
        selected_locations: payload.selected_locations ?? [],
        campus_zone_id: (
          ["south_gate", "north_quad", "central_canteen", "engineering_block", "hostel_zone", "library_plaza"].includes(
            payload.campus_zone_id
          )
            ? payload.campus_zone_id
            : "central_canteen"
        ),
        department_or_batch: payload.department_or_batch || null,
        phone: payload.phone || null,
        budget_band: inrToBudgetBand(payload.budget_band_inr),
        max_budget_minor: payload.budget_band_inr * 100,
        dietary_preferences: modeToDietaryTags(payload.dietary),
        cuisine_preferences: payload.favorite_cuisines.map(cuisineLabelToSlug),
        default_safety_buffer_minutes: payload.default_safety_buffer_minutes,
        default_min_window_minutes: 15,
        social_visibility_opt_in: payload.social_visibility_opt_in,
        analytics_consent: payload.analytics_consent,
        ai_assist_consent: payload.ai_assist_consent,
      },
    });
    await loadFromServer(coreApiUrl, token, selectedDate);
  };

  const signOut = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setAuthStatus("unauthenticated");
    setProfile(EMPTY_PROFILE);
    setOpenTables([]);
    setCampusOrders([]);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!token) return;
    await loadFromServer(coreApiUrl, token, selectedDate);
  }, [coreApiUrl, loadFromServer, selectedDate, token]);

  const refreshSwiggyStatus = useCallback(async () => {
    if (!token) return;
    const statusRes = await coreApiFetch<SwiggyMcpConnectionStatus>(
      coreApiUrl,
      "/v1/swiggy-mcp/status",
      { token }
    ).catch(() => null);
    setSwiggyStatus(statusRes);
  }, [coreApiUrl, token]);

  const startSwiggyConnect = async (returnTo = "/preferences?swiggy=connected") => {
    if (!token) return { ok: false, message: "Please sign in first." };
    const fullReturn =
      typeof window !== "undefined" && returnTo.startsWith("/")
        ? `${window.location.origin}${returnTo}`
        : returnTo;
    try {
      const res = await coreApiFetch<{ authorize_url: string }>(
        coreApiUrl,
        "/v1/swiggy-mcp/oauth/start",
        {
          method: "POST",
          token,
          body: { return_to: fullReturn, client_platform: "web" },
        }
      );
      if (typeof window !== "undefined" && res.authorize_url) {
        capturePostHogEvent(
          "swiggy_connect_started",
          { surface: "web" },
          profile.consents.cravegraph_analytics_opt_in !== false
        );
        window.location.assign(res.authorize_url);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Could not open Swiggy sign-in right now.",
      };
    }
  };

  const disconnectSwiggy = async () => {
    if (!token) return;
    await coreApiFetch(coreApiUrl, "/v1/swiggy-mcp/connection", {
      method: "DELETE",
      token,
    }).catch(() => undefined);
    setSwiggyStatus((prev) =>
      prev ? { ...prev, connected: false, status: "disconnected" } : null
    );
    await loadFromServer(coreApiUrl, token, selectedDate, true);
  };

  const deleteMyAccount = async () => {
    if (!token) return { ok: false, message: "Please sign in again." };
    try {
      await coreApiFetch(coreApiUrl, "/v1/me", {
        method: "DELETE",
        token,
      });
      signOut();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Could not remove account right now.",
      };
    }
  };

  const mealWindows = useMemo(() => {
    if (backendMealWindows) return backendMealWindows;
    return computeMealWindows(timetable, profile.safety_buffer_minutes, getWeekdayFromIsoDate(selectedDate));
  }, [backendMealWindows, timetable, profile.safety_buffer_minutes, selectedDate]);

  const activeWindow = useMemo(
    () => mealWindows.find((w) => w.id === activeWindowId) ?? mealWindows[0],
    [mealWindows, activeWindowId]
  );

  const candidates = useMemo(() => {
    return backendCandidates ?? [];
  }, [backendCandidates]);

  const addTimetableSlot = async (slot: Omit<TimetableSlot, "id">) => {
    if (!token) return;
    const nextSlots = [...timetable, { ...slot, id: `local_${Date.now()}` }];
    const updated = await coreApiFetch<CoreTimetableResponse>(coreApiUrl, "/v1/timetable", {
      method: "PUT",
      token,
      body: {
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
          campus_zone: s.campus_zone ?? (profile.campus_zone_id || "central_canteen"),
          is_active: true,
        })),
      },
    });
    setTimetable(mapCoreTimetableSlots(updated.slots));
    setTimetableVersion(updated.timetable_version);
    await loadFromServer(coreApiUrl, token, selectedDate);
  };

  const removeTimetableSlot = async (id: string) => {
    if (!token) return;
    const remaining = timetable.filter((s) => s.id !== id);
    const updated = await coreApiFetch<CoreTimetableResponse>(coreApiUrl, "/v1/timetable", {
      method: "PUT",
      token,
      body: {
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
      },
    });
    setTimetable(mapCoreTimetableSlots(updated.slots));
    setTimetableVersion(updated.timetable_version);
    await loadFromServer(coreApiUrl, token, selectedDate);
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
    if (patch.campus_name !== undefined) prefBody.campus_name = patch.campus_name;
    if (patch.campus_persona !== undefined) prefBody.campus_persona = patch.campus_persona;
    if (patch.department_or_batch !== undefined) prefBody.department_or_batch = patch.department_or_batch;
    if (patch.primary_college_id !== undefined) prefBody.primary_college_id = patch.primary_college_id;
    if (patch.selected_locations !== undefined) prefBody.selected_locations = patch.selected_locations;
    if (patch.campus_zone_id !== undefined) {
      prefBody.campus_zone_id = ["south_gate", "north_quad", "central_canteen", "engineering_block", "hostel_zone", "library_plaza"].includes(
        patch.campus_zone_id ?? ""
      )
        ? patch.campus_zone_id
        : "central_canteen";
    }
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

    await loadFromServer(coreApiUrl, token, selectedDate);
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
          coarse_area: event.coarse_area ?? profile.campus_zone_id ?? "central_canteen",
          cuisine: event.cuisine ? cuisineLabelToSlug(event.cuisine) : "unspecified",
          budget_band: event.budget_band ?? inrToBudgetBand(profile.budget_band_inr),
          occurred_at: new Date().toISOString(),
        },
      });
    } catch {
      // silent telemetry opt-in failure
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
    show_on_map?: boolean;
    map_lat?: number;
    map_lng?: number;
    college_id?: string | null;
    campus_spot_id?: string | null;
    custom_spot_name?: string | null;
    target_audience?: "students_primary" | "all_campus";
    partner_venue_id?: string | null;
  }) => {
    if (!token) return { ok: false, message: "Please sign in to host a table." };
    try {
      const startIso = input.start_at || new Date(Date.now() + 90 * 60 * 1000).toISOString();
      await coreApiFetch<CoreOpenTableDetail>(coreApiUrl, "/v1/open-tables", {
        method: "POST",
        token,
        body: {
          title: input.title,
          start_at: startIso,
          area_id: input.area_id || profile.campus_zone_id || "central_canteen",
          cuisine: cuisineLabelToSlug(input.cuisine),
          budget_band: inrToBudgetBand(input.budget_band_inr),
          capacity: Math.max(2, Math.min(12, input.max_seats)),
          visibility: "campus_opt_in",
          house_rules: input.house_rules || "Prompt meetup before class bell; split fairly.",
          venue_note: input.venue_note || `${input.coarse_area} meetup spot`,
          show_on_map: input.show_on_map ?? true,
          map_lat: input.map_lat ?? null,
          map_lng: input.map_lng ?? null,
          college_id: input.college_id ?? profile.primary_college_id ?? null,
          campus_spot_id: input.campus_spot_id ?? null,
          custom_spot_name: input.custom_spot_name ?? input.coarse_area,
          target_audience: input.target_audience ?? "students_primary",
          partner_venue_id: input.partner_venue_id ?? null,
        },
      });
      await recordFoodEvent({
        event_type: "open_table_created",
        coarse_area: input.area_id || "south_gate",
        cuisine: input.cuisine,
        budget_band: inrToBudgetBand(input.budget_band_inr),
      });
      capturePostHogEvent(
        "afterclass_table_created",
        { capacity: input.max_seats, has_map_pin: Boolean(input.show_on_map ?? true) },
        profile.consents.cravegraph_analytics_opt_in !== false
      );
      await loadFromServer(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Your table is now live on the AfterClass campus map!" };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Could not publish table." };
    }
  };

  const requestJoinTable = async (tableId: string, note: string) => {
    if (!token) return { ok: false, message: "Please sign in first." };
    try {
      await coreApiFetch(coreApiUrl, `/v1/open-tables/${encodeURIComponent(tableId)}/requests`, {
        method: "POST",
        token,
        body: { note: note.trim() || "Joining for this break!" },
      });
      await recordFoodEvent({ event_type: "join_request_created" });
      await loadFromServer(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Join request sent to the host!" };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Could not send request." };
    }
  };

  const decideJoinRequest = async (
    tableId: string,
    requestId: string,
    action: "ACCEPTED" | "DECLINED"
  ) => {
    if (!token) return { ok: false, message: "Please sign in first." };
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
      await loadFromServer(coreApiUrl, token, selectedDate);
      return {
        ok: true,
        message: action === "ACCEPTED" ? "Seat confirmed! Meetup note shared." : "Request declined.",
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Unable to update request." };
    }
  };

  const cancelMyTable = async (tableId: string) => {
    if (!token) return { ok: false, message: "Please sign in first." };
    try {
      await coreApiFetch(coreApiUrl, `/v1/open-tables/${encodeURIComponent(tableId)}/cancel`, {
        method: "POST",
        token,
      });
      await loadFromServer(coreApiUrl, token, selectedDate);
      return { ok: true, message: "Table closed." };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Could not close table." };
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
            details: "Hidden by user safety block.",
          },
        }).catch(() => undefined);
      }
      await loadFromServer(coreApiUrl, token, selectedDate);
    } catch {
      // handled gracefully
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
        // Fallback below
      }
    }

    const q = query.toLowerCase();
    const budgetMatch = q.match(/(?:under|below|max|₹|rs\.?)\s*(\d{2,3})/);
    const etaMatch = q.match(/(\d{1,2})\s*(?:min|mins|minutes)/);
    const veg = /\b(veg|vegetarian|vegan)\b/.test(q) ? true : undefined;
    let cuisine: string | undefined;
    if (q.includes("dosa") || q.includes("south indian")) cuisine = "South Indian";
    else if (q.includes("north indian") || q.includes("thali")) cuisine = "North Indian";
    else if (q.includes("bowl")) cuisine = "Bowls";
    else if (q.includes("wrap") || q.includes("roll")) cuisine = "Wraps";
    else if (q.includes("salad")) cuisine = "Salads";
    else if (q.includes("biryani")) cuisine = "Biryani";

    return {
      intent: "filter_cuisine",
      filters: {
        max_budget_inr: budgetMatch ? Number(budgetMatch[1]) : undefined,
        max_eta_minutes: etaMatch ? Number(etaMatch[1]) : undefined,
        cuisine,
        veg_only: veg,
      },
      safe_message: "Smart break filters applied!",
    };
  };

  const rankCandidatesLive = async (filters: {
    maxBudgetInr?: number;
    cuisine?: string;
    vegOnly?: boolean;
  }) => {
    if (token) {
      try {
        const params = new URLSearchParams({ date: selectedDate });
        if (activeWindow?.id && !activeWindow.id.startsWith("mw_")) {
          params.set("window_id", activeWindow.id);
        }
        if (filters.cuisine && filters.cuisine !== "All") {
          params.set("cuisine", cuisineLabelToSlug(filters.cuisine));
        }
        if (filters.maxBudgetInr) {
          params.set("budget_band", inrToBudgetBand(filters.maxBudgetInr));
        }
        const discRes = await coreApiFetch<CoreDiscoveryResponse>(
          coreApiUrl,
          `/v1/discovery/restaurants?${params.toString()}`,
          { token }
        );
        const venueByCandId = new Map<string, { venue: VendorVenuePublic; menu_items: VendorMenuItemPublic[] }>();
        for (const item of campusVenues) {
          venueByCandId.set(`vendor_${item.venue.id}`, item);
        }
        let ranked = discRes.items.map((item, idx) =>
          mapCoreDiscoveryItem(item, idx, activeWindow.usable_minutes, venueByCandId.get(item.candidate_id))
        );
        if (filters.vegOnly) ranked = ranked.filter((c) => c.is_veg_friendly);
        if (filters.maxBudgetInr) ranked = ranked.filter((c) => c.price_for_one_inr <= filters.maxBudgetInr!);
        return { ranked };
      } catch {
        // fallback locally
      }
    }
    return {
      ranked: deterministicRankFallback(activeWindow, profile, filters, candidates),
    };
  };

  const addToTray = (candidate: FoodCandidate, dish: FoodCandidate["menu_highlights"][number]) => {
    setTray((prev) => {
      const sameVendor = prev.length === 0 || prev[0].restaurantId === candidate.id;
      const base = sameVendor ? prev : [];
      const existing = base.find((i) => i.dishId === dish.id);
      if (existing) {
        return base.map((i) => (i.dishId === dish.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...base,
        {
          restaurantId: candidate.id,
          restaurantName: candidate.restaurant_name,
          venueId: candidate.venue_id,
          dishId: dish.id,
          dishName: dish.name,
          priceInr: dish.price_inr,
          qty: 1,
          prepMinutes: dish.prep_minutes,
          etaMinutes: candidate.prep_minutes + candidate.delivery_minutes,
          swiggyDeeplink: candidate.swiggy_deeplink,
        },
      ];
    });
  };

  const updateTrayQty = (dishId: string, delta: number) => {
    setTray((prev) =>
      prev
        .map((i) => (i.dishId === dishId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const clearTray = () => setTray([]);

  const placeCampusOrder = async (note?: string) => {
    if (!token || tray.length === 0) {
      return { ok: false, message: "Your tray is empty." };
    }
    const total = tray.reduce((sum, i) => sum + i.priceInr * i.qty, 0);
    try {
      const created = await coreApiFetch<CampusOrderRecord>(coreApiUrl, "/v1/orders", {
        method: "POST",
        token,
        body: {
          venue_id: tray[0].venueId ?? null,
          venue_name: tray[0].restaurantName,
          items: tray.map((i) => ({
            item_id: i.dishId,
            name: i.dishName,
            qty: i.qty,
            unit_price_inr: i.priceInr,
          })),
          total_inr: total,
          pickup_window_label: `${activeWindow.start_time} – ${activeWindow.end_time}`,
          note: note?.trim() || null,
        },
      });
      await recordFoodEvent({ event_type: "dining_intent_completed" });
      capturePostHogEvent(
        "campus_order_placed",
        { total_inr: total, item_count: tray.reduce((s, i) => s + i.qty, 0) },
        profile.consents.cravegraph_analytics_opt_in !== false
      );
      clearTray();
      await loadFromServer(coreApiUrl, token, selectedDate);
      return {
        ok: true,
        message: `Order confirmed! Pickup code ${created.pickup_code}`,
        order: created,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Could not send order." };
    }
  };

  const dismissLiveToast = () => setLiveToastNotification(null);

  const markNotificationRead = async (id: string) => {
    if (!token) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadNotificationsCount((c) => Math.max(0, c - 1));
    await coreApiFetch(coreApiUrl, `/v1/notifications/${encodeURIComponent(id)}/read`, {
      method: "POST",
      token,
    }).catch(() => undefined);
  };

  const markAllNotificationsRead = async () => {
    if (!token) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadNotificationsCount(0);
    await coreApiFetch(coreApiUrl, "/v1/notifications/read-all", {
      method: "POST",
      token,
    }).catch(() => undefined);
  };

  const fetchCollegeSpots = async (collegeId: string): Promise<CampusSpot[]> => {
    const res = await coreApiFetch<{ items: CampusSpot[] }>(
      coreApiUrl,
      `/v1/colleges/${encodeURIComponent(collegeId)}/spots`
    ).catch(() => ({ items: [] }));
    return res.items;
  };

  const searchPlaces = async (q: string, coords?: { lat: number; lng: number }): Promise<PlaceCandidate[]> => {
    const sp = new URLSearchParams({ q });
    if (coords) {
      sp.set("lat", String(coords.lat));
      sp.set("lng", String(coords.lng));
    }
    const res = await coreApiFetch<{ items: PlaceCandidate[] }>(coreApiUrl, `/v1/places/search?${sp.toString()}`);
    return res.items;
  };

  const reversePlace = async (lat: number, lng: number): Promise<PlaceCandidate | null> => {
    const res = await coreApiFetch<{ item: PlaceCandidate | null }>(
      coreApiUrl,
      `/v1/places/reverse?lat=${lat}&lng=${lng}`
    );
    return res.item;
  };

  const resolveCollege = async (candidate: PlaceCandidate): Promise<CollegeSummary> => {
    return coreApiFetch<CollegeSummary>(coreApiUrl, "/v1/colleges/resolve", {
      method: "POST",
      token,
      body: {
        name: candidate.name,
        place_label: candidate.place_label,
        osm_place_id: candidate.osm_place_id ?? null,
        city_or_village: candidate.city_or_village ?? null,
        district: candidate.district ?? null,
        state: candidate.state ?? null,
        pincode: candidate.pincode ?? null,
        country: candidate.country || "India",
        lat: candidate.lat,
        lng: candidate.lng,
      },
    });
  };

  const submitVerifiedDishRatings = (ratingsByDish: Record<string, number>) => {
    setDishRatings((prev) => {
      const updated = { ...prev };
      for (const [dishId, stars] of Object.entries(ratingsByDish)) {
        if (stars < 1 || stars > 5) continue;
        const curr = prev[dishId] ?? { avg: 4.5, count: 1 };
        const nextCount = curr.count + 1;
        const nextAvg = Math.round(((curr.avg * curr.count + stars) / nextCount) * 10) / 10;
        updated[dishId] = { avg: nextAvg, count: nextCount, userSubmitted: stars };
      }
      return updated;
    });
  };

  return (
    <QueryClientProvider client={queryClient}>
      <Bell2BiteContext.Provider
        value={{
          authStatus,
          coreApiUrl,
          loadingData,
          syncNotice,
          selectedDate,
          setSelectedDate,
          profile,
          timetable,
          mealWindows,
          activeWindow,
          setActiveWindowId,
          candidates,
          campusVenues,
          campusOrders,
          openTables,
          craveGraph,
          blockedHosts,
          tray,
          dishRatings,
          notifications,
          unreadNotificationsCount,
          liveToastNotification,
          dismissLiveToast,
          markNotificationRead,
          markAllNotificationsRead,
          collegeSpots,
          fetchCollegeSpots,
          searchPlaces,
          reversePlace,
          resolveCollege,
          addToTray,
          updateTrayQty,
          clearTray,
          placeCampusOrder,
          submitVerifiedDishRatings,
          addTimetableSlot,
          removeTimetableSlot,
          updateProfile,
          recordFoodEvent,
          createOpenTable,
          requestJoinTable,
          decideJoinRequest,
          cancelMyTable,
          blockHost,
          interpretAssistantQuery,
          rankCandidatesLive,
          registerAccount,
          resendOtp,
          verifyEmailOtp,
          loginWithPassword,
          requestPasswordResetOtp,
          resetPasswordWithOtp,
          completeOnboarding,
          signOut,
          refreshAll,
          swiggyStatus,
          refreshSwiggyStatus,
          startSwiggyConnect,
          disconnectSwiggy,
          deleteMyAccount,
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
