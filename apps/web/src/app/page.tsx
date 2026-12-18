"use client";

import Link from "next/link";
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";
import { BreakFitMeter, CardVisualBanner, CuisineIcon } from "@/components/FoodVisuals";
import {
  HeroSpotlightCarousel,
  QuickPickAutoCarousel,
  WhyBell2BiteMascotStrip,
} from "@/components/ShowcaseCarousels";
import { useBell2Bite } from "@/lib/bell2bite-store";

const BUDGET_CHIPS = [
  { label: "All", value: undefined },
  { label: "< ₹100", value: 100 },
  { label: "< ₹150", value: 150 },
  { label: "< ₹200", value: 200 },
];

const CUISINE_CHIPS = ["All", "South Indian", "North Indian", "Bowls", "Wraps", "Salads", "Biryani"];
const ORDER_STAGES = ["Simulated Preview", "Prep Stage", "Pickup Window", "Completed (Demo)"];

export default function Bell2BiteHomePage() {
  const {
    coreSyncStatus,
    syncNotice,
    selectedDate,
    providerMode,
    profile,
    timetable,
    mealWindows,
    activeWindow,
    setActiveWindowId,
    candidates,
    openTables,
    addTimetableSlot,
    removeTimetableSlot,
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
  } = useBell2Bite();

  const [maxBudgetInr, setMaxBudgetInr] = useState<number | undefined>(undefined);
  const [selectedCuisine, setSelectedCuisine] = useState<string>("All");
  const [vegOnly, setVegOnly] = useState<boolean>(
    ["VEG", "VEGAN", "JAIN"].includes(profile.dietary)
  );
  const [quickEtaMax, setQuickEtaMax] = useState<number | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [showTraySheet, setShowTraySheet] = useState(false);
  const [draftStars, setDraftStars] = useState<Record<string, number>>({});

  const { data: rankResult } = useQuery({
    queryKey: [
      "recommendations-rank",
      profile.id,
      selectedDate,
      coreSyncStatus,
      activeWindow.id,
      activeWindow.usable_minutes,
      profile.dietary,
      profile.budget_band_inr,
      maxBudgetInr ?? null,
      selectedCuisine,
      vegOnly,
      candidates.length,
    ],
    queryFn: () =>
      rankCandidatesLive({
        maxBudgetInr,
        cuisine: selectedCuisine === "All" ? undefined : selectedCuisine,
        vegOnly,
      }),
  });

  const ranked = useMemo(() => {
    const base = rankResult?.ranked ?? candidates;
    const textTerm = searchQuery.trim().toLowerCase();
    return base.filter((c) => {
      if (selectedCuisine !== "All" && !c.cuisines.includes(selectedCuisine)) return false;
      if (maxBudgetInr && c.price_for_one_inr > maxBudgetInr) return false;
      if (vegOnly && !c.is_veg_friendly) return false;
      if (quickEtaMax && c.total_eta_minutes > quickEtaMax) return false;
      if (textTerm && !/(under|below|min|mins|veg|dosa|bowl|roll|wrap|biryani|salad)/.test(textTerm)) {
        const hay = `${c.restaurant_name} ${c.cuisines.join(" ")} ${c.menu_highlights.map((m) => m.name).join(" ")}`.toLowerCase();
        if (!hay.includes(textTerm)) return false;
      }
      return true;
    });
  }, [rankResult, candidates, maxBudgetInr, selectedCuisine, vegOnly, quickEtaMax, searchQuery]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchNotice(null);
      return;
    }
    const res = await interpretAssistantQuery(searchQuery);
    void recordFoodEvent({
      event_type: "filter_applied",
      cuisine: res.filters.cuisine ?? (selectedCuisine === "All" ? "unspecified" : selectedCuisine),
    });
    if (res.intent === "unsupported") {
      setSearchNotice(res.safe_message);
      return;
    }
    if (
      res.filters.max_budget_inr ||
      res.filters.cuisine ||
      res.filters.veg_only !== undefined ||
      res.filters.max_eta_minutes
    ) {
      if (res.filters.max_budget_inr) setMaxBudgetInr(res.filters.max_budget_inr);
      if (res.filters.cuisine) setSelectedCuisine(res.filters.cuisine);
      if (res.filters.veg_only !== undefined) setVegOnly(res.filters.veg_only);
      if (res.filters.max_eta_minutes) setQuickEtaMax(res.filters.max_eta_minutes);
      setSearchNotice(res.safe_message);
    } else {
      setSearchNotice(null);
    }
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setSearchNotice(null);
    setMaxBudgetInr(undefined);
    setQuickEtaMax(undefined);
    setSelectedCuisine("All");
    setVegOnly(false);
  };

  const trayCount = tray.reduce((s, t) => s + t.qty, 0);
  const trayTotal = tray.reduce((s, t) => s + t.priceInr * t.qty, 0);
  const trayEta =
    tray.length > 0
      ? Math.max(...tray.map((t) => t.prepMinutes + t.deliveryMinutes))
      : 0;

  const searchBarNode = (
    <form
      onSubmit={handleSearchSubmit}
      className="bg-white rounded-full pl-4 pr-1.5 py-1.5 border border-slate-900/[0.08] shadow-[0_8px_24px_-12px_rgba(11,19,43,0.18)] flex items-center gap-2.5"
    >
      <Search className="w-4 h-4 text-orange-500 shrink-0 stroke-[2]" />
      <input
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search dosa, bowls, or 'veg under 120 in 20 min'"
        className="flex-1 bg-transparent text-sm font-medium text-[#0b132b] placeholder:text-slate-400 outline-none min-w-0"
      />
      {searchQuery && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clearAllFilters}
          className="p-1.5 rounded-full text-slate-400 hover:text-orange-600 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      <button
        type="submit"
        className="group inline-flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-[#0b132b] hover:bg-orange-500 text-white text-xs font-bold spring-transition shrink-0 cursor-pointer active:scale-[0.98]"
      >
        <span>Search</span>
        <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center spring-transition group-hover:translate-x-0.5">
          <ArrowUpRight className="w-3.5 h-3.5" />
        </span>
      </button>
    </form>
  );

  return (
    <div className="space-y-6">
      {/* Original Bell Stage Auto-Carousel (Docked to Mobile Active Tab, Full-Width Rounded on Desktop) */}
      <div className="space-y-2 md:space-y-5">
        <div className="hidden md:block">{searchBarNode}</div>

        <HeroSpotlightCarousel
          activeWindow={activeWindow}
          mealWindows={mealWindows}
          setActiveWindowId={setActiveWindowId}
          timetable={timetable}
          addTimetableSlot={addTimetableSlot}
          removeTimetableSlot={removeTimetableSlot}
          spotsFitCount={ranked.filter((c) => c.fits_window).length}
          openTablesCount={openTables.filter((t) => t.status === "OPEN").length}
          mobileSearchSlot={searchBarNode}
          onQuickComboFilter={() => {
            setMaxBudgetInr(150);
            setQuickEtaMax(20);
          }}
        />

        {syncNotice && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-2 text-xs font-semibold">
            {syncNotice}
          </div>
        )}

        {searchNotice && (
          <div className="bg-amber-50 border border-amber-300/80 text-amber-950 rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
            <span>{searchNotice}</span>
            <button type="button" onClick={() => setSearchNotice(null)} className="text-orange-700 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Simulated Break Order Preview Timeline */}
      {activeOrder && (
        <section className="b2b-bell-stage rounded-3xl p-4 md:p-5 text-white shadow-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold uppercase tracking-wider">
                Demo Simulator · {activeOrder.orderId}
              </span>
              <span className="text-xs font-bold text-yellow-300">{activeOrder.restaurantName}</span>
            </div>
            <div className="flex items-center gap-2">
              {activeOrder.stageIndex < 3 && (
                <button
                  type="button"
                  onClick={advanceDemoOrderStage}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold text-yellow-300 cursor-pointer"
                >
                  Next Delivery Step &rarr;
                </button>
              )}
              <button
                type="button"
                aria-label="Close tracker"
                onClick={dismissActiveOrder}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {ORDER_STAGES.map((stageLabel, idx) => {
              const done = idx <= activeOrder.stageIndex;
              return (
                <div key={stageLabel} className="space-y-1">
                  <div className={`h-1.5 rounded-full spring-transition ${done ? "bg-yellow-400" : "bg-white/15"}`} />
                  <div className={`text-[10px] font-semibold truncate ${done ? "text-white" : "text-slate-400"}`}>
                    {stageLabel}
                  </div>
                </div>
              );
            })}
          </div>

          {activeOrder.stageIndex === 3 && !activeOrder.rated && (
            <div className="rounded-2xl bg-white text-[#0b132b] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#0b132b]">
                  Order delivered! Rate your items to update live campus scores:
                </div>
                <button
                  type="button"
                  onClick={() => submitVerifiedDishRatings(draftStars)}
                  disabled={Object.keys(draftStars).length === 0}
                  className="px-3.5 py-1 rounded-full bg-orange-500 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Submit Rating
                </button>
              </div>
              <div className="space-y-2">
                {activeOrder.items.map((item) => {
                  const current = draftStars[item.dishId] ?? 0;
                  return (
                    <div key={item.dishId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {item.qty}× {item.dishName}
                      </span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            aria-label={`Rate ${item.dishName} ${star} stars`}
                            onClick={() => setDraftStars((prev) => ({ ...prev, [item.dishId]: star }))}
                            className="p-0.5 cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                star <= current ? "fill-amber-400 text-amber-500" : "text-slate-300"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeOrder.rated && (
            <div className="text-xs font-semibold text-yellow-300">
              ✓ Verified rating recorded! Dish scores updated live.
            </div>
          )}
        </section>
      )}

      {/* Ready Before Your Bell Auto-Carousel */}
      <QuickPickAutoCarousel candidates={ranked} nextClassTime={activeWindow.next_class_time} />

      {/* Minimal Filter Strip */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CUISINE_CHIPS.map((c) => {
            const active = selectedCuisine === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCuisine(c)}
                className={`shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold spring-transition cursor-pointer ${
                  active
                    ? "bg-[#0b132b] text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-900/[0.08] hover:border-orange-400"
                }`}
              >
                <span className={active ? "text-orange-400" : "text-orange-500"}>
                  <CuisineIcon cuisine={c} />
                </span>
                <span>{c}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {BUDGET_CHIPS.map((chip) => {
              const active = maxBudgetInr === chip.value;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setMaxBudgetInr(chip.value)}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold border spring-transition cursor-pointer ${
                    active
                      ? "bg-orange-500 text-white border-orange-500"
                      : "bg-white text-slate-600 border-slate-900/[0.08] hover:border-orange-400"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setQuickEtaMax((v) => (v === 20 ? undefined : 20))}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold border spring-transition cursor-pointer ${
                quickEtaMax === 20
                  ? "bg-[#0b132b] text-yellow-300 border-[#0b132b]"
                  : "bg-white text-slate-600 border-slate-900/[0.08] hover:border-orange-400"
              }`}
            >
              Under 20m
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={vegOnly}
              onClick={() => setVegOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-full text-xs font-bold border spring-transition cursor-pointer ${
                vegOnly
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-600 border-slate-900/[0.08]"
              }`}
            >
              <span>Veg Only</span>
              <span
                className={`w-6 h-3.5 rounded-full p-0.5 flex items-center transition-colors ${
                  vegOnly ? "bg-white/30 justify-end" : "bg-slate-200 justify-start"
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          </div>

          <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {coreSyncStatus === "live"
                ? `${rankResult?.source === "fastapi" ? "FastAPI Ranked" : "Core API Rules"} · ${
                    providerMode === "live_mcp" ? "Swiggy MCP Live" : "DemoSwiggyAdapter"
                  }`
                : "Offline Fixtures"}
            </span>
          </div>
        </div>
      </section>

      {/* Main Break-Fit Timeline Feed */}
      {ranked.length === 0 ? (
        <div className="b2b-card p-8 flex flex-col sm:flex-row items-center justify-center gap-5 text-center sm:text-left">
          <img
            src="/images/mascot-student.jpg"
            alt="Bell2Bite Mascot"
            className="w-28 h-28 object-cover mascot-blend-mask mascot-float"
          />
          <div className="space-y-2">
            <div className="text-base font-extrabold text-[#0b132b]">
              No spots fit these filters for your {activeWindow.usable_minutes}m break
            </div>
            <p className="text-xs text-slate-500">
              Try resetting your filters or picking a longer break window above.
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-5 py-2 rounded-full bg-[#0b132b] hover:bg-orange-500 text-white text-xs font-bold cursor-pointer spring-transition"
            >
              Reset All Filters
            </button>
          </div>
        </div>
      ) : (
        <section className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {ranked.map((item) => {
            const topDish = item.menu_highlights[0];
            const inTray = topDish ? tray.find((t) => t.dishId === topDish.id) : undefined;
            const ratingInfo = topDish ? dishRatings[topDish.id] : undefined;
            const displayRating = ratingInfo?.avg ?? item.rating;
            const displayCount = ratingInfo?.count ?? 84;

            return (
              <article key={item.id} className={`b2b-card p-3.5 flex flex-col justify-between ${!item.is_available ? "opacity-80" : ""}`}>
                <div className="space-y-3">
                  <Link href={`/food/${item.id}`} className="block">
                    <CardVisualBanner
                      candidateId={item.id}
                      etaMinutes={item.total_eta_minutes}
                      distanceKm={item.distance_km}
                      fitsWindow={item.fits_window}
                      isAvailable={item.is_available}
                      rank={item.rank}
                    />
                  </Link>

                  <div className="px-0.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/food/${item.id}`} className="hover:text-orange-600 spring-transition min-w-0">
                        <h3 className="text-[15px] font-extrabold text-[#0b132b] tracking-tight truncate">
                          {item.restaurant_name}
                        </h3>
                      </Link>
                      <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#0b132b]">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {displayRating.toFixed(1)}
                        <span className="text-[11px] font-medium text-slate-400">({displayCount})</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium truncate">
                      {item.cuisines.join(" · ")}
                    </p>
                  </div>

                  {/* Original Bell2Bite Signature Timeline */}
                  <div className="px-0.5">
                    {!item.is_available ? (
                      <div className="p-2.5 rounded-xl bg-amber-50/90 text-amber-950 text-[11px] font-medium flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-orange-600 mt-0.5" />
                        <span>{item.unavailable_reason ?? "Kitchen paused."}</span>
                      </div>
                    ) : (
                      <BreakFitMeter
                        etaMinutes={item.total_eta_minutes}
                        usableMinutes={activeWindow.usable_minutes}
                        nextClassTime={activeWindow.next_class_time}
                        fitsWindow={item.fits_window}
                        isAvailable={item.is_available}
                      />
                    )}
                  </div>
                </div>

                {/* Clean Warm Dish Row */}
                {topDish && (
                  <div className="mt-3.5 space-y-2">
                    <div className="rounded-2xl bg-[#f8f7f4] p-3 flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              topDish.is_veg ? "bg-emerald-600" : "bg-rose-600"
                            }`}
                          />
                          <span className="text-xs font-bold text-[#0b132b] truncate">{topDish.name}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                          <span className="text-[#0b132b] font-extrabold">₹{topDish.price_inr}</span> · {topDish.prep_minutes}m prep
                        </div>
                      </div>

                      {!item.is_available ? (
                        <span className="text-[11px] font-semibold text-slate-400">Closed</span>
                      ) : inTray ? (
                        <div className="flex items-center gap-2 bg-[#0b132b] text-white rounded-full px-3 py-1.5 text-xs font-bold shrink-0">
                          <button
                            type="button"
                            onClick={() => updateTrayQty(topDish.id, -1)}
                            className="cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span>{inTray.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateTrayQty(topDish.id, 1)}
                            className="cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            addToTray({
                              candidateId: item.id,
                              restaurantName: item.restaurant_name,
                              dishId: topDish.id,
                              dishName: topDish.name,
                              priceInr: topDish.price_inr,
                              prepMinutes: topDish.prep_minutes,
                              deliveryMinutes: item.delivery_minutes,
                              swiggyDeeplink: item.swiggy_deeplink,
                            })
                          }
                          className="px-4 py-1.5 rounded-full bg-white hover:bg-orange-500 text-[#0b132b] hover:text-white border border-slate-900/10 hover:border-orange-500 text-xs font-bold spring-transition shrink-0 cursor-pointer"
                        >
                          Add +
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] text-slate-400 font-medium">{item.freshness_label}</span>
                      <Link
                        href={`/food/${item.id}`}
                        className="text-[11px] font-bold text-[#0b132b] hover:text-orange-600 inline-flex items-center gap-0.5"
                      >
                        Full Menu <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Clean Editorial Student Buddy Section */}
      <WhyBell2BiteMascotStrip />

      {/* Floating Break Tray Bar */}
      {trayCount > 0 && (
        <div className="fixed bottom-4 md:bottom-5 left-1/2 -translate-x-1/2 w-[92%] max-w-xl z-40">
          <button
            type="button"
            onClick={() => setShowTraySheet(true)}
            className="w-full bg-[#0b132b]/95 backdrop-blur-xl hover:bg-[#142147] text-white border border-white/15 rounded-full p-2 pl-3 shadow-[0_18px_45px_rgba(11,19,43,0.35)] flex items-center justify-between gap-3 cursor-pointer spring-transition"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-xs font-bold">
                  {trayCount} {trayCount === 1 ? "item" : "items"} · ₹{trayTotal}
                </div>
                <div className="text-[11px] text-yellow-300 font-semibold">
                  {tray[0].restaurantName} · {trayEta}m ETA (
                  {activeWindow.usable_minutes - trayEta >= 0
                    ? `+${activeWindow.usable_minutes - trayEta}m spare`
                    : "Tight"}
                  )
                </div>
              </div>
            </div>
            <span className="px-4 py-2 rounded-full bg-orange-500 text-white text-xs font-bold shrink-0">
              View Tray &rarr;
            </span>
          </button>
        </div>
      )}

      {/* Break Tray Sheet */}
      {showTraySheet && tray.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-[#0b132b]/75 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setShowTraySheet(false)}
        >
          <div
            className="bg-white w-full md:max-w-lg rounded-t-[2rem] md:rounded-[2rem] border-t-4 md:border border-slate-200 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600">Your Break Tray</div>
                <h2 className="text-lg font-extrabold text-[#0b132b]">{tray[0].restaurantName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTraySheet(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {tray.map((item) => (
                <div key={item.dishId} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#0b132b]">{item.dishName}</div>
                    <div className="text-[11px] text-slate-500">₹{item.priceInr} each · {item.prepMinutes}m prep</div>
                  </div>
                  <div className="flex items-center gap-2 bg-slate-100 rounded-full px-2.5 py-1 text-xs font-bold">
                    <button type="button" onClick={() => updateTrayQty(item.dishId, -1)} className="cursor-pointer">
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span>{item.qty}</span>
                    <button type="button" onClick={() => updateTrayQty(item.dishId, 1)} className="cursor-pointer">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#0b132b] text-white p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-yellow-300" /> Estimated Total: {trayEta}m
                </span>
                <span className="text-yellow-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {activeWindow.usable_minutes - trayEta >= 0
                    ? `${activeWindow.usable_minutes - trayEta}m buffer before ${activeWindow.next_class_time}`
                    : "Exceeds active break"}
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                Total: <strong className="text-white">₹{trayTotal}</strong> · Track live in Bell2Bite or order externally
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  clearTray();
                  setShowTraySheet(false);
                }}
                className="px-4 py-2.5 rounded-full border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Clear
              </button>
              <Link
                href="/afterclass"
                className="px-4 py-2.5 rounded-full bg-slate-100 text-[#0b132b] text-xs font-bold text-center"
              >
                Split via AfterClass
              </Link>
              <button
                type="button"
                onClick={() => {
                  placeDemoBreakOrder();
                  setShowTraySheet(false);
                }}
                className="flex-1 py-2.5 px-4 rounded-full bg-[#0b132b] hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer spring-transition"
              >
                Simulate ETA Preview &rarr;
              </button>
              {tray[0].swiggyDeeplink && (
                <a
                  href={tray[0].swiggyDeeplink}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  Continue on Swiggy <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
