"use client";

import Link from "next/link";
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import type { SelectedLocation } from "@/contracts";
import { BreakFitMeter, CardVisualBanner } from "@/components/FoodVisuals";
import { PlaceLocationSelector } from "@/components/PlaceLocationSelector";
import {
  HeroSpotlightCarousel,
  QuickPickAutoCarousel,
  WhyBell2BiteMascotStrip,
} from "@/components/ShowcaseCarousels";
import { DiscoveryGridSkeleton } from "@/components/Skeletons";
import { VueBreakWidgets } from "@/components/VueBreakWidgets";
import { useBell2Bite } from "@/lib/bell2bite-store";

const BUDGET_CHIPS = [
  { label: "All Budgets", value: undefined },
  { label: "< ₹100", value: 100 },
  { label: "< ₹150", value: 150 },
  { label: "< ₹200", value: 200 },
];

const CUISINE_CHIPS = ["All", "South Indian", "North Indian", "Bowls", "Wraps", "Salads", "Biryani"];

const ORDER_STAGE_LABEL: Record<string, string> = {
  placed: "Order Sent to Kitchen",
  preparing: "Chef Preparing",
  ready_for_pickup: "Ready for Pickup!",
  picked_up: "Picked Up",
  cancelled: "Cancelled",
};

export default function Bell2BiteHomePage() {
  const {
    selectedDate,
    profile,
    timetable,
    mealWindows,
    activeWindow,
    setActiveWindowId,
    candidates,
    campusOrders,
    openTables,
    swiggyStatus,
    addTimetableSlot,
    removeTimetableSlot,
    updateProfile,
    interpretAssistantQuery,
    rankCandidatesLive,
    recordFoodEvent,
    tray,
    addToTray,
    updateTrayQty,
    clearTray,
    placeCampusOrder,
    dishRatings,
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
  const [orderNote, setOrderNote] = useState("");
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<string | null>(null);
  const [showLocationSwitcher, setShowLocationSwitcher] = useState(false);

  const { data: rankResult, isFetching } = useQuery({
    queryKey: [
      "recommendations-rank",
      profile.id,
      selectedDate,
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

  const rankedList = useMemo(() => {
    let base = rankResult?.ranked ?? candidates;
    if (selectedCuisine !== "All") {
      base = base.filter((c) => c.cuisines.includes(selectedCuisine));
    }
    if (vegOnly) base = base.filter((c) => c.is_veg_friendly);
    if (maxBudgetInr) base = base.filter((c) => c.price_for_one_inr <= maxBudgetInr);
    if (quickEtaMax) base = base.filter((c) => c.total_eta_minutes <= quickEtaMax);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      base = base.filter(
        (c) =>
          c.restaurant_name.toLowerCase().includes(q) ||
          c.cuisines.some((cu) => cu.toLowerCase().includes(q)) ||
          c.menu_highlights.some((m) => m.name.toLowerCase().includes(q))
      );
    }
    return base;
  }, [rankResult, candidates, selectedCuisine, vegOnly, maxBudgetInr, quickEtaMax, searchQuery]);

  const spotsFitCount = rankedList.filter((c) => c.fits_window).length;
  const openTablesCount = openTables.filter((t) => !t.is_demo && t.status === "OPEN").length;
  const fastestSpots = rankedList.filter((c) => c.fits_window).slice(0, 6);
  const liveOrder = campusOrders.find((o) => o.status !== "picked_up" && o.status !== "cancelled");

  const trayCount = tray.reduce((sum, i) => sum + i.qty, 0);
  const trayTotal = tray.reduce((sum, i) => sum + i.priceInr * i.qty, 0);
  const trayEta = tray[0]?.etaMinutes ?? 0;

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchNotice(null);
      return;
    }
    const res = await interpretAssistantQuery(searchQuery);
    if (res.filters.max_budget_inr) setMaxBudgetInr(res.filters.max_budget_inr);
    if (res.filters.cuisine) setSelectedCuisine(res.filters.cuisine);
    if (res.filters.veg_only) setVegOnly(true);
    setSearchNotice(res.safe_message);
  };

  const handlePlaceOrder = async () => {
    const res = await placeCampusOrder(orderNote);
    setShowTraySheet(false);
    setOrderNote("");
    if (res.ok) {
      confetti({ particleCount: 75, spread: 70, origin: { y: 0.7 } });
      const ord = res.order;
      setOrderSuccessMsg(
        ord
          ? `Order ${ord.order_number || ord.pickup_code} confirmed at ${new Date(ord.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · Pickup ${ord.pickup_code}`
          : res.message
      );
      setTimeout(() => setOrderSuccessMsg(null), 6500);
    }
  };

  const activeLocations = profile.selected_locations ?? [];

  const handleUpdateLocations = (next: SelectedLocation[]) => {
    void updateProfile({
      selected_locations: next,
      primary_college_id: next[0]?.college_id ?? null,
      campus_name: next[0]?.college_name ?? next[0]?.label ?? profile.campus,
    });
  };

  const renderSearchBar = (compact = false) => (
    <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
      <div className="flex-1 flex items-center gap-2.5 bg-white text-[#160b3b] rounded-2xl px-3.5 py-2.5 shadow-md border border-white/60">
        <Search className="w-4 h-4 text-[#ff5a1f] shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Try 'veg dosa under ₹100' or kitchen name..."
          className="flex-1 bg-transparent text-xs md:text-sm font-semibold focus:outline-none min-w-0"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSearchNotice(null);
            }}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setVegOnly((v) => !v)}
        className={`shrink-0 rounded-2xl px-3.5 py-2.5 border text-xs font-black flex items-center gap-1.5 cursor-pointer transition shadow-sm ${
          vegOnly
            ? "bg-emerald-600 text-white border-emerald-400"
            : "bg-white text-slate-700 border-slate-200"
        }`}
      >
        <span className="w-3 h-3 rounded-sm border-2 border-current flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
        </span>
        {!compact && <span>VEG</span>}
      </button>
    </form>
  );

  return (
    <div className="space-y-6">
      <HeroSpotlightCarousel
        activeWindow={activeWindow}
        mealWindows={mealWindows}
        setActiveWindowId={setActiveWindowId}
        timetable={timetable}
        addTimetableSlot={addTimetableSlot}
        removeTimetableSlot={removeTimetableSlot}
        spotsFitCount={spotsFitCount}
        openTablesCount={openTablesCount}
        onQuickPreset={(preset) => {
          setMaxBudgetInr(preset.maxBudget);
          setQuickEtaMax(preset.quickOnly ? 14 : undefined);
          if (preset.vegOnly) setVegOnly(true);
        }}
        mobileSearchSlot={renderSearchBar(true)}
      />

      {/* Live Campus / Multi-Location Sync Bar */}
      <section className="b2b-glass rounded-3xl px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-black text-[#160b3b] flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#ff5a1f]" /> Showing live shops for:
            </span>
            {activeLocations.length > 0 ? (
              activeLocations.map((loc) => (
                <span
                  key={loc.id}
                  className="px-2.5 py-0.5 rounded-full bg-[#160b3b] text-[#b6f542] text-[11px] font-black"
                >
                  {loc.label}
                </span>
              ))
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-[#ff5a1f] text-[11px] font-black">
                {profile.campus}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/preferences#swiggy"
              className={`px-3 py-1.5 rounded-full text-[11px] font-black transition border ${
                swiggyStatus?.connected
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-orange-50 text-[#ff5a1f] border-orange-200 hover:bg-orange-100"
              }`}
            >
              {swiggyStatus?.connected ? "Swiggy Connected" : "Connect Swiggy"}
            </Link>
            <button
              type="button"
              onClick={() => setShowLocationSwitcher((v) => !v)}
              className="px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#ff5a1f] text-xs font-black text-[#160b3b] cursor-pointer transition"
            >
              {showLocationSwitcher ? "Done" : "Change / Add Location"}
            </button>
          </div>
        </div>

        {showLocationSwitcher && (
          <div className="pt-1 border-t border-slate-200/70">
            <PlaceLocationSelector
              selectedLocations={activeLocations}
              onChangeLocations={handleUpdateLocations}
            />
          </div>
        )}
      </section>

      {/* Desktop Translucent Search & Filter Strip */}
      <div className="hidden md:block b2b-glass rounded-3xl p-4 space-y-3">
        {renderSearchBar(false)}
        {searchNotice && (
          <div className="text-xs font-bold text-[#ff5a1f] flex items-center gap-1.5 px-1">
            <Sparkles className="w-3.5 h-3.5" /> {searchNotice}
          </div>
        )}
      </div>

      {/* Interactive Vue 3 Break & Budget Widgets */}
      <VueBreakWidgets
        usableMinutes={activeWindow.usable_minutes}
        safetyBuffer={profile.safety_buffer_minutes}
        nextClassTime={activeWindow.next_class_time}
        nextClassTitle={activeWindow.next_class_title}
        budgetInr={maxBudgetInr ?? profile.budget_band_inr}
        onQuickBufferAdjust={(delta) => {
          const next = Math.max(5, Math.min(45, profile.safety_buffer_minutes + delta));
          void updateProfile({ safety_buffer_minutes: next });
        }}
        onBudgetPreset={(inr) => setMaxBudgetInr(inr)}
      />

      {orderSuccessMsg && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-[#b6f542] text-[#160b3b] px-5 py-3.5 text-sm font-black flex items-center justify-between shadow-md"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" /> {orderSuccessMsg}
          </span>
          <button type="button" onClick={() => setOrderSuccessMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      {/* Real Live Campus Order Status Banner */}
      {liveOrder && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="b2b-glass-dark text-white rounded-3xl p-4 md:p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#b6f542]">
              Order {liveOrder.order_number || liveOrder.pickup_code} · Pickup Code {liveOrder.pickup_code}
            </div>
            <div className="text-base font-black">
              {liveOrder.venue_name} — {ORDER_STAGE_LABEL[liveOrder.status] ?? liveOrder.status}
            </div>
            <div className="text-xs text-slate-300">
              {liveOrder.items.map((i) => `${i.qty}× ${i.name}`).join(", ")} · ₹{liveOrder.total_inr} · Placed{" "}
              {new Date(liveOrder.created_at).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </div>
          <span className="px-4 py-2 rounded-full bg-[#ff5a1f] text-white text-xs font-black">
            {ORDER_STAGE_LABEL[liveOrder.status] ?? liveOrder.status}
          </span>
        </motion.div>
      )}

      <QuickPickAutoCarousel spots={fastestSpots} />

      {/* Filter Bar */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {BUDGET_CHIPS.map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => setMaxBudgetInr(b.value)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                  maxBudgetInr === b.value
                    ? "bg-[#160b3b] text-[#b6f542] shadow-sm"
                    : "bg-white border border-slate-200 text-slate-700 hover:border-[#ff5a1f]"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {quickEtaMax && (
            <button
              type="button"
              onClick={() => setQuickEtaMax(undefined)}
              className="px-3 py-1.5 rounded-full bg-[#ff3d7f] text-white text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              ≤ {quickEtaMax}m Express <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {CUISINE_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedCuisine(c)}
              className={`px-4 py-2 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer transition ${
                selectedCuisine === c
                  ? "bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] text-white shadow"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-[#ff5a1f]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {/* Food Discovery Grid with Shimmering Skeleton Handoff */}
      {isFetching && rankedList.length === 0 ? (
        <DiscoveryGridSkeleton />
      ) : candidates.length === 0 ? (
        <div className="b2b-card p-8 text-center space-y-3">
          <Store className="w-8 h-8 text-[#ff5a1f] mx-auto" />
          <h3 className="text-lg font-black text-[#160b3b]">
            No live campus shops in {profile.campus} yet
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Only verified shops, canteens, and food booths registered for your pinned location(s) appear here. Add a nearby village/college location or invite a local shop owner to sign up.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowLocationSwitcher(true)}
              className="px-5 py-2.5 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-black cursor-pointer"
            >
              Add Nearby Location / 1-Tap GPS
            </button>
            <Link
              href="/partner/"
              className="px-5 py-2.5 rounded-full bg-[#ff5a1f] text-white text-xs font-black"
            >
              Register a Shop Partner &rarr;
            </Link>
          </div>
        </div>
      ) : rankedList.length === 0 ? (
        <div className="b2b-card p-8 text-center space-y-3">
          <h3 className="text-lg font-black text-[#160b3b]">No dishes matched these filters</h3>
          <p className="text-xs text-slate-500">
            Try clearing a price cap or switching cuisines to see more kitchens ready in your break.
          </p>
          <button
            type="button"
            onClick={() => {
              setMaxBudgetInr(undefined);
              setSelectedCuisine("All");
              setVegOnly(false);
              setQuickEtaMax(undefined);
              setSearchQuery("");
            }}
            className="px-5 py-2.5 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-black cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rankedList.map((item, idx) => {
            const topDish = item.menu_highlights[0];
            const ratingInfo = topDish ? dishRatings[topDish.id] : undefined;
            const inTray = topDish ? tray.find((t) => t.dishId === topDish.id) : undefined;

            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(0.25, idx * 0.04) }}
                className="b2b-card p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <Link
                    href={`/food/${encodeURIComponent(item.id)}`}
                    onClick={() => void recordFoodEvent({ event_type: "restaurant_clicked", cuisine: item.cuisines[0] })}
                    className="block"
                  >
                    <CardVisualBanner
                      candidateId={item.id}
                      etaMinutes={item.total_eta_minutes}
                      distanceKm={item.distance_km}
                      rating={ratingInfo?.avg ?? item.rating}
                      ratingCount={ratingInfo?.count}
                      bufferRemaining={item.buffer_remaining_minutes}
                      fitsWindow={item.fits_window}
                      isAvailable={item.is_available}
                      rank={item.rank}
                    />
                  </Link>

                  <div className="space-y-1.5 px-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/food/${encodeURIComponent(item.id)}`} className="font-black text-base text-[#160b3b] hover:text-[#ff5a1f] transition">
                        {item.restaurant_name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1 justify-end shrink-0">
                        {item.shop_status === "temporarily_closed" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                            Temporarily Closed
                          </span>
                        )}
                        {item.venue_type_label && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#b6f542]/45 text-[#160b3b] text-[10px] font-black">
                            <Store className="w-2.5 h-2.5" /> {item.venue_type_label}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-semibold">
                      {item.campus_spot_name || item.exact_landmark || item.area_zone}
                      {item.college_name ? ` · ${item.college_name}` : ""} · {item.cuisines.join(", ")} · ₹{item.price_for_one_inr}
                    </p>
                    {item.shop_status === "temporarily_closed" && item.closure_reason && (
                      <p className="text-[11px] font-bold text-amber-700">
                        {item.closure_reason}
                      </p>
                    )}

                    <BreakFitMeter
                      etaMinutes={item.total_eta_minutes}
                      usableMinutes={activeWindow.usable_minutes}
                      nextClassTime={activeWindow.next_class_time}
                      fitsWindow={item.fits_window}
                      isAvailable={item.is_available && item.shop_status !== "temporarily_closed"}
                    />

                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.reason_labels.slice(0, 2).map((lbl) => (
                        <span
                          key={lbl}
                          className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {topDish && item.is_available && item.shop_status !== "temporarily_closed" && (
                  <div className="rounded-2xl bg-[#faf7f2] border border-slate-200/80 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#160b3b] truncate">{topDish.name}</span>
                        {(topDish.is_sold_out || topDish.stock_quantity === 0) && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[9.5px] font-black shrink-0">
                            Sold Out
                          </span>
                        )}
                        {!topDish.is_sold_out &&
                          typeof topDish.stock_quantity === "number" &&
                          topDish.stock_quantity > 0 &&
                          topDish.stock_quantity <= 5 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9.5px] font-black shrink-0">
                              {topDish.stock_quantity} left
                            </span>
                          )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-bold">
                        ₹{topDish.price_inr} · {topDish.prep_minutes}m prep
                        {topDish.discount_percent ? ` · ${topDish.discount_percent}% OFF` : ""}
                      </div>
                    </div>

                    {topDish.is_sold_out || topDish.stock_quantity === 0 ? (
                      <span className="px-3 py-1 rounded-full bg-slate-200 text-slate-600 text-[11px] font-black shrink-0">
                        Sold Out
                      </span>
                    ) : inTray ? (
                      <div className="flex items-center gap-2 rounded-full bg-[#160b3b] text-white px-2.5 py-1 text-xs font-black">
                        <button type="button" onClick={() => updateTrayQty(topDish.id, -1)} className="cursor-pointer">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span>{inTray.qty}</span>
                        <button
                          type="button"
                          disabled={
                            typeof topDish.stock_quantity === "number" && inTray.qty >= topDish.stock_quantity
                          }
                          onClick={() => updateTrayQty(topDish.id, 1)}
                          className="cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToTray(item, topDish)}
                        className="px-3.5 py-1.5 rounded-full bg-[#ff5a1f] hover:bg-orange-600 text-white text-xs font-black flex items-center gap-1 cursor-pointer transition active:scale-95 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between px-1 text-[11px] font-bold">
                  <span className="text-slate-500">{item.freshness_label}</span>
                  <Link
                    href={`/food/${encodeURIComponent(item.id)}`}
                    className="text-[#160b3b] hover:text-[#ff5a1f] inline-flex items-center gap-0.5 font-extrabold"
                  >
                    See Full Menu <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      <WhyBell2BiteMascotStrip />

      {/* Translucent Floating Break Tray Pill */}
      {trayCount > 0 && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed bottom-4 md:bottom-5 left-1/2 -translate-x-1/2 w-[92%] max-w-xl z-40"
        >
          <button
            type="button"
            onClick={() => setShowTraySheet(true)}
            className="w-full b2b-glass-dark hover:bg-[#1b0e47] text-white rounded-full p-2 pl-3 flex items-center justify-between gap-3 cursor-pointer spring-transition"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-full bg-[#ff5a1f] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-xs font-black">
                  {trayCount} {trayCount === 1 ? "item" : "items"} · ₹{trayTotal}
                </div>
                <div className="text-[11px] text-[#b6f542] font-bold">
                  {tray[0].restaurantName} · Ready in ~{trayEta}m
                </div>
              </div>
            </div>
            <span className="px-4 py-2 rounded-full bg-[#b6f542] text-[#160b3b] text-xs font-black shrink-0">
              Place Break Order &rarr;
            </span>
          </button>
        </motion.div>
      )}

      {/* Checkout / Break Tray Sheet */}
      {showTraySheet && tray.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-[#160b3b]/75 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setShowTraySheet(false)}
        >
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="bg-white w-full md:max-w-lg rounded-t-[2rem] md:rounded-[2rem] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10.5px] font-black uppercase tracking-wider text-[#ff5a1f]">Your Break Tray</div>
                <h2 className="text-lg font-black text-[#160b3b]">{tray[0].restaurantName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTraySheet(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
              {tray.map((item) => (
                <div key={item.dishId} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#160b3b]">{item.dishName}</div>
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

            <input
              type="text"
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder="Kitchen note (optional, e.g., less spicy, quick pickup)"
              className="w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold"
            />

            <div className="rounded-2xl bg-[#160b3b] text-white p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#b6f542]" /> Total: ₹{trayTotal}
                </span>
                <span className="text-[#b6f542]">
                  {activeWindow.usable_minutes - trayEta >= 0
                    ? `${activeWindow.usable_minutes - trayEta}m spare before ${activeWindow.next_class_time}`
                    : "Tight fit for active break"}
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                Break window: {activeWindow.start_time} – {activeWindow.end_time}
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
                className="px-4 py-2.5 rounded-full bg-slate-100 text-[#160b3b] text-xs font-bold"
              >
                Share Table on AfterClass
              </Link>
              <button
                type="button"
                onClick={handlePlaceOrder}
                className="flex-1 py-3 px-4 rounded-full bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
              >
                Send Pickup Order &rarr;
              </button>
            </div>
          </motion.div>
        </div>
      )}
      <footer className="pt-2 pb-4 text-center text-[11px] text-slate-500">
        <span>Bell2Bite Campus Dining · </span>
        <Link href="/privacy" className="font-bold text-[#160b3b] hover:text-[#ff5a1f] underline">
          Privacy Policy &amp; Account Deletion
        </Link>
      </footer>
    </div>
  );
}
