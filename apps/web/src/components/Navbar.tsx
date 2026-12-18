"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useState } from "react";
import {
  BarChart3,
  Clock,
  MapPin,
  SlidersHorizontal,
  Users,
  UtensilsCrossed,
  ChevronDown,
  X,
} from "lucide-react";
import { useBell2Bite } from "@/lib/bell2bite-store";

const NAV_ITEMS = [
  { href: "/", label: "Bell2Bite", icon: UtensilsCrossed },
  { href: "/afterclass", label: "AfterClass", icon: Users },
  { href: "/cravegraph", label: "CraveGraph", icon: BarChart3 },
  { href: "/preferences", label: "Profile", icon: SlidersHorizontal },
];

export function Bell2BiteLogo({ chiming }: { chiming?: boolean }) {
  return (
    <svg
      viewBox="0 0 42 42"
      className={`w-9 h-9 shrink-0 spring-transition group-hover:scale-105 group-active:scale-90 ${
        chiming ? "bell-chiming" : ""
      }`}
      aria-label="Bell2Bite logo"
    >
      <defs>
        <linearGradient id="b2bIslandGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#facc15" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="39" height="39" rx="13" fill="#0b132b" stroke="url(#b2bIslandGrad)" strokeWidth="2" />
      <path
        d="M8.5 15.5c-1.3 2-1.3 4.8 0 6.8"
        fill="none"
        stroke="#facc15"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="opacity-45 group-hover:opacity-100 transition-opacity"
      />
      <path
        d="M33.5 15.5c1.3 2 1.3 4.8 0 6.8"
        fill="none"
        stroke="#facc15"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="opacity-45 group-hover:opacity-100 transition-opacity"
      />
      <g className="bell-react">
        <path
          d="M21 9c-4.7 0-8 3.4-8 8.1v4.7l-1.9 2.7c-.4.6 0 1.5.8 1.5h18.2c.8 0 1.2-.9.8-1.5L29 21.8v-4.7c0-1.3-.3-2.5-.8-3.6a3.6 3.6 0 0 1-3.2-3.3A8.3 8.3 0 0 0 21 9z"
          fill="#ffffff"
        />
        <circle cx="28" cy="12" r="2.7" fill="#f97316" />
        <path d="M17.5 27.6a3.5 3.5 0 0 0 7 0h-7z" fill="#facc15" />
      </g>
    </svg>
  );
}

/**
 * Illustrated mini vector icons for the 4 mobile top folder-tabs
 */
function MobileTabArtwork({ href }: { href: string }) {
  if (href === "/") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        {/* Steaming Campus Meal Bowl + Bell Ring */}
        <path d="M7 15h22c0 6.2-4.6 10.5-11 10.5S7 21.2 7 15z" fill="#f97316" />
        <ellipse cx="18" cy="15" rx="11" ry="3.2" fill="#fed7aa" />
        <circle cx="15" cy="14.5" r="2.2" fill="#ef4444" />
        <circle cx="20.5" cy="14.2" r="2" fill="#22c55e" />
        <rect x="13" y="25.5" width="10" height="2" rx="1" fill="#c2410c" />
        <path d="M14 9c0-1.6 1.5-2 1.5-3.5M18 8c0-1.8 1.5-2.2 1.5-3.8M22 9c0-1.6 1.5-2 1.5-3.5" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (href === "/afterclass") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        {/* Social Dining Cloche / Shared Table */}
        <rect x="6" y="21" width="24" height="3.2" rx="1.6" fill="#94a3b8" />
        <path d="M9 21c0-5.8 4-10.2 9-10.2s9 4.4 9 10.2H9z" fill="#22c55e" />
        <path d="M12.5 19c.6-3.2 2.4-5.2 4.8-5.8" stroke="#bbf7d0" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <circle cx="18" cy="9" r="2.2" fill="#facc15" />
      </svg>
    );
  }
  if (href === "/cravegraph") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        {/* Demand Insight Bars + Spark Trend */}
        <rect x="7" y="16" width="5" height="9" rx="1.8" fill="#38bdf8" />
        <rect x="15.5" y="10" width="5" height="15" rx="1.8" fill="#f97316" />
        <rect x="24" y="6" width="5" height="19" rx="1.8" fill="#facc15" />
        <path d="M8 12l9-5 9-3" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
      {/* Schedule & Student Pass */}
      <rect x="8" y="6" width="20" height="19" rx="4.5" fill="#6366f1" />
      <rect x="8" y="6" width="20" height="6" rx="3" fill="#f97316" />
      <circle cx="15" cy="17.5" r="2.5" fill="#facc15" />
      <rect x="19" y="16" width="6" height="1.8" rx="0.9" fill="#e0e7ff" />
      <rect x="19" y="19.2" width="4.5" height="1.8" rx="0.9" fill="#c7d2fe" />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const {
    activeWindow,
    mealWindows,
    setActiveWindowId,
    profile,
    openTables,
    coreSyncStatus,
    activePersona,
    switchDemoAccount,
  } = useBell2Bite();
  const [chiming, setChiming] = useState(false);
  const [showFloatingBreak, setShowFloatingBreak] = useState(false);

  const initials = profile.display_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const openTablesCount = openTables.filter((t) => t.status === "OPEN").length;

  const triggerChime = () => {
    setChiming(true);
    setTimeout(() => setChiming(false), 600);
  };

  const ratio =
    activeWindow.total_gap_minutes > 0
      ? Math.min(1, activeWindow.usable_minutes / activeWindow.total_gap_minutes)
      : 0.8;
  const circ = 69.1;
  const dashOffset = circ * (1 - ratio);

  const renderBreakPopover = () =>
    showFloatingBreak && (
      <div className="absolute right-0 top-12 w-72 rounded-3xl bg-[#0b132b] border border-white/15 shadow-2xl p-4 text-white z-50 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-yellow-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Active Meal Window
          </span>
          <button
            type="button"
            onClick={() => setShowFloatingBreak(false)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="bg-white/[0.06] rounded-2xl p-3 border border-white/10 text-xs space-y-1">
          <div className="font-extrabold text-white">
            {activeWindow.start_time} – {activeWindow.end_time} ({activeWindow.usable_minutes}m usable)
          </div>
          <div className="text-[11px] text-slate-300">
            Walk buffer: {activeWindow.safety_buffer_minutes}m • Next: {activeWindow.next_class_title}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Switch Window</div>
          <div className="flex flex-wrap gap-1.5">
            {mealWindows.map((mw) => (
              <button
                key={mw.id}
                type="button"
                onClick={() => {
                  setActiveWindowId(mw.id);
                  setShowFloatingBreak(false);
                }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer spring-transition ${
                  mw.id === activeWindow.id
                    ? "bg-orange-500 text-white border-orange-400"
                    : "bg-white/[0.06] text-slate-200 border-white/10"
                }`}
              >
                {mw.start_time}–{mw.end_time}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 uppercase tracking-wider">
            <span>Demo Account Switch</span>
            <span className={coreSyncStatus === "live" ? "text-emerald-400" : "text-amber-300"}>
              {coreSyncStatus === "live" ? "Core API Live" : coreSyncStatus === "connecting" ? "Syncing..." : "Fallback"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["maya", "Maya K."],
                ["arjun", "Arjun R."],
                ["rohan", "Rohan S."],
                ["canteen_partner", "Partner"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  void switchDemoAccount(key);
                  setShowFloatingBreak(false);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                  activePersona === key
                    ? "bg-yellow-400 text-[#0b132b] border-yellow-300"
                    : "bg-white/[0.06] text-slate-200 border-white/10 hover:bg-white/15"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );

  return (
    <>
      {/* Desktop Floating Fluid Island Header */}
      <div className="hidden md:block sticky top-3 z-40 px-4">
        <header className="max-w-5xl mx-auto rounded-full bg-[#0b132b]/95 backdrop-blur-2xl text-white border border-white/15 shadow-[0_14px_40px_rgba(11,19,43,0.2)] px-4 py-2 flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={triggerChime}
            className="group flex items-center gap-2.5 shrink-0 min-w-0 select-none"
          >
            <Bell2BiteLogo chiming={chiming} />
            <div className="min-w-0">
              <div className="font-extrabold text-[15px] tracking-tight leading-none flex items-center gap-0.5">
                <span className="group-hover:text-yellow-300 transition-colors">BELL</span>
                <span className="text-orange-400 inline-block group-hover:scale-110 transition-transform">2</span>
                <span className="group-hover:text-yellow-300 transition-colors">BITE</span>
              </div>
              <div className="text-[10.5px] text-slate-300 font-medium mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-orange-400 shrink-0" />
                <span className="truncate">{profile.campus}</span>
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-1 bg-white/[0.06] rounded-full p-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === "/"
                  ? pathname === "/" || pathname.startsWith("/food")
                  : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold spring-transition ${
                    active
                      ? "bg-orange-500 text-white shadow-sm"
                      : "text-slate-200 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFloatingBreak((v) => !v)}
              className="flex items-center gap-2 bg-white/[0.08] hover:bg-white/15 border border-white/15 rounded-full pl-1.5 pr-2.5 py-1 spring-transition cursor-pointer active:scale-95"
              title="Tap to inspect & switch break window"
            >
              <div className="relative w-6 h-6 flex items-center justify-center">
                <svg viewBox="0 0 28 28" className="w-6 h-6 -rotate-90">
                  <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
                  <circle
                    cx="14"
                    cy="14"
                    r="11"
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <span className="absolute text-[8.5px] font-extrabold text-white">
                  {activeWindow.usable_minutes}
                </span>
              </div>
              <div className="text-left leading-tight">
                <div className="text-[8.5px] font-extrabold uppercase tracking-wider text-yellow-300">
                  Next Bell
                </div>
                <div className="text-[11px] font-extrabold text-white flex items-center gap-0.5">
                  {activeWindow.end_time}
                  <ChevronDown className="w-3 h-3 text-slate-300" />
                </div>
              </div>
            </button>

            <Link
              href="/preferences"
              aria-label="Profile & Preferences"
              className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white border border-white/25 flex items-center justify-center text-[11px] font-black spring-transition active:scale-90 shadow-sm"
            >
              {initials}
            </Link>

            {renderBreakPopover()}
          </div>
        </header>
      </div>

      {/* Mobile Top Header + 4-Option Folder-Tab Dock (Connected Seamlessly to Stage Below) */}
      <header className="md:hidden sticky top-0 z-40 bg-[#091024] text-white">
        {/* Top Row: Campus Location & Live Bell */}
        <div className="px-3.5 pt-2.5 pb-2 flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={triggerChime}
            className="group flex items-center gap-2 min-w-0 select-none"
          >
            <Bell2BiteLogo chiming={chiming} />
            <div className="min-w-0">
              <div className="font-extrabold text-sm tracking-tight leading-none flex items-center gap-0.5">
                <span>BELL</span>
                <span className="text-orange-400">2</span>
                <span>BITE</span>
              </div>
              <div className="text-[10.5px] text-slate-300 font-medium mt-0.5 flex items-center gap-1 truncate max-w-[165px]">
                <MapPin className="w-3 h-3 text-orange-400 shrink-0" />
                <span className="truncate">{profile.campus}</span>
              </div>
            </div>
          </Link>

          <div className="relative flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowFloatingBreak((v) => !v)}
              className="flex items-center gap-1.5 bg-white/[0.09] border border-white/15 rounded-full pl-1.5 pr-2 py-0.5 cursor-pointer active:scale-95"
            >
              <div className="relative w-5 h-5 flex items-center justify-center">
                <svg viewBox="0 0 28 28" className="w-5 h-5 -rotate-90">
                  <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
                  <circle
                    cx="14"
                    cy="14"
                    r="11"
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <span className="absolute text-[8px] font-extrabold text-white">
                  {activeWindow.usable_minutes}
                </span>
              </div>
              <span className="text-[10.5px] font-extrabold text-yellow-300 flex items-center gap-0.5">
                {activeWindow.end_time}
                <ChevronDown className="w-3 h-3 text-slate-300" />
              </span>
            </button>

            <Link
              href="/preferences"
              aria-label="Profile & Preferences"
              className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white border border-white/25 flex items-center justify-center text-[10px] font-black"
            >
              {initials}
            </Link>

            {renderBreakPopover()}
          </div>
        </div>

        {/* Bottom Attached Row: 4 Folder-Tab Tiles with Smooth Concave Bottom Curves */}
        <nav aria-label="Mobile mode tabs" className="grid grid-cols-4 gap-1.5 px-3 pt-1 items-end">
          {NAV_ITEMS.map(({ href, label }) => {
            const active =
              href === "/"
                ? pathname === "/" || pathname.startsWith("/food")
                : pathname.startsWith(href);

            const badge =
              href === "/"
                ? `${activeWindow.usable_minutes}m`
                : href === "/afterclass"
                ? `${openTablesCount} live`
                : null;

            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center justify-end px-1 transition-all duration-300 ${
                  active
                    ? "z-10 bg-[#152554] text-white rounded-t-[20px] pt-2 pb-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : "z-0 bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 rounded-[18px] pt-1.5 pb-1.5 mb-1.5"
                }`}
              >
                {active && (
                  <>
                    <svg
                      viewBox="0 0 16 16"
                      className="absolute -left-3.5 bottom-0 w-3.5 h-3.5 pointer-events-none"
                      aria-hidden="true"
                    >
                      <path d="M16 0 Q16 16 0 16 L16 16 Z" fill="#152554" />
                    </svg>
                    <svg
                      viewBox="0 0 16 16"
                      className="absolute -right-3.5 bottom-0 w-3.5 h-3.5 pointer-events-none"
                      aria-hidden="true"
                    >
                      <path d="M0 0 Q0 16 16 16 L0 16 Z" fill="#152554" />
                    </svg>
                  </>
                )}

                <MobileTabArtwork href={href} />

                {badge && (
                  <span
                    className={`-mt-2 mb-0.5 px-1.5 py-[1px] rounded-full text-[8.5px] font-black tracking-tight shadow-sm ${
                      href === "/"
                        ? "bg-orange-500 text-white"
                        : "bg-blue-600 text-white"
                    }`}
                  >
                    {badge}
                  </span>
                )}

                <span
                  className={`text-[10.5px] leading-tight tracking-tight truncate max-w-full ${
                    active ? "font-extrabold text-yellow-300" : "font-semibold text-slate-300"
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
