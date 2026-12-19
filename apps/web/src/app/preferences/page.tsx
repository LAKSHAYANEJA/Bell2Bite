"use client";

import { useRouter } from "next/navigation";
import React, { useState } from "react";
import {
  BadgeCheck,
  Clock,
  LogOut,
  MapPin,
  Pencil,
  ShieldCheck,
  Store,
  Utensils,
  Wallet,
} from "lucide-react";
import type { DietaryPreference } from "@/contracts";
import { ZONE_LABELS } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

const DIETS: DietaryPreference[] = ["ALL", "VEG", "VEGAN", "HIGH_PROTEIN", "JAIN"];
const BUFFERS = [5, 10, 15, 20, 25];
const ALL_CUISINES = ["North Indian", "South Indian", "Bowls", "Wraps", "Salads", "Biryani", "Beverages"];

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
        checked ? "bg-[#ff5a1f]" : "bg-slate-300"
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
  const router = useRouter();
  const { profile, timetable, campusOrders, updateProfile, signOut } = useBell2Bite();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState(profile.display_name);
  const [draftZone, setDraftZone] = useState(profile.campus_zone_id ?? "central_canteen");

  const notify = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 2600);
  };

  const initials = (profile.display_name || "BB")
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
    void updateProfile({ favorite_cuisines: next });
    notify(exists ? `Removed ${cuisine}` : `Added ${cuisine} to favorites`);
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    await updateProfile({
      display_name: draftName.trim(),
      campus_zone_id: draftZone,
    });
    setEditingIdentity(false);
    notify("Profile details updated!");
  };

  return (
    <div className="space-y-6">
      <section className="b2b-canopy -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] text-white p-5 md:p-7 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#ff5a1f] to-[#ff3d7f] text-white text-xl font-black flex items-center justify-center shadow-lg border-2 border-white/25">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black">{profile.display_name}</h1>
              {profile.email_verified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#b6f542] text-[#160b3b] text-[10px] font-black">
                  <BadgeCheck className="w-3 h-3" /> Verified
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 mt-0.5 flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#b6f542]" /> {profile.campus}
              </span>
              {profile.email && <span>· {profile.email}</span>}
              {profile.department_or_batch && <span>· {profile.department_or_batch}</span>}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setDraftName(profile.display_name);
              setDraftZone(profile.campus_zone_id ?? "central_canteen");
              setEditingIdentity((v) => !v);
            }}
            className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit Info
          </button>
          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/login");
            }}
            className="px-4 py-2 rounded-full bg-white text-[#160b3b] hover:bg-[#b6f542] text-xs font-black flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </section>

      {savedBanner && (
        <div className="rounded-2xl bg-[#b6f542]/45 px-4 py-3 text-xs font-black text-[#160b3b]">
          {savedBanner}
        </div>
      )}

      {editingIdentity && (
        <form onSubmit={handleSaveIdentity} className="b2b-card p-5 grid sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">Display Name</span>
            <input
              type="text"
              required
              minLength={2}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">Usual Campus Spot</span>
            <select
              value={draftZone}
              onChange={(e) => setDraftZone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
            >
              {Object.entries(ZONE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#ff5a1f] text-white text-xs font-black cursor-pointer"
          >
            Save Changes
          </button>
        </form>
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="b2b-card p-4">
          <div className="text-xs font-bold text-slate-500">Classes Saved</div>
          <div className="text-2xl font-black text-[#160b3b] mt-1">{timetable.length} Slots</div>
        </div>
        <div className="b2b-card p-4">
          <div className="text-xs font-bold text-slate-500">Walk Cushion</div>
          <div className="text-2xl font-black text-[#ff5a1f] mt-1">{profile.safety_buffer_minutes} mins</div>
        </div>
        <div className="b2b-card p-4">
          <div className="text-xs font-bold text-slate-500">Campus Orders</div>
          <div className="text-2xl font-black text-[#160b3b] mt-1">{campusOrders.length} Total</div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="b2b-card p-5 space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-black text-[#160b3b] flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-[#ff5a1f]" /> Dietary Choice
            </div>
            <div className="flex flex-wrap gap-2">
              {DIETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    void updateProfile({ dietary: d });
                    notify(`Dietary updated to ${d}`);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                    profile.dietary === d ? "bg-[#160b3b] text-[#b6f542]" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {d.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-black text-[#160b3b] flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-[#ff5a1f]" /> Break Budget Comfort (₹{profile.budget_band_inr})
            </div>
            <input
              type="range"
              min={80}
              max={400}
              step={20}
              value={profile.budget_band_inr}
              onChange={(e) => void updateProfile({ budget_band_inr: Number(e.target.value) })}
              className="w-full accent-[#ff5a1f]"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-black text-[#160b3b] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#ff5a1f]" /> Walk Cushion Before Class
            </div>
            <div className="flex flex-wrap gap-2">
              {BUFFERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    void updateProfile({ safety_buffer_minutes: m });
                    notify(`Walk cushion updated to ${m} mins`);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                    profile.safety_buffer_minutes === m
                      ? "bg-[#ff5a1f] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {m} min
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-black text-[#160b3b]">Favorite Cuisines</div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CUISINES.map((c) => {
                const active = profile.favorite_cuisines.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCuisine(c)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                      active ? "bg-[#b6f542] text-[#160b3b] border-lime-500" : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="b2b-card p-5 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="text-xs font-black text-[#160b3b] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#ff5a1f]" /> Privacy &amp; Smart Features
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#160b3b]">AfterClass Map Visibility</div>
                <div className="text-[11px] text-slate-500">Allow hosting tables that appear on the live map</div>
              </div>
              <SwitchToggle
                checked={profile.consents.afterclass_opt_in}
                onChange={(next) => void updateProfile({ consents: { ...profile.consents, afterclass_opt_in: next } })}
                label="AfterClass Map Opt-In"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#160b3b]">Anonymous Campus Pulse</div>
                <div className="text-[11px] text-slate-500">Help shape grouped break-time trends safely</div>
              </div>
              <SwitchToggle
                checked={profile.consents.cravegraph_analytics_opt_in}
                onChange={(next) =>
                  void updateProfile({ consents: { ...profile.consents, cravegraph_analytics_opt_in: next } })
                }
                label="Campus Pulse Sharing"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#160b3b]">Smart Natural Food Search</div>
                <div className="text-[11px] text-slate-500">Let search understand phrases like &quot;quick dosa under 100&quot;</div>
              </div>
              <SwitchToggle
                checked={Boolean(profile.consents.ai_assist_consent)}
                onChange={(next) => void updateProfile({ consents: { ...profile.consents, ai_assist_consent: next } })}
                label="Smart Search"
              />
            </div>
          </div>

          <a
            href="/partner/"
            className="rounded-2xl bg-[#160b3b] text-white p-4 flex items-center justify-between gap-3 hover:opacity-95 transition"
          >
            <div className="flex items-center gap-3">
              <Store className="w-5 h-5 text-[#b6f542]" />
              <div>
                <div className="text-xs font-black">Own a Shop, Canteen or Food Booth?</div>
                <div className="text-[11px] text-slate-300">Open the Partner Store Admin Portal</div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[11px] font-black">
              Open
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
