"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import {
  BadgeCheck,
  Clock,
  ExternalLink,
  Link2,
  LogOut,
  MapPin,
  Pencil,
  ShieldCheck,
  Store,
  Trash2,
  Unlink,
  Utensils,
  Wallet,
} from "lucide-react";
import type { CampusPersona, CampusSpot, DietaryPreference, SelectedLocation } from "@/contracts";
import { PlaceLocationSelector } from "@/components/PlaceLocationSelector";
import { useBell2Bite } from "@/lib/bell2bite-store";

const DIETS: DietaryPreference[] = ["ALL", "VEG", "VEGAN", "HIGH_PROTEIN", "JAIN"];
const BUFFERS = [5, 10, 15, 20, 25];
const ALL_CUISINES = ["North Indian", "South Indian", "Bowls", "Wraps", "Salads", "Biryani", "Beverages"];
const PERSONAS: Array<{ value: CampusPersona; label: string }> = [
  { value: "student", label: "Student" },
  { value: "teacher", label: "Teacher / Faculty" },
  { value: "staff", label: "College Staff" },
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
  const {
    profile,
    timetable,
    campusOrders,
    collegeSpots,
    swiggyStatus,
    refreshSwiggyStatus,
    startSwiggyConnect,
    disconnectSwiggy,
    deleteMyAccount,
    updateProfile,
    signOut,
  } = useBell2Bite();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [swiggyBusy, setSwiggyBusy] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState(profile.display_name);
  const [draftZone, setDraftZone] = useState(profile.campus_zone_id ?? "Main Campus");
  const [draftPersona, setDraftPersona] = useState<CampusPersona>(profile.campus_persona ?? "student");
  const [draftLocations, setDraftLocations] = useState<SelectedLocation[]>(profile.selected_locations ?? []);
  const [draftSpots, setDraftSpots] = useState<CampusSpot[]>(collegeSpots);

  const notify = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 2600);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const swiggyFlag = params.get("swiggy");
    if (swiggyFlag === "connected") {
      setSavedBanner("Swiggy account linked! Live nearby picks will now join your campus search.");
      void refreshSwiggyStatus();
    } else if (swiggyFlag === "error") {
      setSavedBanner("Could not complete Swiggy sign-in. Please try again.");
    }
  }, [refreshSwiggyStatus]);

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
      campus_zone_id: draftZone.trim() || "Main Campus",
      campus_persona: draftPersona,
      selected_locations: draftLocations,
      primary_college_id: draftLocations[0]?.college_id ?? profile.primary_college_id ?? null,
      campus_name: draftLocations[0]?.college_name ?? draftLocations[0]?.label ?? profile.campus,
    });
    setEditingIdentity(false);
    notify("Profile & campus locations updated!");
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
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[#b6f542] text-[10px] font-black uppercase">
                {profile.campus_persona === "teacher"
                  ? "Teacher / Faculty"
                  : profile.campus_persona === "staff"
                    ? "College Staff"
                    : "Student"}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#b6f542]" /> {profile.campus}
              </span>
              {profile.selected_locations && profile.selected_locations.length > 1 && (
                <span>+{profile.selected_locations.length - 1} more area(s)</span>
              )}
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
              setDraftZone(profile.campus_zone_id ?? "Main Campus");
              setDraftPersona(profile.campus_persona ?? "student");
              setDraftLocations(profile.selected_locations ?? []);
              setDraftSpots(collegeSpots);
              setEditingIdentity((v) => !v);
            }}
            className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit Info &amp; Locations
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
        <form onSubmit={handleSaveIdentity} className="b2b-card p-5 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 items-end">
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
              <span className="font-bold text-slate-700">Role on Campus</span>
              <select
                value={draftPersona}
                onChange={(e) => setDraftPersona(e.target.value as CampusPersona)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
              >
                {PERSONAS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">Usual Campus Spot</span>
              {draftSpots.length > 0 ? (
                <select
                  value={draftZone}
                  onChange={(e) => setDraftZone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                >
                  {draftSpots.map((spot) => (
                    <option key={spot.id} value={spot.name}>
                      {spot.name}
                    </option>
                  ))}
                  {!draftSpots.some((s) => s.name === draftZone) && draftZone && (
                    <option value={draftZone}>{draftZone}</option>
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  value={draftZone}
                  onChange={(e) => setDraftZone(e.target.value)}
                  placeholder="e.g., Main Gate, Student Center"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                />
              )}
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 block">
              Selected Campus / Village Locations (Shops sync from all pinned spots)
            </span>
            <PlaceLocationSelector
              selectedLocations={draftLocations}
              onChangeLocations={(next) => setDraftLocations(next)}
              onSpotsLoaded={(spots) => {
                setDraftSpots(spots);
                if (spots[0] && !draftZone) setDraftZone(spots[0].name);
              }}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#ff5a1f] text-white text-xs font-black cursor-pointer"
            >
              Save Changes &amp; Sync Locations
            </button>
          </div>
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
                <div className="text-[11px] text-slate-300">Open the Partner &amp; University Admin Portal</div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[11px] font-black">
              Open
            </span>
          </a>

          <div
            id="swiggy"
            className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-[#160b3b] flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#ff5a1f]" /> Swiggy Live Food Discovery
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {swiggyStatus?.connected
                    ? "Your Swiggy account is linked for live nearby kitchen picks & arrival times."
                    : "Link your Swiggy account once to include live off-campus delivery options during breaks."}
                </div>
              </div>
              {swiggyStatus?.connected ? (
                <button
                  type="button"
                  disabled={swiggyBusy}
                  onClick={async () => {
                    setSwiggyBusy(true);
                    await disconnectSwiggy();
                    setSwiggyBusy(false);
                    notify("Swiggy account disconnected.");
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-full border border-slate-300 bg-white text-slate-700 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer hover:bg-slate-50"
                >
                  <Unlink className="w-3.5 h-3.5" /> Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  disabled={swiggyBusy}
                  onClick={async () => {
                    setSwiggyBusy(true);
                    const res = await startSwiggyConnect("/preferences?swiggy=connected");
                    setSwiggyBusy(false);
                    if (!res.ok && res.message) notify(res.message);
                  }}
                  className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#ff5a1f] text-white text-[11px] font-black flex items-center gap-1 cursor-pointer hover:opacity-95 shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {swiggyBusy ? "Opening..." : "Connect Swiggy"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Campus Orders Receipt History (Order #, Pickup Code, Date & Time) */}
      <section className="b2b-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-[#160b3b]">Recent Campus Orders ({campusOrders.length})</h2>
          <span className="text-[11px] font-bold text-slate-500">Auto-synced live with shops</span>
        </div>
        {campusOrders.length === 0 ? (
          <p className="text-xs text-slate-500">No break orders placed yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {campusOrders.slice(0, 8).map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#160b3b]">
                    {order.order_number || order.pickup_code} · {order.venue_name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#160b3b] text-[#b6f542] text-[10px] font-black uppercase">
                    {order.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-slate-600">
                  {order.items.map((i) => `${i.qty}× ${i.name}`).join(", ")} · ₹{order.total_inr}
                </div>
                <div className="text-[10.5px] font-medium text-slate-500 flex items-center justify-between">
                  <span>Pickup Code: {order.pickup_code}</span>
                  <span>{new Date(order.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {/* Account & Data Safety (Store Compliance) */}
      <section className="b2b-card p-5 space-y-3 border border-rose-200/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-[#160b3b]">Account &amp; Data Safety</h2>
            <p className="text-[11px] text-slate-500">
              Review our Privacy Policy or permanently delete your Bell2Bite account anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/privacy"
              className="px-3.5 py-2 rounded-full border border-slate-200 text-xs font-extrabold text-[#160b3b] hover:border-[#ff5a1f]"
            >
              Privacy Policy
            </Link>
            <button
              type="button"
              onClick={() => setShowDeleteConfirm((v) => !v)}
              className="px-3.5 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Account
            </button>
          </div>
        </div>

        {showDeleteConfirm && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 space-y-3">
            <p className="text-xs font-bold text-rose-900">
              This permanently deletes your saved timetable, preferences, notifications, campus tables, and any linked Swiggy access. Type <strong>DELETE</strong> below to confirm.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="flex-1 min-w-[180px] rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-bold"
              />
              <button
                type="button"
                disabled={deleteBusy || deleteText.trim().toUpperCase() !== "DELETE"}
                onClick={async () => {
                  setDeleteBusy(true);
                  const res = await deleteMyAccount();
                  setDeleteBusy(false);
                  if (res.ok) {
                    router.replace("/login");
                  } else if (res.message) {
                    notify(res.message);
                  }
                }}
                className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-black disabled:opacity-40 cursor-pointer"
              >
                {deleteBusy ? "Removing..." : "Confirm Permanent Delete"}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
