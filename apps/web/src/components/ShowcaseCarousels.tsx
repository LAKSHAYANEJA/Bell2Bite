"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import type { MealWindow, TimetableSlot } from "@/contracts";
import { formatBreakMins, getTodayIstDate, getWeekdayFromIsoDate, ZONE_LABELS } from "@/lib/core-api";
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
  onQuickPreset: (preset: { maxBudget?: number; quickOnly?: boolean; vegOnly?: boolean }) => void;
  mobileSearchSlot?: React.ReactNode;
}

const DECK_WIDGETS = [
  {
    id: "express",
    title: "Express Pick",
    subtitle: "Ready under 12m",
    badge: "NO QUEUE",
    bg: "bg-[#b6f542] text-[#160b3b]",
    badgeBg: "bg-[#160b3b] text-[#b6f542]",
    action: { quickOnly: true },
  },
  {
    id: "saver",
    title: "Pocket Meals",
    subtitle: "Combos under ₹120",
    badge: "UNDER ₹120",
    bg: "bg-[#ffb800] text-[#160b3b]",
    badgeBg: "bg-[#160b3b] text-[#ffb800]",
    action: { maxBudget: 120 },
  },
  {
    id: "veg_fresh",
    title: "Pure Veg",
    subtitle: "Clean campus kitchens",
    badge: "100% VEG",
    bg: "bg-white text-[#160b3b]",
    badgeBg: "bg-emerald-600 text-white",
    action: { vegOnly: true },
  },
  {
    id: "afterclass",
    title: "AfterClass",
    subtitle: "Join live host tables",
    badge: "LIVE MAP",
    bg: "bg-[#ff3d7f] text-white",
    badgeBg: "bg-[#160b3b] text-white",
    href: "/afterclass",
  },
];

export function HeroSpotlightCarousel({
  activeWindow,
  mealWindows,
  setActiveWindowId,
  timetable,
  addTimetableSlot,
  removeTimetableSlot,
  spotsFitCount,
  openTablesCount,
  onQuickPreset,
  mobileSearchSlot,
}: HeroSpotlightProps) {
  const { selectedDate, setSelectedDate, campusVenues } = useBell2Bite();
  const [showTimetableEditor, setShowTimetableEditor] = useState(false);
  const [newWeekday, setNewWeekday] = useState<TimetableSlot["weekday"]>(() =>
    getWeekdayFromIsoDate(getTodayIstDate())
  );
  const [newStart, setNewStart] = useState("14:00");
  const [newEnd, setNewEnd] = useState("15:00");
  const [newCode, setNewCode] = useState("CS-204");
  const [newTitle, setNewTitle] = useState("Computer Networks");
  const [newZone, setNewZone] = useState("central_canteen");

  useEffect(() => {
    setNewWeekday(getWeekdayFromIsoDate(selectedDate));
  }, [selectedDate]);

  const usablePct =
    activeWindow.total_gap_minutes > 0
      ? Math.round((activeWindow.usable_minutes / activeWindow.total_gap_minutes) * 100)
      : 80;

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addTimetableSlot({
      weekday: newWeekday,
      start_time: newStart,
      end_time: newEnd,
      course_code: newCode.trim() || "CLASS",
      course_title: newTitle.trim(),
      building_zone: ZONE_LABELS[newZone] ?? "Main Campus",
      campus_zone: newZone,
    });
    setNewTitle("");
  };

  const liveDealCount = campusVenues.reduce(
    (sum, v) => sum + v.menu_items.filter((m) => m.discount_percent > 0).length,
    0
  );

  return (
    <section className="b2b-canopy relative -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] overflow-hidden text-white shadow-[0_24px_56px_-18px_rgba(22,11,59,0.45)]">
      <div className="p-4 md:p-7 space-y-5">
        {mobileSearchSlot && <div className="md:hidden">{mobileSearchSlot}</div>}

        {/* Vibrant Break Hero Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[10.5px] font-black uppercase tracking-wider">
                <Zap className="w-3 h-3" /> {formatBreakMins(activeWindow.usable_minutes)} Break Ready
              </span>
              {liveDealCount > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#ff5a1f] text-white text-[10.5px] font-black">
                  <Flame className="w-3 h-3" /> {liveDealCount} Live Campus Deals
                </span>
              )}
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-[1.08]">
              {activeWindow.label}{" "}
              <span className="text-[#b6f542]">{activeWindow.start_time} – {activeWindow.end_time}</span>
            </h1>
            <p className="text-xs md:text-sm text-slate-200 flex items-center gap-2">
              <span>{spotsFitCount} kitchens finish on time</span>
              <span>•</span>
              <span>Next class: {activeWindow.next_class_title}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="b2b-glass-dark px-3 py-2 rounded-2xl text-xs font-bold flex items-center gap-2">
              <span className="text-slate-300">Day</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent text-white text-xs font-extrabold focus:outline-none cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowTimetableEditor((v) => !v)}
              className="px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <CalendarClock className="w-4 h-4 text-[#b6f542]" />
              {showTimetableEditor ? "Hide Classes" : `My Timetable (${timetable.length})`}
            </button>
          </div>
        </div>

        {/* Window Selector + Slim Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {mealWindows.map((mw) => (
              <button
                key={mw.id}
                type="button"
                onClick={() => setActiveWindowId(mw.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                  mw.id === activeWindow.id
                    ? "bg-white text-[#160b3b] shadow"
                    : "bg-white/10 text-slate-200 hover:bg-white/20"
                }`}
              >
                {mw.start_time} – {mw.end_time} ({formatBreakMins(mw.usable_minutes)})
              </button>
            ))}
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#b6f542] via-[#ffb800] to-[#ff5a1f]"
              initial={{ width: "0%" }}
              animate={{ width: `${Math.max(12, Math.min(100, usablePct))}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </div>
        </div>

        {/* Vibrant Campaign / Interactive Filter Widget Deck */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
          {DECK_WIDGETS.map((card, i) => {
            const inner = (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -3, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                className={`${card.bg} rounded-3xl p-4 h-full flex flex-col justify-between gap-2 shadow-lg cursor-pointer`}
              >
                <span className={`self-start px-2.5 py-0.5 rounded-full text-[9.5px] font-black tracking-wider ${card.badgeBg}`}>
                  {card.badge}
                </span>
                <div>
                  <div className="text-base font-black leading-tight">{card.title}</div>
                  <div className="text-[11px] font-bold opacity-80 mt-0.5">
                    {card.id === "afterclass" ? `${openTablesCount} live nearby` : card.subtitle}
                  </div>
                </div>
              </motion.div>
            );

            if (card.href) {
              return (
                <Link key={card.id} href={card.href} className="block">
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => card.action && onQuickPreset(card.action)}
                className="text-left block w-full"
              >
                {inner}
              </button>
            );
          })}
        </div>

        {/* Collapsible Class Timetable Drawer */}
        {showTimetableEditor && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="b2b-glass-dark rounded-3xl p-4 md:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-black text-[#b6f542] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Weekly Class Schedule
                </div>
                <p className="text-[11px] text-slate-300">
                  Add your classes — Bell2Bite automatically calculates safe break windows between them.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddSlot} className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs text-slate-900">
              <select
                value={newWeekday}
                onChange={(e) => setNewWeekday(e.target.value as TimetableSlot["weekday"])}
                className="rounded-xl bg-white px-2.5 py-2 font-bold"
              >
                {(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="rounded-xl bg-white px-2.5 py-2 font-bold"
              />
              <input
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="rounded-xl bg-white px-2.5 py-2 font-bold"
              />
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Course"
                className="rounded-xl bg-white px-2.5 py-2 font-bold"
              />
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Subject Name"
                className="rounded-xl bg-white px-2.5 py-2 font-bold col-span-2 md:col-span-1"
              />
              <button
                type="submit"
                className="col-span-2 md:col-span-1 rounded-xl bg-[#b6f542] text-[#160b3b] font-black py-2 px-3 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Class
              </button>
            </form>

            {timetable.length === 0 ? (
              <p className="text-xs text-slate-300">
                No classes saved yet — add your lectures above to unlock exact gap recommendations!
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {timetable.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-white truncate">
                        {slot.weekday} • {slot.start_time}–{slot.end_time}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {slot.course_code} · {slot.course_title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTimetableSlot(slot.id)}
                      className="p-1.5 rounded-xl bg-white/10 hover:bg-red-500 text-slate-200 cursor-pointer shrink-0"
                      title="Remove class"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </section>
  );
}

export function QuickPickAutoCarousel({
  spots,
}: {
  spots: Array<{ id: string; restaurant_name: string; total_eta_minutes: number; price_for_one_inr: number; area_zone: string }>;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  if (spots.length === 0) return null;

  const scroll = (dir: number) => {
    scrollerRef.current?.scrollBy({ left: dir * 260, behavior: "smooth" });
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-[#160b3b]">Fastest Right Now</h2>
          <p className="text-xs text-slate-500 font-medium">Top picks ready with extra walk margin</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scroll(-1)}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#160b3b] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#160b3b] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div ref={scrollerRef} className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {spots.map((s) => (
          <Link
            key={s.id}
            href={`/food/${encodeURIComponent(s.id)}`}
            className="min-w-[220px] b2b-card p-3.5 flex items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0">
              <div className="text-xs font-black text-[#160b3b] truncate">{s.restaurant_name}</div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-[#ff5a1f]" /> {s.total_eta_minutes}m · ₹{s.price_for_one_inr}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[10px] font-black shrink-0">
              FAST
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function WhyBell2BiteMascotStrip() {
  return (
    <section className="rounded-[2rem] b2b-canopy text-white p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1.5 max-w-xl">
        <div className="text-[11px] font-black uppercase tracking-widest text-[#b6f542]">
          Built For Campus Life
        </div>
        <h3 className="text-xl font-black">Never miss a bite or arrive late to lab again</h3>
        <p className="text-xs text-slate-200 leading-relaxed">
          Sync your classes once, browse live campus shops &amp; canteens, and meet peers sharing tables right on the AfterClass map.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/afterclass"
          className="px-5 py-2.5 rounded-full bg-[#b6f542] text-[#160b3b] text-xs font-black flex items-center gap-1.5 hover:scale-105 transition"
        >
          <Users className="w-4 h-4" /> Explore AfterClass Map
        </Link>
        <a
          href="/partner/"
          className="px-5 py-2.5 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold hover:bg-white/25 transition"
        >
          Partner Store Portal
        </a>
      </div>
    </section>
  );
}
