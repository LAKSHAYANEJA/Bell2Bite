"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fixtures from "../contracts/fixtures.json";
import type {
  CraveGraphInsight,
  FoodCandidate,
  MealWindow,
  OpenTable,
  RankedFoodCandidate,
  TimetableSlot,
  UserProfile,
} from "../contracts";

const STORAGE_KEY = "bell2bite_mvp_state_v1";
const INTELLIGENCE_URL =
  process.env.NEXT_PUBLIC_INTELLIGENCE_API_URL ?? "http://localhost:8000";

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function computeMealWindows(
  slots: TimetableSlot[],
  safetyBufferMin: number,
  weekday: TimetableSlot["weekday"] = "TUE"
): MealWindow[] {
  const daySlots = [...slots]
    .filter((s) => s.weekday === weekday)
    .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));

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

  const windows: MealWindow[] = [];
  for (let i = 0; i < daySlots.length - 1; i++) {
    const curr = daySlots[i];
    const next = daySlots[i + 1];
    const gap = toMinutes(next.start_time) - toMinutes(curr.end_time);
    if (gap >= 20) {
      const usable = Math.max(0, gap - safetyBufferMin);
      windows.push({
        id: `mw_${curr.id}_${next.id}`,
        label: gap >= 40 ? "Prime Lunch Break" : "Quick Class Gap",
        start_time: curr.end_time,
        end_time: next.start_time,
        total_gap_minutes: gap,
        safety_buffer_minutes: safetyBufferMin,
        usable_minutes: usable,
        next_class_title: `${next.course_code} • ${next.course_title}`,
        next_class_time: next.start_time,
        is_active: windows.length === 0,
      });
    }
  }

  const last = daySlots[daySlots.length - 1];
  windows.push({
    id: `mw_after_${last.id}`,
    label: "After-Class Evening Window",
    start_time: last.end_time,
    end_time: "18:00",
    total_gap_minutes: Math.max(45, toMinutes("18:00") - toMinutes(last.end_time)),
    safety_buffer_minutes: safetyBufferMin,
    usable_minutes: Math.max(35, toMinutes("18:00") - toMinutes(last.end_time) - safetyBufferMin),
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
  stageIndex: 0 | 1 | 2 | 3; // 0: Accepted, 1: Cooking, 2: Walking to Gate, 3: Delivered (Rateable)
  rated: boolean;
}

const DEFAULT_DISH_RATINGS: Record<string, DishRatingInfo> = {
  m1: { avg: 4.6, count: 128, tags: ["⚡ Fast Prep", "💪 High Protein"] },
  m2: { avg: 4.4, count: 94, tags: ["💸 Worth ₹119", "🔥 Served Hot"] },
  m3: { avg: 4.7, count: 215, tags: ["⚡ 7m Express", "⭐ Student #1"] },
  m4: { avg: 4.5, count: 162, tags: ["💸 Under ₹80", "🌿 Light"] },
  m5: { avg: 4.3, count: 76, tags: ["🏃 Grab & Go", "🔥 Smoky"] },
  m6: { avg: 4.5, count: 112, tags: ["🍲 Rich Flavor", "⏰ Best for 45m+"] },
  m7: { avg: 4.7, count: 89, tags: ["🥗 Fresh Bowl", "🌿 Pure Veg"] },
};

interface Bell2BiteContextValue {
  profile: UserProfile;
  timetable: TimetableSlot[];
  mealWindows: MealWindow[];
  activeWindowId: string;
  setActiveWindowId: (id: string) => void;
  activeWindow: MealWindow;
  candidates: FoodCandidate[];
  openTables: OpenTable[];
  craveGraph: CraveGraphInsight;
  blockedHosts: string[];
  intelligenceStatus: "checking" | "live" | "fallback";
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => void;
  removeTimetableSlot: (id: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  createOpenTable: (input: {
    title: string;
    meal_time_label: string;
    cuisine: string;
    budget_band_inr: number;
    coarse_area: string;
    max_seats: number;
  }) => void;
  requestJoinTable: (tableId: string, note: string) => { ok: boolean; message: string };
  decideJoinRequest: (tableId: string, requestId: string, action: "ACCEPTED" | "DECLINED") => void;
  cancelMyTable: (tableId: string) => void;
  blockHost: (hostName: string) => void;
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
  const [profile, setProfile] = useState<UserProfile>(fixtures.me as UserProfile);
  const [timetable, setTimetable] = useState<TimetableSlot[]>(fixtures.timetable as TimetableSlot[]);
  const [openTables, setOpenTables] = useState<OpenTable[]>(fixtures.open_tables as OpenTable[]);
  const [blockedHosts, setBlockedHosts] = useState<string[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string>("");
  const [intelligenceStatus, setIntelligenceStatus] = useState<"checking" | "live" | "fallback">("checking");
  const [tray, setTray] = useState<TrayItem[]>([]);
  const [dishRatings, setDishRatings] = useState<Record<string, DishRatingInfo>>(DEFAULT_DISH_RATINGS);
  const [activeOrder, setActiveOrder] = useState<ActiveBreakOrder | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.profile) setProfile(parsed.profile);
        if (parsed.timetable) setTimetable(parsed.timetable);
        if (parsed.openTables) setOpenTables(parsed.openTables);
        if (parsed.blockedHosts) setBlockedHosts(parsed.blockedHosts);
        if (parsed.dishRatings) setDishRatings(parsed.dishRatings);
        if (parsed.activeOrder) setActiveOrder(parsed.activeOrder);
      }
    } catch {
      // Ignore corrupt local state and keep seed fixtures
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ profile, timetable, openTables, blockedHosts, dishRatings, activeOrder })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [profile, timetable, openTables, blockedHosts, dishRatings, activeOrder]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${INTELLIGENCE_URL}/health`, { signal: AbortSignal.timeout(1500) })
      .then((res) => (res.ok ? "live" : "fallback"))
      .catch(() => "fallback" as const)
      .then((status) => {
        if (!cancelled) setIntelligenceStatus(status as "live" | "fallback");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const mealWindows = useMemo(
    () => computeMealWindows(timetable, profile.safety_buffer_minutes, "TUE"),
    [timetable, profile.safety_buffer_minutes]
  );

  const activeWindow = useMemo(
    () => mealWindows.find((w) => w.id === activeWindowId) ?? mealWindows[0],
    [mealWindows, activeWindowId]
  );

  const addTimetableSlot = (slot: Omit<TimetableSlot, "id">) => {
    setTimetable((prev) => [...prev, { ...slot, id: `slot_${Date.now()}` }]);
  };

  const removeTimetableSlot = (id: string) => {
    setTimetable((prev) => prev.filter((s) => s.id !== id));
  };

  const updateProfile = (patch: Partial<UserProfile>) => {
    setProfile((prev) => ({
      ...prev,
      ...patch,
      consents: patch.consents ? { ...prev.consents, ...patch.consents } : prev.consents,
    }));
  };

  const createOpenTable = (input: {
    title: string;
    meal_time_label: string;
    cuisine: string;
    budget_band_inr: number;
    coarse_area: string;
    max_seats: number;
  }) => {
    const newTbl: OpenTable = {
      id: `tbl_${Date.now()}`,
      host_name: profile.display_name,
      host_badge: "Host • Verified Student",
      title: input.title,
      meal_time_label: input.meal_time_label,
      cuisine: input.cuisine,
      budget_band_inr: input.budget_band_inr,
      coarse_area: input.coarse_area,
      max_seats: input.max_seats,
      filled_seats: 1,
      status: "OPEN",
      is_mine: true,
      requests: [],
    };
    setOpenTables((prev) => [newTbl, ...prev]);
  };

  const requestJoinTable = (tableId: string, note: string) => {
    if (!profile.consents.afterclass_opt_in) {
      return { ok: false, message: "Enable AFTERCLASS opt-in in Preferences before joining a table." };
    }
    const target = openTables.find((t) => t.id === tableId);
    if (!target) return { ok: false, message: "Table not found." };
    if (target.status !== "OPEN" || target.filled_seats >= target.max_seats) {
      return { ok: false, message: "Table is already full or closed." };
    }
    if (target.requests.some((r) => r.requester_name === profile.display_name)) {
      return { ok: false, message: "You already sent a join request for this table." };
    }
    setOpenTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? {
              ...t,
              requests: [
                ...t.requests,
                {
                  id: `req_${Date.now()}`,
                  table_id: tableId,
                  requester_name: profile.display_name,
                  requester_note: note || "Joining for this break!",
                  status: "PENDING",
                  created_at: new Date().toISOString(),
                },
              ],
            }
          : t
      )
    );
    return { ok: true, message: "Join request sent to host!" };
  };

  const decideJoinRequest = (
    tableId: string,
    requestId: string,
    action: "ACCEPTED" | "DECLINED"
  ) => {
    setOpenTables((prev) =>
      prev.map((t) => {
        if (t.id !== tableId) return t;
        const req = t.requests.find((r) => r.id === requestId);
        if (!req || req.status !== "PENDING") return t;
        if (action === "ACCEPTED" && t.filled_seats >= t.max_seats) return t;
        const nextSeats = action === "ACCEPTED" ? t.filled_seats + 1 : t.filled_seats;
        return {
          ...t,
          filled_seats: nextSeats,
          status: nextSeats >= t.max_seats ? "FULL" : t.status,
          requests: t.requests.map((r) => (r.id === requestId ? { ...r, status: action } : r)),
        };
      })
    );
  };

  const cancelMyTable = (tableId: string) => {
    setOpenTables((prev) =>
      prev.map((t) => (t.id === tableId && t.is_mine ? { ...t, status: "CANCELLED" } : t))
    );
  };

  const blockHost = (hostName: string) => {
    setBlockedHosts((prev) => (prev.includes(hostName) ? prev : [...prev, hostName]));
  };

  const interpretAssistantQuery = async (query: string) => {
    try {
      const res = await fetch(`${INTELLIGENCE_URL}/v1/assistant/interpret`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query_text: query }),
        signal: AbortSignal.timeout(1800),
      });
      if (res.ok) return await res.json();
    } catch {
      // Deterministic client fallback mirrors services/intelligence/app/logic.py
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
    else if (q.includes("bowl")) cuisine = "Bowls";
    else if (q.includes("roll") || q.includes("wrap")) cuisine = "Wraps";
    else if (q.includes("biryani")) cuisine = "Biryani";

    return {
      intent: etaMatch ? "find_quick_bite" : "filter_food",
      filters: {
        max_budget_inr: budgetMatch ? Number(budgetMatch[1]) : undefined,
        max_eta_minutes: etaMatch ? Number(etaMatch[1]) : undefined,
        veg_only: veg,
        cuisine,
      },
      safe_message: "Applied deterministic discovery filters locally.",
    };
  };

  const rankCandidatesLive = async (filters: {
    maxBudgetInr?: number;
    cuisine?: string;
    vegOnly?: boolean;
  }): Promise<{ ranked: RankedFoodCandidate[]; source: "fastapi" | "local_fallback" }> => {
    try {
      const res = await fetch(`${INTELLIGENCE_URL}/v1/recommendations/rank`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal_window: {
            usable_minutes: activeWindow.usable_minutes,
            safety_buffer_minutes: activeWindow.safety_buffer_minutes,
          },
          preferences: {
            dietary: profile.dietary,
            budget_band_inr: profile.budget_band_inr,
            favorite_cuisines: profile.favorite_cuisines,
          },
          filters: {
            max_budget_inr: filters.maxBudgetInr ?? null,
            cuisine: filters.cuisine ?? null,
            veg_only: filters.vegOnly ?? null,
          },
          candidates: fixtures.candidates,
        }),
        signal: AbortSignal.timeout(1800),
      });
      if (res.ok) {
        const data = await res.json();
        setIntelligenceStatus("live");
        return { ranked: data.ranked_candidates as RankedFoodCandidate[], source: "fastapi" };
      }
    } catch {
      // Fallback transparently when FastAPI service is offline or timed out
    }
    return {
      ranked: deterministicRankFallback(
        activeWindow,
        profile,
        filters,
        fixtures.candidates as FoodCandidate[]
      ),
      source: "local_fallback",
    };
  };

  const addToTray = (item: Omit<TrayItem, "qty">) => {
    setTray((prev) => {
      // Single-restaurant tray rule like Swiggy/Blinkit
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
      orderId: `B2B-${String(Date.now()).slice(-4)}`,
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
        const curr = next[dishId] ?? { avg: 4.5, count: 40, tags: ["Verified Order"] };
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
    localStorage.removeItem(STORAGE_KEY);
    setProfile(fixtures.me as UserProfile);
    setTimetable(fixtures.timetable as TimetableSlot[]);
    setOpenTables(fixtures.open_tables as OpenTable[]);
    setBlockedHosts([]);
    setDishRatings(DEFAULT_DISH_RATINGS);
    setActiveOrder(null);
    setTray([]);
  };

  return (
    <QueryClientProvider client={queryClient}>
      <Bell2BiteContext.Provider
        value={{
          profile,
          timetable,
          mealWindows,
          activeWindowId,
          setActiveWindowId,
          activeWindow,
          candidates: fixtures.candidates as FoodCandidate[],
          openTables,
          craveGraph: fixtures.cravegraph as CraveGraphInsight,
          blockedHosts,
          intelligenceStatus,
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
