"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useState } from "react";
import {
  BarChart3,
  Bell,
  Clock,
  LogOut,
  MapPin,
  Users,
  UtensilsCrossed,
  ChevronDown,
  X,
} from "lucide-react";
import { formatBreakMins } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

const NAV_ITEMS = [
  { href: "/", label: "Break Bites", icon: UtensilsCrossed },
  { href: "/afterclass", label: "AfterClass", icon: Users },
  { href: "/cravegraph", label: "Campus Pulse", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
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
          <stop offset="0%" stopColor="#ff5a1f" />
          <stop offset="100%" stopColor="#b6f542" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="39" height="39" rx="13" fill="#160b3b" stroke="url(#b2bIslandGrad)" strokeWidth="2.2" />
      <path
        d="M8.5 15.5c-1.3 2-1.3 4.8 0 6.8"
        fill="none"
        stroke="#b6f542"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="opacity-55 group-hover:opacity-100 transition-opacity"
      />
      <path
        d="M33.5 15.5c1.3 2 1.3 4.8 0 6.8"
        fill="none"
        stroke="#b6f542"
        strokeWidth="1.6"
        strokeLinecap="round"
        className="opacity-55 group-hover:opacity-100 transition-opacity"
      />
      <g className="bell-react">
        <path
          d="M21 9c-4.7 0-8 3.4-8 8.1v4.7l-1.9 2.7c-.4.6 0 1.5.8 1.5h18.2c.8 0 1.2-.9.8-1.5L29 21.8v-4.7c0-1.3-.3-2.5-.8-3.6a3.6 3.6 0 0 1-3.2-3.3A8.3 8.3 0 0 0 21 9z"
          fill="#ffffff"
        />
        <circle cx="28" cy="12" r="2.7" fill="#ff5a1f" />
        <path d="M17.5 27.6a3.5 3.5 0 0 0 7 0h-7z" fill="#b6f542" />
      </g>
    </svg>
  );
}

function MobileTabArtwork({ href }: { href: string }) {
  if (href === "/") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        <path d="M7 15h22c0 6.2-4.6 10.5-11 10.5S7 21.2 7 15z" fill="#ff5a1f" />
        <ellipse cx="18" cy="15" rx="11" ry="3.2" fill="#fed7aa" />
        <circle cx="15" cy="14.5" r="2.2" fill="#ff3d7f" />
        <circle cx="20.5" cy="14.2" r="2" fill="#b6f542" />
        <rect x="13" y="25.5" width="10" height="2" rx="1" fill="#c2410c" />
        <path d="M14 9c0-1.6 1.5-2 1.5-3.5M18 8c0-1.8 1.5-2.2 1.5-3.8M22 9c0-1.6 1.5-2 1.5-3.5" stroke="#b6f542" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (href === "/afterclass") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        <rect x="6" y="21" width="24" height="3.2" rx="1.6" fill="#cbd5e1" />
        <path d="M9 21c0-5.8 4-10.2 9-10.2s9 4.4 9 10.2H9z" fill="#b6f542" />
        <circle cx="18" cy="9" r="2.2" fill="#ff5a1f" />
      </svg>
    );
  }
  if (href === "/cravegraph") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        <rect x="7" y="16" width="5" height="9" rx="1.8" fill="#38bdf8" />
        <rect x="15.5" y="10" width="5" height="15" rx="1.8" fill="#ff5a1f" />
        <rect x="24" y="6" width="5" height="19" rx="1.8" fill="#b6f542" />
      </svg>
    );
  }
  if (href === "/notifications") {
    return (
      <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
        <path
          d="M18 5c-4.4 0-7.5 3.1-7.5 7.5v4.3l-1.9 2.7a.8.8 0 0 0 .65 1.25h17.5a.8.8 0 0 0 .65-1.25l-1.9-2.7v-4.3C25.5 8.1 22.4 5 18 5Z"
          fill="#7c3aed"
        />
        <circle cx="24.5" cy="8.5" r="4" fill="#ff5a1f" stroke="#ffffff" strokeWidth="1.5" />
        <path d="M15.2 22.2a3 3 0 0 0 5.6 0" fill="#b6f542" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 30" className="w-8 h-7 shrink-0 drop-shadow-sm" aria-hidden="true">
      <rect x="8" y="6" width="20" height="19" rx="4.5" fill="#7c3aed" />
      <rect x="8" y="6" width="20" height="6" rx="3" fill="#ff5a1f" />
      <circle cx="15" cy="17.5" r="2.5" fill="#b6f542" />
      <rect x="19" y="16" width="6" height="1.8" rx="0.9" fill="#f8fafc" />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeWindow,
    mealWindows,
    setActiveWindowId,
    profile,
    openTables,
    unreadNotificationsCount,
    liveToastNotification,
    dismissLiveToast,
    signOut,
  } = useBell2Bite();
  const [chiming, setChiming] = useState(false);
  const [showFloatingBreak, setShowFloatingBreak] = useState(false);

  const initials = (profile.display_name || "BB")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const liveTablesCount = openTables.filter((t) => !t.is_demo && t.status === "OPEN").length;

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
      <div className="b2b-glass-dark absolute right-0 top-12 w-72 rounded-3xl p-4 text-white z-50 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#b6f542] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Active Break Window
          </span>
          <button
            type="button"
            onClick={() => setShowFloatingBreak(false)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="bg-white/[0.08] rounded-2xl p-3 border border-white/10 text-xs space-y-1">
          <div className="font-extrabold text-white">
            {activeWindow.start_time} – {activeWindow.end_time} ({formatBreakMins(activeWindow.usable_minutes)} free)
          </div>
          <div className="text-[11px] text-slate-300">
            Walk cushion: {activeWindow.safety_buffer_minutes}m • Next: {activeWindow.next_class_title}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Switch Break</div>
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
                    ? "bg-[#ff5a1f] text-white border-[#ff5a1f]"
                    : "bg-white/[0.08] text-slate-200 border-white/15"
                }`}
              >
                {mw.start_time}–{mw.end_time}
              </button>
            ))}
          </div>
        </div>
        <div className="pt-2 border-t border-white/10 flex items-center justify-between">
          <span className="text-[11px] text-slate-300 truncate max-w-[140px]">
            {profile.display_name}
          </span>
          <button
            type="button"
            onClick={() => {
              setShowFloatingBreak(false);
              signOut();
              router.replace("/login");
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-red-500/80 text-xs font-extrabold cursor-pointer transition"
          >
            <LogOut className="w-3 h-3" /> Sign Out
          </button>
        </div>
      </div>
    );

  return (
    <>
      {/* Desktop Translucent Floating Dock Header */}
      <div className="hidden md:block sticky top-3 z-40 px-4">
        <header className="max-w-5xl mx-auto rounded-full b2b-glass-dark text-white px-4 py-2 flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={triggerChime}
            className="group flex items-center gap-2.5 shrink-0 min-w-0 select-none"
          >
            <Bell2BiteLogo chiming={chiming} />
            <div className="min-w-0">
              <div className="font-extrabold text-[15px] tracking-tight leading-none flex items-center gap-0.5">
                <span className="group-hover:text-[#b6f542] transition-colors">BELL</span>
                <span className="text-[#ff5a1f] inline-block group-hover:scale-110 transition-transform">2</span>
                <span className="group-hover:text-[#b6f542] transition-colors">BITE</span>
              </div>
              <div className="text-[10.5px] text-slate-300 font-medium mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#b6f542] shrink-0" />
                <span className="truncate max-w-[155px]">{profile.campus}</span>
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" || pathname.startsWith("/food") : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold spring-transition ${
                    active
                      ? "bg-[#b6f542] text-[#160b3b] shadow-sm"
                      : "text-slate-200 hover:text-white hover:bg-white/[0.1]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.href === "/afterclass" && liveTablesCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-black ${
                        active ? "bg-[#160b3b] text-[#b6f542]" : "bg-[#ff5a1f] text-white"
                      }`}
                    >
                      {liveTablesCount}
                    </span>
                  )}
                  {item.href === "/notifications" && unreadNotificationsCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-black ${
                        active ? "bg-[#160b3b] text-[#b6f542]" : "bg-[#ff5a1f] text-white"
                      }`}
                    >
                      {unreadNotificationsCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setShowFloatingBreak((v) => !v)}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-full bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 cursor-pointer spring-transition active:scale-95"
            >
              <svg className="w-6 h-6 -rotate-90" viewBox="0 0 28 28">
                <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2.8" />
                <circle
                  cx="14"
                  cy="14"
                  r="11"
                  fill="none"
                  stroke="#b6f542"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="text-left leading-none">
                <div className="text-[11px] font-black text-white">{formatBreakMins(activeWindow.usable_minutes)} free</div>
                <div className="text-[9.5px] text-[#b6f542] font-bold mt-0.5">{activeWindow.start_time}</div>
              </div>
              <ChevronDown className="w-3 h-3 text-slate-300" />
            </button>

            <Link
              href="/preferences"
              className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ff5a1f] to-[#ff3d7f] text-white text-[11px] font-black flex items-center justify-center shadow-sm hover:scale-105 transition"
              title={`${profile.display_name} — Account & Preferences`}
            >
              {initials}
            </Link>

            {renderBreakPopover()}
          </div>
        </header>
      </div>

      {/* Mobile Vibrant Canopy Header + Glassmorphic 4-Tab Dock */}
      <div className="md:hidden b2b-canopy text-white pt-3 px-3.5 relative z-30">
        <div className="flex items-center justify-between gap-2 pb-3">
          <Link href="/" onClick={triggerChime} className="group flex items-center gap-2 min-w-0">
            <Bell2BiteLogo chiming={chiming} />
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[13px] font-black leading-none">
                <MapPin className="w-3.5 h-3.5 text-[#b6f542] shrink-0" />
                <span className="truncate">{profile.campus}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              </div>
              <div className="text-[10.5px] text-slate-300 font-medium truncate mt-0.5">
                {profile.display_name} · {formatBreakMins(activeWindow.usable_minutes)} break
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0 relative">
            <button
              type="button"
              onClick={() => setShowFloatingBreak((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-black text-[#b6f542] cursor-pointer"
            >
              <Clock className="w-3 h-3" />
              {formatBreakMins(activeWindow.usable_minutes)}
            </button>
            <Link
              href="/preferences"
              className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ff5a1f] to-[#ff3d7f] text-white text-[11px] font-black flex items-center justify-center border border-white/30"
            >
              {initials}
            </Link>
            {renderBreakPopover()}
          </div>
        </div>

        <nav className="grid grid-cols-4 gap-1.5 pt-0.5 items-end">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" || pathname.startsWith("/food") : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-1 pt-2 pb-2 px-1 transition-all duration-200 ${
                  active
                    ? "bg-[#faf7f2] text-[#160b3b] rounded-t-2xl font-black shadow-sm"
                    : "bg-white/[0.12] backdrop-blur-md text-white/90 rounded-2xl mb-1.5 font-bold hover:bg-white/[0.2]"
                }`}
              >
                {item.href === "/afterclass" && liveTablesCount > 0 && (
                  <span className="absolute -top-1.5 right-1 px-1.5 py-0.5 rounded-full bg-[#ff5a1f] text-white text-[8.5px] font-black shadow">
                    {liveTablesCount} Live
                  </span>
                )}
                {item.href === "/notifications" && unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1.5 right-1 px-1.5 py-0.5 rounded-full bg-[#ff5a1f] text-white text-[8.5px] font-black shadow">
                    {unreadNotificationsCount} New
                  </span>
                )}
                <MobileTabArtwork href={item.href} />
                <span className="text-[10.5px] leading-none truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Auto-Synced Live Notification Popup Banner */}
      {liveToastNotification && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm b2b-glass-dark text-white rounded-3xl p-4 shadow-2xl border border-[#b6f542]/40 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[10.5px] font-black uppercase tracking-wider text-[#b6f542] flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" /> Live Campus Update
            </span>
            <button
              type="button"
              onClick={dismissLiveToast}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm font-black leading-snug">{liveToastNotification.title}</div>
          <div className="text-xs text-slate-300 leading-relaxed">{liveToastNotification.body}</div>
          <Link
            href="/notifications"
            onClick={dismissLiveToast}
            className="inline-flex px-3.5 py-1.5 rounded-full bg-[#b6f542] text-[#160b3b] text-xs font-black"
          >
            Open Notifications
          </Link>
        </div>
      )}
    </>
  );
}
