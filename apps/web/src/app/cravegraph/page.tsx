"use client";

import React, { useState } from "react";
import { BarChart3, Lock, ShieldCheck } from "lucide-react";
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
      <section className="bezel-dark-outer -mx-4 md:mx-0">
        <div className="bezel-dark-inner !rounded-t-none !rounded-b-[2rem] md:!rounded-[2rem] text-white p-5 md:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold uppercase tracking-[0.16em] text-yellow-300">
                <BarChart3 className="w-3.5 h-3.5" /> CRAVEGRAPH • Campus Demand Intelligence
              </span>
              <h1 className="text-xl md:text-2xl font-black mt-2">Aggregated Meal Windows &amp; Cuisine Demand</h1>
            </div>
            <span className="px-3.5 py-1 rounded-full bg-orange-500/20 border border-orange-400/45 text-amber-200 text-[11px] font-extrabold">
              {craveGraph.is_synthetic_fixture ? "Labelled Synthetic Fixture" : "Live Aggregate"}
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-black/25 border border-white/10 rounded-2xl p-3.5">
              <div className="text-slate-300">Reporting Period</div>
              <div className="font-bold text-white mt-0.5">{craveGraph.period_label}</div>
            </div>
            <div className="bg-black/25 border border-white/10 rounded-2xl p-3.5">
              <div className="text-slate-300">Cohort &amp; Suppression</div>
              <div className="font-bold text-yellow-300 mt-0.5">{craveGraph.cohort_label}</div>
            </div>
            <div className="bg-black/25 border border-white/10 rounded-2xl p-3.5">
              <div className="text-slate-300">Your Consent Status</div>
              <div className="font-bold text-white mt-0.5">
                {profile.consents.cravegraph_analytics_opt_in ? "Opted In (Anonymous)" : "Opted Out (Core Unaffected)"}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-slate-700">Budget Band:</span>
        {["ALL", ...craveGraph.budget_bands.map((b) => b.label)].map((lbl) => (
          <button
            key={lbl}
            type="button"
            onClick={() => setSelectedBand(lbl)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer spring-transition ${
              selectedBand === lbl
                ? "bg-[#0b1736] text-yellow-300 border-[#0b1736]"
                : "bg-white text-slate-700 border-slate-900/10 hover:border-orange-400"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="bezel-outer">
          <div className="bezel-inner p-5 space-y-4 h-full">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-black text-slate-900">Cuisine Demand Share (%)</h2>
              <span className="text-[11px] font-bold text-orange-600">% of Cohort Intent</span>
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
                      <span className={active ? "text-orange-600" : "text-slate-900"}>{row.cuisine}</span>
                      <span className="text-orange-600">
                        {row.share_pct}% ({row.demand_band})
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full spring-transition ${
                          active ? "bg-orange-600" : "bg-gradient-to-r from-orange-500 to-yellow-400"
                        }`}
                        style={{ width: `${row.share_pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-5 space-y-4 h-full">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-black text-slate-900">Peak Campus Meal Windows</h2>
              <span className="text-[11px] font-bold text-blue-700">Index (0–100) + Avg Spend</span>
            </div>
            <div className="space-y-3">
              {craveGraph.peak_windows.map((pw) => (
                <div key={pw.time_bucket} className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-900">{pw.time_bucket} IST</span>
                    <span className="text-slate-600">
                      Demand {pw.order_index}/100 • Avg ₹{pw.avg_budget_inr}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563eb] rounded-full spring-transition"
                      style={{ width: `${pw.order_index}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="bezel-outer">
          <div className="bezel-inner p-5 space-y-3 h-full">
            <h2 className="text-base font-black text-slate-900">Student Budget Distribution (%)</h2>
            <div className="grid grid-cols-2 gap-3">
              {filteredBudgets.map((b) => (
                <div key={b.label} className="p-3.5 rounded-2xl bg-[#fdfbf7] border border-amber-300/50">
                  <div className="text-xs font-bold text-slate-600">{b.label}</div>
                  <div className="text-2xl font-black text-orange-600 mt-1">{b.pct}%</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bezel-dark-outer">
          <div className="bezel-dark-inner text-white p-5 space-y-2.5 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-black text-yellow-300 uppercase">
                <Lock className="w-4 h-4" /> Minimum Cohort Privacy Guardrail
              </div>
              <p className="text-xs text-slate-200 leading-relaxed mt-2">{craveGraph.limitations_note}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs border-t border-white/10">
              <span className="text-slate-300">Source: {craveGraph.source_label}</span>
              <span className="font-extrabold text-yellow-300 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                {craveGraph.suppressed_cohorts_count} cohorts suppressed (&lt;{craveGraph.min_cohort_threshold})
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
