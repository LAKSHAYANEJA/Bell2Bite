"use client";

import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { CheckCircle2, Clock, GraduationCap, MapPin, ShieldCheck, Sparkles, Utensils } from "lucide-react";
import type { DietaryPreference } from "@/contracts";
import { ZONE_LABELS } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

const DIET_CHOICES: Array<{ value: DietaryPreference; label: string }> = [
  { value: "ALL", label: "Everything" },
  { value: "VEG", label: "Pure Veg" },
  { value: "VEGAN", label: "Vegan" },
  { value: "HIGH_PROTEIN", label: "High Protein" },
  { value: "JAIN", label: "Jain" },
];

const CUISINE_CHOICES = ["South Indian", "North Indian", "Bowls", "Wraps", "Salads", "Biryani", "Beverages"];
const BUDGET_CHOICES = [100, 150, 200, 300];
const BUFFER_CHOICES = [10, 15, 20, 25];

export default function OnboardingPage() {
  const router = useRouter();
  const { profile, completeOnboarding } = useBell2Bite();

  const [campusName, setCampusName] = useState(profile.campus_name || "Main University Campus");
  const [zoneId, setZoneId] = useState(profile.campus_zone_id || "central_canteen");
  const [deptBatch, setDeptBatch] = useState(profile.department_or_batch || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [dietary, setDietary] = useState<DietaryPreference>("ALL");
  const [cuisines, setCuisines] = useState<string[]>(["South Indian", "Bowls"]);
  const [budgetInr, setBudgetInr] = useState(150);
  const [safetyBuffer, setSafetyBuffer] = useState(15);
  const [mapOptIn, setMapOptIn] = useState(true);
  const [aiAssist, setAiAssist] = useState(true);
  const [trendsOptIn, setTrendsOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleCuisine = (c: string) => {
    setCuisines((prev) => (prev.includes(c) ? prev.filter((i) => i !== c) : [...prev, c]));
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await completeOnboarding({
        campus_name: campusName.trim(),
        campus_zone_id: zoneId,
        department_or_batch: deptBatch.trim() || undefined,
        phone: phone.trim() || undefined,
        budget_band_inr: budgetInr,
        dietary,
        favorite_cuisines: cuisines.length > 0 ? cuisines : ["South Indian"],
        default_safety_buffer_minutes: safetyBuffer,
        social_visibility_opt_in: mapOptIn,
        analytics_consent: trendsOptIn,
        ai_assist_consent: aiAssist,
      });
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } });
      router.replace("/");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save profile setup.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] b2b-canopy py-8 px-4 flex items-center justify-center">
      <motion.form
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleFinish}
        className="w-full max-w-2xl bg-white/95 backdrop-blur-2xl rounded-[2.2rem] p-6 md:p-8 shadow-2xl border border-white space-y-6 text-[#141a24]"
      >
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b6f542]/40 text-[#160b3b] text-[11px] font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Email Verified · Final Step
          </span>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Personalize Bell2Bite for {profile.display_name || "you"}
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Tell us your campus spot, food style, and break cushion so every dish arrives before class starts.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Section 1: Campus Identity */}
        <div className="grid sm:grid-cols-2 gap-3.5">
          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-[#ff5a1f]" /> College / Campus Name *
            </span>
            <input
              type="text"
              required
              minLength={2}
              value={campusName}
              onChange={(e) => setCampusName(e.target.value)}
              placeholder="e.g., North Campus Engineering"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#ff5a1f]" /> Usual Hangout Zone *
            </span>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
            >
              {Object.entries(ZONE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-700">Department / Year (Optional)</span>
            <input
              type="text"
              value={deptBatch}
              onChange={(e) => setDeptBatch(e.target.value)}
              placeholder="e.g., B.Tech CSE 3rd Year"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-bold text-slate-700">Mobile Number (Optional)</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXX10"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
            />
          </label>
        </div>

        {/* Section 2: Food & Timing */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#ff5a1f]" /> Dietary Preference
            </div>
            <div className="flex flex-wrap gap-2">
              {DIET_CHOICES.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDietary(d.value)}
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer transition ${
                    dietary === d.value
                      ? "bg-[#160b3b] text-[#b6f542]"
                      : "bg-slate-100 text-slate-700 hover:bg-orange-50"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">Favorite Break Cravings</div>
            <div className="flex flex-wrap gap-2">
              {CUISINE_CHOICES.map((c) => {
                const active = cuisines.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCuisine(c)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${
                      active
                        ? "bg-[#ff5a1f] text-white border-[#ff5a1f]"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">Typical Break Spend</div>
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_CHOICES.map((inr) => (
                  <button
                    key={inr}
                    type="button"
                    onClick={() => setBudgetInr(inr)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                      budgetInr === inr
                        ? "bg-[#ffb800] text-[#160b3b]"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    Under ₹{inr}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#ff5a1f]" /> Walk Cushion Before Next Class
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BUFFER_CHOICES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSafetyBuffer(m)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                      safetyBuffer === m
                        ? "bg-[#160b3b] text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {m} mins
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Comfort Toggles */}
        <div className="rounded-3xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs">
          <div className="font-black text-[#160b3b] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#ff5a1f]" /> Your Campus Privacy Choices
          </div>
          {[
            { label: "Let me host & appear on AfterClass campus map", val: mapOptIn, set: setMapOptIn },
            { label: "Enable smart natural-language food search suggestions", val: aiAssist, set: setAiAssist },
            { label: "Include anonymous break demand in Campus Pulse trends", val: trendsOptIn, set: setTrendsOptIn },
          ].map((row) => (
            <label key={row.label} className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="font-semibold text-slate-700">{row.label}</span>
              <input
                type="checkbox"
                checked={row.val}
                onChange={(e) => row.set(e.target.checked)}
                className="w-4 h-4 accent-[#ff5a1f]"
              />
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#ff5a1f] via-[#ff3d7f] to-[#7c3aed] text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {saving ? "Saving your setup..." : "Complete Setup & Start Exploring"}
        </button>
      </motion.form>
    </div>
  );
}
