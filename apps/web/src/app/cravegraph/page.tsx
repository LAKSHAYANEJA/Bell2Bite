"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { BarChart3, Lock, ShieldCheck, TrendingUp } from "lucide-react";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function CraveGraphPage() {
  const { craveGraph, profile } = useBell2Bite();
  const [selectedBand, setSelectedBand] = useState<string>("ALL");
  const [hoveredCuisine, setHoveredCuisine] = useState<string | null>(null);

  const filteredBudgets =
    selectedBand === "ALL"
      ? craveGraph.budget_bands
      : craveGraph.budget_bands.filter((b) => b.label === selectedBand);

  return (
    <div className="space-y-6">
      <section className="b2b-canopy -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] text-white p-5 md:p-7 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[10.5px] font-black uppercase tracking-wider">
              <BarChart3 className="w-3.5 h-3.5" /> Campus Pulse
            </span>
            <h1 className="text-2xl md:text-3xl font-black mt-2 tracking-tight">
              What Campus Is Craving Right Now
            </h1>
          </div>
          <span className="px-3.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-white text-xs font-extrabold flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#b6f542]" /> {craveGraph.source_label}
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="b2b-glass-dark rounded-2xl p-3.5">
            <div className="text-slate-300">Active Period</div>
            <div className="font-extrabold text-white mt-0.5">{craveGraph.period_label}</div>
          </div>
          <div className="b2b-glass-dark rounded-2xl p-3.5">
            <div className="text-slate-300">Privacy Protection</div>
            <div className="font-extrabold text-[#b6f542] mt-0.5">{craveGraph.cohort_label}</div>
          </div>
          <div className="b2b-glass-dark rounded-2xl p-3.5">
            <div className="text-slate-300">Your Sharing Status</div>
            <div className="font-extrabold text-white mt-0.5">
              {profile.consents.cravegraph_analytics_opt_in
                ? "Contributing Anonymously"
                : "Paused (Recommendations Unaffected)"}
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-700">Price Range:</span>
        {["ALL", ...craveGraph.budget_bands.map((b) => b.label)].map((lbl) => (
          <button
            key={lbl}
            type="button"
            onClick={() => setSelectedBand(lbl)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition ${
              selectedBand === lbl
                ? "bg-[#160b3b] text-[#b6f542] border-[#160b3b]"
                : "bg-white text-slate-700 border-slate-200 hover:border-[#ff5a1f]"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="b2b-card p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-black text-[#160b3b]">Top Campus Cuisines</h2>
            <span className="text-[11px] font-bold text-[#ff5a1f]">Share of Campus Orders</span>
          </div>
          <div className="space-y-3">
            {craveGraph.top_cuisines.map((row) => {
              const active = hoveredCuisine === row.cuisine;
              return (
                <div
                  key={row.cuisine}
                  onMouseEnter={() => setHoveredCuisine(row.cuisine)}
                  onMouseLeave={() => setHoveredCuisine(null)}
                  className="space-y-1 cursor-pointer"
                >
                  <div className="flex justify-between text-xs font-bold">
                    <span className={active ? "text-[#ff5a1f]" : "text-[#160b3b]"}>{row.cuisine}</span>
                    <span className="text-[#ff5a1f]">
                      {row.share_pct}% · {row.demand_band}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${row.share_pct}%` }}
                      transition={{ duration: 0.6 }}
                      className={`h-full rounded-full ${
                        active ? "bg-[#ff3d7f]" : "bg-gradient-to-r from-[#ff5a1f] to-[#ffb800]"
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="b2b-card p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-black text-[#160b3b]">Busiest Meal Rush Hours</h2>
            <span className="text-[11px] font-bold text-violet-700">Rush Index + Avg Spend</span>
          </div>
          <div className="space-y-3">
            {craveGraph.peak_windows.map((pw) => (
              <div key={pw.time_bucket} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-[#160b3b]">{pw.time_bucket}</span>
                  <span className="text-slate-600">
                    Rush {pw.order_index}% · Avg ₹{pw.avg_budget_inr}
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pw.order_index}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full bg-gradient-to-r from-[#160b3b] to-[#7c3aed] rounded-full"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="b2b-card p-5 space-y-3">
          <h2 className="text-base font-black text-[#160b3b]">Popular Campus Spend Ranges</h2>
          <div className="grid grid-cols-2 gap-3">
            {filteredBudgets.map((b) => (
              <div key={b.label} className="p-3.5 rounded-2xl bg-[#faf7f2] border border-orange-200/70">
                <div className="text-xs font-bold text-slate-600">{b.label}</div>
                <div className="text-2xl font-black text-[#ff5a1f] mt-1">{b.pct}%</div>
              </div>
            ))}
          </div>
        </div>

        <div className="b2b-canopy text-white rounded-[2rem] p-5 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-black text-[#b6f542] uppercase">
              <Lock className="w-4 h-4" /> Student-First Privacy Promise
            </div>
            <p className="text-xs text-slate-200 leading-relaxed mt-2">{craveGraph.limitations_note}</p>
          </div>
          <div className="flex items-center justify-between pt-3 text-xs border-t border-white/15">
            <span className="text-slate-300">Individual identities never shared</span>
            <span className="font-extrabold text-[#b6f542] flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" /> Verified Safe
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
