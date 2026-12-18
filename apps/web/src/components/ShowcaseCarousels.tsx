"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import type { MealWindow, RankedFoodCandidate, TimetableSlot } from "@/contracts";
import { getCandidatePhoto } from "@/components/FoodVisuals";
import { getTodayIstDate, getWeekdayFromIsoDate } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

interface HeroSpotlightProps {
  activeWindow: MealWindow;
  mealWindows: MealWindow[];
  setActiveWindowId: (id: string) => void;
  timetable: TimetableSlot[];
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => void;
  removeTimetableSlot: (id: string) => void;
  spotsFitCount: number;
  openTablesCount: number;
  onQuickComboFilter: () => void;
  mobileSearchSlot?: React.ReactNode;
}

export function HeroSpotlightCarousel({
  activeWindow,
  mealWindows,
  setActiveWindowId,
  timetable,
  addTimetableSlot,
  removeTimetableSlot,
  spotsFitCount,
  openTablesCount,
  onQuickComboFilter,
  mobileSearchSlot,
}: HeroSpotlightProps) {
  const { selectedDate, setSelectedDate } = useBell2Bite();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showTimetableEditor, setShowTimetableEditor] = useState(false);
  const [newWeekday, setNewWeekday] = useState<TimetableSlot["weekday"]>(() =>
    getWeekdayFromIsoDate(getTodayIstDate())
  );
  const [newStart, setNewStart] = useState("15:00");
  const [newEnd, setNewEnd] = useState("16:00");
  const [newCode, setNewCode] = useState("EC-399");
  const [newTitle, setNewTitle] = useState("AI Systems Seminar");

  useEffect(() => {
    setNewWeekday(getWeekdayFromIsoDate(selectedDate));
  }, [selectedDate]);

  const TOTAL_SLIDES = 3;

  useEffect(() => {
    if (paused || showTimetableEditor) return;
    const timer = setInterval(() => {
      setSlide((prev) => (prev + 1) % TOTAL_SLIDES);
    }, 4400);
    return () => clearInterval(timer);
  }, [paused, showTimetableEditor]);

  const usablePct =
    activeWindow.total_gap_minutes > 0
      ? Math.round((activeWindow.usable_minutes / activeWindow.total_gap_minutes) * 100)
      : 80;
  const bufferPct = 100 - usablePct;

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addTimetableSlot({
      weekday: newWeekday,
      start_time: newStart,
      end_time: newEnd,
      course_code: newCode.trim() || "CLS",
      course_title: newTitle.trim(),
      building_zone: "Main Campus",
    });
    setNewTitle("");
  };

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      className="b2b-bell-stage relative -mx-4 md:mx-0 rounded-t-none md:rounded-[2.5rem] overflow-hidden text-white md:shadow-[0_24px_54px_-16px_rgba(11,19,43,0.34)]"
    >
      <div className="px-4 pt-3 md:px-8 md:pt-7 pb-5 md:pb-8 space-y-4">
        {mobileSearchSlot && <div className="md:hidden">{mobileSearchSlot}</div>}
        <div className="grid lg:grid-cols-[1fr_210px] gap-4 md:gap-6 items-center">
          <div className="space-y-4 min-w-0">
            {/* Top Status & Timetable Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-yellow-300/95">
                {slide === 0 && (
                  <>
                    <Clock className="w-3.5 h-3.5 text-orange-400" />
                    {activeWindow.label} · {activeWindow.start_time}–{activeWindow.end_time}
                  </>
                )}
                {slide === 1 && (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-orange-400" />
                    Campus Express · {spotsFitCount} Kitchens Fit
                  </>
                )}
                {slide === 2 && (
                  <>
                    <Users className="w-3.5 h-3.5 text-orange-400" />
                    AfterClass · {openTablesCount} Live Break Tables
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={() => setShowTimetableEditor((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.09] hover:bg-white/15 border border-white/15 text-xs font-bold text-white spring-transition cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5 text-yellow-300" />
                <span>{showTimetableEditor ? "Close" : `Timetable (${timetable.length})`}</span>
              </button>
            </div>

            {/* Headline + Seamless Mascot on Mobile */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-h-[76px] flex flex-col justify-center space-y-1.5">
                {slide === 0 && (
                  <>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-[1.15]">
                      {activeWindow.usable_minutes} mins to eat before{" "}
                      <span className="text-yellow-300">{activeWindow.next_class_time}</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 font-medium">
                      Next class: <span className="text-white font-semibold">{activeWindow.next_class_title}</span> ·{" "}
                      {activeWindow.safety_buffer_minutes}m walk buffer protected
                    </p>
                  </>
                )}

                {slide === 1 && (
                  <>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-[1.15]">
                      Fresh meals in <span className="text-yellow-300">16 mins</span> from ₹79
                    </h1>
                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                      <p className="text-xs sm:text-sm text-slate-300 font-medium">
                        Ranked by distance, prep speed &amp; student ratings.
                      </p>
                      <button
                        type="button"
                        onClick={onQuickComboFilter}
                        className="px-3.5 py-1 rounded-full bg-orange-500 hover:bg-orange-400 text-white text-[11px] font-bold cursor-pointer spring-transition"
                      >
                        Filter &lt; ₹150 &rarr;
                      </button>
                    </div>
                  </>
                )}

                {slide === 2 && (
                  <>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-[1.15]">
                      Share break orders across{" "}
                      <span className="text-yellow-300">{openTablesCount} open tables</span>
                    </h1>
                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                      <p className="text-xs sm:text-sm text-slate-300 font-medium">
                        Match free classmates without exposing your timetable.
                      </p>
                      <Link
                        href="/afterclass"
                        className="px-3.5 py-1 rounded-full bg-yellow-400 hover:bg-yellow-300 text-[#0b132b] text-[11px] font-extrabold spring-transition"
                      >
                        Browse AfterClass &rarr;
                      </Link>
                    </div>
                  </>
                )}
              </div>

              {/* Seamless Radial-Blended Mascot (Mobile / Tablet) */}
              <div className="lg:hidden shrink-0 w-24 h-24 sm:w-28 sm:h-28 -mr-2">
                <img
                  src="/images/mascot-hero.jpg"
                  alt="Bell2Bite Delivery Mascot"
                  className="w-full h-full object-cover mascot-blend-mask mascot-float"
                />
              </div>
            </div>

            {/* Sleek Window Progress & Carousel Controls */}
            <div className="space-y-2.5 pt-1">
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden flex">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 to-yellow-400 spring-transition"
                  style={{ width: `${usablePct}%` }}
                />
                <div
                  className="h-full bg-white/25 border-l border-[#0b132b]"
                  style={{ width: `${bufferPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {mealWindows.map((mw) => {
                    const isSelected = mw.id === activeWindow.id;
                    return (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => setActiveWindowId(mw.id)}
                        className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold spring-transition cursor-pointer ${
                          isSelected
                            ? "bg-orange-500 text-white"
                            : "bg-white/[0.08] text-slate-200 hover:bg-white/15"
                        }`}
                      >
                        {mw.start_time}–{mw.end_time} · {mw.usable_minutes}m
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous hero slide"
                    onClick={() => setSlide((s) => (s - 1 + TOTAL_SLIDES) % TOTAL_SLIDES)}
                    className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  {[0, 1, 2].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Hero slide ${idx + 1}`}
                      onClick={() => setSlide(idx)}
                      className={`h-1.5 rounded-full spring-transition cursor-pointer ${
                        slide === idx ? "w-5 bg-yellow-400" : "w-1.5 bg-white/30 hover:bg-white/55"
                      }`}
                    />
                  ))}
                  <button
                    type="button"
                    aria-label="Next hero slide"
                    onClick={() => setSlide((s) => (s + 1) % TOTAL_SLIDES)}
                    className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Seamless Radial-Blended 3D Mascot (Desktop — zero box borders!) */}
          <div className="hidden lg:flex items-center justify-center">
            <img
              src="/images/mascot-hero.jpg"
              alt="Bell2Bite Delivery Mascot"
              className="w-52 h-52 object-cover mascot-blend-mask mascot-float"
            />
          </div>
        </div>

        {/* Inline Timetable Editor Drawer */}
        {showTimetableEditor && (
          <div className="mt-5 pt-4 border-t border-white/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-300">
                Active Date: <strong className="text-yellow-300">{selectedDate} ({getWeekdayFromIsoDate(selectedDate)})</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDate(getTodayIstDate())}
                  className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
                    selectedDate === getTodayIstDate()
                      ? "bg-orange-500 text-white"
                      : "bg-white/10 text-slate-200 hover:bg-white/20"
                  }`}
                >
                  Today (IST)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate("2026-12-15")}
                  className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
                    selectedDate === "2026-12-15"
                      ? "bg-orange-500 text-white"
                      : "bg-white/10 text-slate-200 hover:bg-white/20"
                  }`}
                >
                  Tue Demo (Dec 15)
                </button>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {timetable.map((slot) => (
                <div
                  key={slot.id}
                  className="bg-white/[0.06] border border-white/10 rounded-2xl p-3 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-bold text-yellow-300">
                      {slot.weekday} · {slot.start_time}–{slot.end_time} · {slot.course_code}
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">{slot.course_title}</div>
                    <div className="text-[11px] text-slate-400">{slot.building_zone}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${slot.course_title}`}
                    onClick={() => removeTimetableSlot(slot.id)}
                    className="text-slate-400 hover:text-orange-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddSlot} className="flex flex-wrap gap-2 items-center">
              <select
                value={newWeekday}
                onChange={(e) => setNewWeekday(e.target.value as TimetableSlot["weekday"])}
                className="bg-[#0b132b] border border-white/20 rounded-xl px-2.5 py-1.5 text-xs text-white"
              >
                {(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const).map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white"
              />
              <input
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white"
              />
              <input
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Code"
                className="w-24 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white"
              />
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Class title..."
                className="flex-1 min-w-[160px] bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Class
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Silky Apple-Style Continuous Convex Bottom Curve (Edge-to-Edge on Mobile) */}
      <svg
        viewBox="0 0 1440 56"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="md:hidden w-full h-11 block -mb-px"
      >
        <path
          d="M0,0 C360,54 1080,54 1440,0 L1440,56 L0,56 Z"
          fill="#f8f7f4"
        />
      </svg>
    </section>
  );
}

export function QuickPickAutoCarousel({
  candidates,
  nextClassTime,
}: {
  candidates: RankedFoodCandidate[];
  nextClassTime: string;
}) {
  const { tray, addToTray, updateTrayQty, dishRatings } = useBell2Bite();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const quickDishes = useMemo(() => {
    const primaryPerKitchen: {
      candidate: RankedFoodCandidate;
      dishId: string;
      dishName: string;
      priceInr: number;
      prepMinutes: number;
      totalEta: number;
      distanceKm: number;
      avgRating: number;
      ratingCount: number;
    }[] = [];
    const secondary: typeof primaryPerKitchen = [];

    for (const c of candidates) {
      if (!c.is_available) continue;
      c.menu_highlights.forEach((dish, dishIdx) => {
        const info = dishRatings[dish.id];
        const entry = {
          candidate: c,
          dishId: dish.id,
          dishName: dish.name,
          priceInr: dish.price_inr,
          prepMinutes: dish.prep_minutes,
          totalEta: dish.prep_minutes + c.delivery_minutes,
          distanceKm: c.distance_km,
          avgRating: info?.avg ?? c.rating,
          ratingCount: info?.count ?? 65,
        };
        if (dishIdx === 0) primaryPerKitchen.push(entry);
        else secondary.push(entry);
      });
    }
    primaryPerKitchen.sort((a, b) => a.totalEta - b.totalEta);
    secondary.sort((a, b) => a.totalEta - b.totalEta);
    return [...primaryPerKitchen, ...secondary];
  }, [candidates, dishRatings]);

  useEffect(() => {
    if (paused || quickDishes.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % quickDishes.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [paused, quickDishes.length]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const child = el.children[activeIdx] as HTMLElement | undefined;
    if (child) {
      el.scrollTo({
        left: Math.max(0, child.offsetLeft - 8),
        behavior: "smooth",
      });
    }
  }, [activeIdx]);

  if (quickDishes.length === 0) return null;

  return (
    <section
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base md:text-lg font-extrabold tracking-tight text-[#0b132b]">
            Ready before {nextClassTime}
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Fastest break-fit picks ranked by prep + delivery ETA
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous dish pick"
            onClick={() => setActiveIdx((i) => (i - 1 + quickDishes.length) % quickDishes.length)}
            className="w-7 h-7 rounded-full bg-white border border-slate-900/10 flex items-center justify-center text-slate-700 hover:border-orange-400 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="hidden sm:flex items-center gap-1 px-1">
            {quickDishes.map((item, idx) => (
              <button
                key={item.dishId}
                type="button"
                aria-label={`Jump to ${item.dishName}`}
                onClick={() => setActiveIdx(idx)}
                className={`h-1.5 rounded-full spring-transition cursor-pointer ${
                  activeIdx === idx ? "w-4 bg-[#0b132b]" : "w-1.5 bg-slate-300"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Next dish pick"
            onClick={() => setActiveIdx((i) => (i + 1) % quickDishes.length)}
            className="w-7 h-7 rounded-full bg-white border border-slate-900/10 flex items-center justify-center text-slate-700 hover:border-orange-400 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory"
      >
        {quickDishes.map((item, idx) => {
          const photo = getCandidatePhoto(item.candidate.id);
          const inTray = tray.find((t) => t.dishId === item.dishId);
          const highlighted = idx === activeIdx;

          return (
            <div
              key={item.dishId}
              className={`b2b-card snap-start shrink-0 w-[212px] p-2.5 ${
                highlighted ? "ring-1 ring-orange-400/70" : ""
              }`}
            >
              <div className="relative h-28 rounded-xl overflow-hidden bg-[#0b132b]">
                <Link href={`/food/${item.candidate.id}`} className="block w-full h-full">
                  <img
                    src={photo.src}
                    alt={item.dishName}
                    className="w-full h-full object-cover hover:scale-105 spring-transition"
                  />
                </Link>
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b132b]/70 via-transparent to-transparent pointer-events-none" />

                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/95 text-[#0b132b] text-[10px] font-bold">
                  {item.totalEta}m · {item.distanceKm.toFixed(1)} km
                </span>

                <div className="absolute bottom-2 right-2">
                  {inTray ? (
                    <div className="flex items-center gap-1.5 bg-[#0b132b] text-white rounded-full px-2 py-1 text-[11px] font-bold shadow">
                      <button
                        type="button"
                        aria-label={`Remove ${item.dishName}`}
                        onClick={() => updateTrayQty(item.dishId, -1)}
                        className="cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span>{inTray.qty}</span>
                      <button
                        type="button"
                        aria-label={`Add one more ${item.dishName}`}
                        onClick={() => updateTrayQty(item.dishId, 1)}
                        className="cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Quick add ${item.dishName}`}
                      onClick={() =>
                        addToTray({
                          candidateId: item.candidate.id,
                          restaurantName: item.candidate.restaurant_name,
                          dishId: item.dishId,
                          dishName: item.dishName,
                          priceInr: item.priceInr,
                          prepMinutes: item.prepMinutes,
                          deliveryMinutes: item.candidate.delivery_minutes,
                          swiggyDeeplink: item.candidate.swiggy_deeplink,
                        })
                      }
                      className="w-7 h-7 rounded-full bg-orange-500 hover:bg-orange-600 text-white flex items-center justify-center shadow spring-transition cursor-pointer active:scale-90"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-2.5 px-0.5 space-y-1">
                <Link
                  href={`/food/${item.candidate.id}`}
                  className="block text-xs font-bold text-[#0b132b] truncate hover:text-orange-600"
                >
                  {item.dishName}
                </Link>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                    {item.avgRating.toFixed(1)}
                    <span className="text-slate-400">({item.ratingCount})</span>
                  </span>
                  <span className="font-extrabold text-[#0b132b]">₹{item.priceInr}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function WhyBell2BiteMascotStrip() {
  return (
    <section className="b2b-card p-5 md:p-6">
      <div className="grid md:grid-cols-[120px_1fr] gap-5 items-center">
        <div className="flex justify-center">
          <img
            src="/images/mascot-student.jpg"
            alt="Bell2Bite Student Buddy"
            className="w-24 h-24 md:w-28 md:h-28 object-cover mascot-blend-mask mascot-float"
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
              Schedule Engine
            </div>
            <h3 className="text-sm font-extrabold text-[#0b132b]">Buffer-Protected ETAs</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Combines kitchen prep, walking radius, and your next lecture start bell.
            </p>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
              Verified Reviews
            </div>
            <h3 className="text-sm font-extrabold text-[#0b132b]">Post-Order Dish Ratings</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Scores unlock only after a student completes delivery inside campus.
            </p>
          </div>

          <Link href="/afterclass" className="group space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
              AfterClass Social
            </div>
            <h3 className="text-sm font-extrabold text-[#0b132b] group-hover:text-orange-600 spring-transition">
              Split Break Orders &rarr;
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Join peers in matching free windows without exposing class schedules.
            </p>
          </Link>
        </div>
      </div>
    </section>
  );
}
