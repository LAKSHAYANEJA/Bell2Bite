"use client";

import Link from "next/link";
import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  Flame,
  MapPin,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { useBell2Bite } from "@/lib/bell2bite-store";

const FILTER_PILLS = [
  { id: "all", label: "All Updates" },
  { id: "orders", label: "Orders" },
  { id: "afterclass", label: "AfterClass" },
  { id: "campus", label: "Campus & Deals" },
] as const;

export default function NotificationsPage() {
  const {
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useBell2Bite();

  const [filter, setFilter] = useState<(typeof FILTER_PILLS)[number]["id"]>("all");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === "orders") return n.category === "order_placed" || n.category === "order_status";
      if (filter === "afterclass") return n.category.startsWith("afterclass");
      if (filter === "campus") {
        return (
          n.category === "new_restaurant" ||
          n.category === "campus_spot_update" ||
          n.category === "cravegraph_major"
        );
      }
      return true;
    });
  }, [notifications, filter]);

  const getIcon = (cat: string) => {
    if (cat.startsWith("order")) return ShoppingBag;
    if (cat.startsWith("afterclass")) return Users;
    if (cat === "new_restaurant") return Store;
    if (cat === "campus_spot_update") return MapPin;
    if (cat === "cravegraph_major") return Flame;
    return Sparkles;
  };

  const getHref = (cat: string) => {
    if (cat.startsWith("order")) return "/";
    if (cat.startsWith("afterclass")) return "/afterclass";
    if (cat === "cravegraph_major") return "/cravegraph";
    return "/";
  };

  return (
    <div className="space-y-6">
      <section className="b2b-canopy -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] text-white p-5 md:p-7 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[10.5px] font-black uppercase tracking-wider">
            <Bell className="w-3.5 h-3.5" /> Auto-Synced Live Feed
          </span>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Notifications {unreadNotificationsCount > 0 ? `(${unreadNotificationsCount} new)` : ""}
          </h1>
          <p className="text-xs text-slate-200">
            Instant updates for pickup orders, AfterClass table requests, new campus kitchens &amp; major pulse alerts — no refresh needed.
          </p>
        </div>

        {unreadNotificationsCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="px-4 py-2.5 rounded-full bg-white text-[#160b3b] hover:bg-[#b6f542] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {FILTER_PILLS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFilter(p.id)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer transition ${
              filter === p.id
                ? "bg-[#160b3b] text-[#b6f542]"
                : "bg-white text-slate-700 border border-slate-200 hover:border-[#ff5a1f]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="b2b-card p-8 text-center space-y-2">
          <Bell className="w-8 h-8 mx-auto text-[#ff5a1f]" />
          <h2 className="text-base font-black text-[#160b3b]">You’re all caught up</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            As soon as orders change status, students reply on AfterClass, a new shop joins your college, or a major campus rush begins, updates appear here live.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n, idx) => {
            const Icon = getIcon(n.category);
            return (
              <motion.div
                key={n.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(0.18, idx * 0.03) }}
                onClick={() => {
                  if (!n.is_read) void markNotificationRead(n.id);
                }}
                className={`b2b-card p-4 flex items-start justify-between gap-3 cursor-pointer transition ${
                  !n.is_read ? "border-l-4 border-l-[#ff5a1f] bg-orange-50/40" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl shrink-0 flex items-center justify-center ${
                      !n.is_read ? "bg-[#160b3b] text-[#b6f542]" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-[#160b3b]">{n.title}</h3>
                      {!n.is_read && (
                        <span className="px-2 py-0.5 rounded-full bg-[#ff5a1f] text-white text-[9.5px] font-black">
                          NEW
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 font-medium leading-relaxed">{n.body}</p>
                    <div className="text-[11px] text-slate-400 font-semibold">
                      {new Date(n.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </div>
                  </div>
                </div>

                <Link
                  href={getHref(n.category)}
                  className="shrink-0 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-[#160b3b] hover:text-[#b6f542] text-[11px] font-extrabold text-[#160b3b] transition"
                >
                  Open
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
