"use client";

import Link from "next/link";
import React, { useState } from "react";
import {
  BadgeCheck,
  BarChart3,
  CalendarClock,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import type { DemoAccountKey, DietaryPreference } from "@contracts/index";
import { ZONE_LABELS } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

const DIETS: DietaryPreference[] = ["ALL", "VEG", "VEGAN", "HIGH_PROTEIN", "JAIN"];
const BUFFERS = [5, 10, 15, 20];
const ALL_CUISINES = ["North Indian", "South Indian", "Bowls", "Wraps", "Salads", "Biryani"];
const PERSONAS: Array<{ key: DemoAccountKey; label: string; sub: string }> = [
  { key: "maya", label: "Maya K.", sub: "Student Host" },
  { key: "arjun", label: "Arjun R.", sub: "Student Guest" },
  { key: "rohan", label: "Rohan S.", sub: "Opt-Out Privacy" },
  { key: "canteen_partner", label: "Dining Insights", sub: "Partner Viewer" },
];

function SwitchToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
        checked ? "bg-orange-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function PreferencesPage() {
  const {
    profile,
    timetable,
    openTables,
    updateProfile,
    resetDemoState,
    activePersona,
    switchDemoAccount,
    coreSyncStatus,
  } = useBell2Bite();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState(profile.display_name);
  const [draftZone, setDraftZone] = useState(profile.campus_zone_id ?? "north_quad");

  const notify = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 2600);
  };

  const initials = profile.display_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const toggleCuisine = (cuisine: string) => {
    const exists = profile.favorite_cuisines.includes(cuisine);
    const next = exists
      ? profile.favorite_cuisines.filter((c) => c !== cuisine)
      : [...profile.favorite_cuisines, cuisine];
    updateProfile({ favorite_cuisines: next });
    notify(exists ? `Removed ${cuisine}` : `Added ${cuisine} to favorites`);
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    await updateProfile({
      display_name: draftName.trim(),
      campus_zone_id: draftZone,
      campus: ZONE_LABELS[draftZone] ?? profile.campus,
    });
    setEditingIdentity(false);
    notify("Student profile saved to shared Core API");
  };

  const activeMyTables = openTables.filter((t) => t.is_mine && t.status !== "CANCELLED").length;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section className="bezel-dark-outer -mx-4 md:mx-0">
        <div className="bezel-dark-inner !rounded-t-none !rounded-b-[2rem] md:!rounded-[2rem] text-white overflow-hidden">
          <div className="p-5 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-yellow-400 text-slate-950 font-black text-xl flex items-center justify-center shrink-0 shadow-md">
                {initials}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-xl font-black tracking-tight">{profile.display_name}</h1>
                  <BadgeCheck className="w-4 h-4 text-yellow-400 shrink-0" />
                </div>
                <div className="text-xs text-slate-200 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>{profile.campus}</span>
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-yellow-300 text-[10px] font-extrabold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" /> Bell-Synced Campus Member
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftName(profile.display_name);
                setDraftZone(profile.campus_zone_id ?? "north_quad");
                setEditingIdentity((v) => !v);
              }}
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3 text-yellow-400" />
              {editingIdentity ? "Cancel" : "Edit"}
            </button>
          </div>

          {editingIdentity && (
            <form
              onSubmit={handleSaveIdentity}
              className="px-5 pb-4 pt-2 border-t border-white/10 grid sm:grid-cols-2 gap-2.5"
            >
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Display name"
                className="bg-black/30 border border-white/15 focus:border-orange-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
              <div className="flex gap-2">
                <select
                  value={draftZone}
                  onChange={(e) => setDraftZone(e.target.value)}
                  className="flex-1 bg-black/50 border border-white/15 focus:border-orange-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {Object.entries(ZONE_LABELS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-orange-500 text-white text-xs font-black cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="bg-black/25 border-t border-white/10 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
            <span>
              Active Cap: <strong className="text-white">₹{profile.budget_band_inr}/meal</strong> •{" "}
              <strong className="text-yellow-300">{profile.dietary}</strong>
            </span>
            <span>
              Walk Buffer: <strong className="text-white">{profile.safety_buffer_minutes} mins</strong>
            </span>
          </div>
        </div>
      </section>

      {savedBanner && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-2.5 text-xs font-bold">
          {savedBanner}
        </div>
      )}

      <section className="bezel-outer">
        <div className="bezel-inner p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Switch Demo Account (Shared with Android APK)
            </h2>
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                coreSyncStatus === "live"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {coreSyncStatus === "live" ? "Live Core API" : coreSyncStatus}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PERSONAS.map((p) => {
              const active = activePersona === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={async () => {
                    await switchDemoAccount(p.key);
                    notify(`Switched session to ${p.label} via Core API`);
                  }}
                  className={`p-2.5 rounded-2xl border text-left cursor-pointer spring-transition ${
                    active
                      ? "bg-[#0b132b] text-white border-[#0b132b]"
                      : "bg-[#fdfbf7] text-slate-800 border-slate-200 hover:border-orange-400"
                  }`}
                >
                  <div className="text-xs font-black">{p.label}</div>
                  <div className={`text-[10px] ${active ? "text-yellow-300" : "text-slate-500"}`}>
                    {p.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-3">
        <Link href="/" className="bezel-outer">
          <div className="bezel-inner p-3.5 h-full flex flex-col justify-between">
            <CalendarClock className="w-5 h-5 text-orange-500" />
            <div className="mt-2.5">
              <div className="text-xs font-black text-slate-900">Timetable</div>
              <div className="text-[11px] text-slate-500 font-semibold">{timetable.length} classes</div>
            </div>
          </div>
        </Link>
        <Link href="/afterclass" className="bezel-outer">
          <div className="bezel-inner p-3.5 h-full flex flex-col justify-between">
            <Users className="w-5 h-5 text-blue-600" />
            <div className="mt-2.5">
              <div className="text-xs font-black text-slate-900">My Tables</div>
              <div className="text-[11px] text-slate-500 font-semibold">{activeMyTables} active</div>
            </div>
          </div>
        </Link>
        <Link href="/cravegraph" className="bezel-outer">
          <div className="bezel-inner p-3.5 h-full flex flex-col justify-between">
            <BarChart3 className="w-5 h-5 text-orange-500" />
            <div className="mt-2.5">
              <div className="text-xs font-black text-slate-900">CraveGraph</div>
              <div className="text-[11px] text-slate-500 font-semibold">Campus trends</div>
            </div>
          </div>
        </Link>
      </section>

      <section className="bezel-outer">
        <div className="bezel-inner divide-y divide-slate-100 overflow-hidden">
          <div className="px-5 py-3.5 bg-[#fdfbf7]">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Food &amp; Schedule Preferences
            </h2>
          </div>

          <div className="p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Utensils className="w-4 h-4 text-orange-500" />
              Dietary Mode
            </div>
            <div className="flex flex-wrap gap-2">
              {DIETS.map((diet) => (
                <button
                  key={diet}
                  type="button"
                  onClick={() => {
                    updateProfile({ dietary: diet });
                    notify(`Dietary mode set to ${diet}`);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border spring-transition cursor-pointer ${
                    profile.dietary === diet
                      ? "bg-[#0b1736] text-yellow-300 border-[#0b1736]"
                      : "bg-[#fdfbf7] text-slate-700 border-slate-200 hover:border-orange-400"
                  }`}
                >
                  {diet}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-slate-900">Favorite Cuisines</div>
              <span className="text-[11px] font-semibold text-slate-500">Boosts match score</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_CUISINES.map((c) => {
                const selected = profile.favorite_cuisines.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCuisine(c)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border spring-transition cursor-pointer ${
                      selected
                        ? "bg-orange-500 text-white border-orange-500"
                        : "bg-white text-slate-700 border-slate-200 hover:border-orange-400"
                    }`}
                  >
                    {c} {selected ? "✓" : "+"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 grid sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-extrabold text-slate-900">
                <span className="flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-orange-500" /> Default Budget Cap
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-orange-900 text-xs font-black">
                  ₹{profile.budget_band_inr}
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={350}
                step={10}
                value={profile.budget_band_inr}
                onChange={(e) => updateProfile({ budget_band_inr: Number(e.target.value) })}
                className="w-full accent-orange-500 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Clock className="w-4 h-4 text-blue-600" /> Walk Safety Buffer
              </div>
              <div className="flex gap-2">
                {BUFFERS.map((buf) => (
                  <button
                    key={buf}
                    type="button"
                    onClick={() => {
                      updateProfile({ safety_buffer_minutes: buf });
                      notify(`Safety buffer set to ${buf} min`);
                    }}
                    className={`flex-1 py-1.5 rounded-full text-xs font-bold border spring-transition cursor-pointer ${
                      profile.safety_buffer_minutes === buf
                        ? "bg-orange-500 text-white border-orange-500"
                        : "bg-[#fdfbf7] text-slate-700 border-slate-200"
                    }`}
                  >
                    {buf}m
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bezel-outer">
        <div className="bezel-inner divide-y divide-slate-100 overflow-hidden">
          <div className="px-5 py-3.5 bg-[#fdfbf7] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Privacy &amp; Purpose-Specific Consents
            </h2>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-extrabold text-slate-900">AFTERCLASS Social Dining Opt-In</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Share coarse campus zone only when joining or hosting Open Tables.
              </div>
            </div>
            <SwitchToggle
              label="AFTERCLASS Social Dining Opt-In"
              checked={profile.consents.afterclass_opt_in}
              onChange={(next) => {
                updateProfile({ consents: { ...profile.consents, afterclass_opt_in: next } });
                notify(`AFTERCLASS opt-in turned ${next ? "ON" : "OFF"}`);
              }}
            />
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-extrabold text-slate-900">CRAVEGRAPH Demand Insights</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Anonymous cohort trends (&lt;10 suppressed; core discovery works even if OFF).
              </div>
            </div>
            <SwitchToggle
              label="CRAVEGRAPH Demand Insights"
              checked={profile.consents.cravegraph_analytics_opt_in}
              onChange={(next) => {
                void updateProfile({ consents: { ...profile.consents, cravegraph_analytics_opt_in: next } });
                notify(`CRAVEGRAPH insights turned ${next ? "ON" : "OFF"}`);
              }}
            />
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-extrabold text-slate-900">AI Assist Search Filter Parser</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Allow FastAPI natural-language filter parsing (`POST /v1/assistant/interpret`); never modifies timetables or orders.
              </div>
            </div>
            <SwitchToggle
              label="AI Assist Search Filter Parser"
              checked={Boolean(profile.consents.ai_assist_consent)}
              onChange={(next) => {
                void updateProfile({ consents: { ...profile.consents, ai_assist_consent: next } });
                notify(`AI Assist consent turned ${next ? "ON" : "OFF"}`);
              }}
            />
          </div>
        </div>
      </section>

      <section className="bezel-outer">
        <button
          type="button"
          onClick={() => {
            resetDemoState();
            notify("Demo fixtures & timetable reset to seed defaults");
          }}
          className="bezel-inner w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#fdfbf7] spring-transition cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#0b1736] text-yellow-300 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">Reload Default Persona (Maya K.)</div>
              <div className="text-xs text-slate-500">Re-authenticate as Maya K. and refresh live state from Core API</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </section>
    </div>
  );
}
