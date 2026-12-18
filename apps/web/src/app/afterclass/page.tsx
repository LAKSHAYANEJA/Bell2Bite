"use client";

import React, { useState } from "react";
import { Check, Plus, ShieldAlert, X, Ban, MapPin, Clock, Lock } from "lucide-react";
import { ZONE_LABELS } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function AfterClassPage() {
  const {
    profile,
    openTables,
    blockedHosts,
    createOpenTable,
    requestJoinTable,
    decideJoinRequest,
    cancelMyTable,
    blockHost,
  } = useBell2Bite();

  const [tab, setTab] = useState<"browse" | "mine">("browse");
  const [cuisineFilter, setCuisineFilter] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [customNoteById, setCustomNoteById] = useState<Record<string, string>>({});

  const [title, setTitle] = useState("");
  const [mealTime, setMealTime] = useState("Today • 13:10 – 13:50 IST");
  const [cuisine, setCuisine] = useState("South Indian");
  const [budget, setBudget] = useState(150);
  const [areaId, setAreaId] = useState("south_gate");
  const [venueNote, setVenueNote] = useState("Meet at South Gate counter #2");
  const [maxSeats, setMaxSeats] = useState(4);

  const visibleTables = openTables.filter((tbl) => {
    if (blockedHosts.includes(tbl.host_user_id ?? "")) return false;
    if (tab === "mine" && !tbl.is_mine) return false;
    if (tab === "browse" && tbl.is_mine) return false;
    if (cuisineFilter !== "ALL" && tbl.cuisine !== cuisineFilter) return false;
    return true;
  });

  const myTableCount = openTables.filter((t) => t.is_mine).length;
  const browseTableCount = openTables.filter(
    (t) => !t.is_mine && !blockedHosts.includes(t.host_user_id ?? "")
  ).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const areaLabel = ZONE_LABELS[areaId] ?? "Campus Zone";
    const res = await createOpenTable({
      title: title.trim(),
      meal_time_label: mealTime,
      cuisine,
      budget_band_inr: budget,
      coarse_area: areaLabel,
      area_id: areaId,
      venue_note: venueNote.trim() || undefined,
      max_seats: maxSeats,
    });
    setFeedback(res.message);
    if (res.ok) {
      setTitle("");
      setShowCreate(false);
      setTab("mine");
    }
  };

  return (
    <div className="space-y-6">
      <section className="bezel-dark-outer -mx-4 md:mx-0">
        <div className="bezel-dark-inner !rounded-t-none !rounded-b-[2rem] md:!rounded-[2rem] text-white p-5 md:p-7 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold uppercase tracking-[0.16em] text-yellow-300">
              AFTERCLASS • Opt-In Social Dining
            </span>
            <h1 className="text-xl md:text-2xl font-black">Split Meals &amp; Delivery Fees Between Classes</h1>
            <p className="text-xs text-slate-300">
              Coarse campus zones only • Host approval required • Zero raw timetable exposure
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="px-5 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md spring-transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            {showCreate ? "Close Form" : "Host Open Table"}
          </button>
        </div>
      </section>

      {profile.role === "partner_viewer" && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs font-bold text-amber-950">
          Signed in as Partner Viewer (`Campus Dining Insights`). Open Tables are restricted to student accounts — switch to Maya K. or Arjun R. in Profile or the header menu.
        </div>
      )}

      {!profile.consents.afterclass_opt_in && profile.role !== "partner_viewer" && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs font-bold text-amber-950">
          AFTERCLASS opt-in is currently OFF in Profile. You can browse coarse tables, or turn opt-in ON to join/host.
        </div>
      )}

      {feedback && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 text-xs font-bold text-slate-900 flex justify-between items-center">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-orange-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showCreate && (
        <div className="bezel-outer">
          <form
            onSubmit={handleCreate}
            className="bezel-inner p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <div className="sm:col-span-2 lg:col-span-3">
              <h2 className="text-base font-black text-slate-900">Create New Open Table</h2>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Table Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Quick Dosa Split After Lab"
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Coarse Campus Zone</label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white"
              >
                {Object.entries(ZONE_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Gated Meetup Note (hidden until accepted)</label>
              <input
                value={venueNote}
                onChange={(e) => setVenueNote(e.target.value)}
                placeholder="e.g. Table near South Gate awning"
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Cuisine</label>
              <select
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white"
              >
                <option>South Indian</option>
                <option>North Indian</option>
                <option>Bowls</option>
                <option>Wraps</option>
                <option>Salads</option>
                <option>Biryani</option>
              </select>
            </div>
            <div className="hidden">
              <input value={mealTime} onChange={(e) => setMealTime(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Budget Band (₹)</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Max Seats</label>
              <input
                type="number"
                min={2}
                max={8}
                value={maxSeats}
                onChange={(e) => setMaxSeats(Number(e.target.value))}
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-6 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-black cursor-pointer"
              >
                Publish Table
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white border border-slate-900/10 rounded-full p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setTab("browse")}
            className={`px-4 py-1.5 rounded-full text-xs font-black spring-transition cursor-pointer ${
              tab === "browse" ? "bg-[#0b1736] text-yellow-300" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Browse Tables ({browseTableCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`px-4 py-1.5 rounded-full text-xs font-black spring-transition cursor-pointer ${
              tab === "mine" ? "bg-[#0b1736] text-yellow-300" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            My Hosted ({myTableCount})
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {["ALL", "South Indian", "Bowls", "Wraps"].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCuisineFilter(c)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer spring-transition ${
                cuisineFilter === c
                  ? "bg-orange-500 text-white border-orange-500"
                  : "bg-white text-slate-700 border-slate-900/10 hover:border-orange-400"
              }`}
            >
              {c === "ALL" ? "All Cuisines" : c}
            </button>
          ))}
        </div>
      </div>

      <section className="grid md:grid-cols-2 gap-5">
        {visibleTables.map((tbl) => {
          const viewerStatus = tbl.viewer_request_status?.toUpperCase() ?? null;
          const alreadyRequested =
            viewerStatus === "PENDING" ||
            viewerStatus === "ACCEPTED" ||
            tbl.requests.some((r) => r.requester_name === profile.display_name);
          const seatsLeft = Math.max(0, tbl.max_seats - tbl.filled_seats);
          const hostInitial = tbl.host_name.slice(0, 2).toUpperCase();

          return (
            <article key={tbl.id} className="bezel-outer">
              <div className="bezel-inner p-5 h-full flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#0b1736] text-yellow-300 font-black text-xs flex items-center justify-center shrink-0">
                        {hostInitial}
                      </div>
                      <div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            tbl.status === "OPEN"
                              ? "bg-amber-100 text-orange-900"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {tbl.status} • {seatsLeft} seats left
                        </span>
                        <h3 className="text-base font-black text-slate-900 mt-1">{tbl.title}</h3>
                        <div className="text-xs text-slate-500 font-medium">
                          {tbl.host_name} ({tbl.host_badge})
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-slate-900">~₹{tbl.budget_band_inr}</div>
                      <div className="text-[11px] font-bold text-blue-700">{tbl.cuisine}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-[#fdfbf7] px-3.5 py-2.5 rounded-2xl border border-slate-900/[0.06] text-xs">
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: tbl.max_seats }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-3 h-3 rounded-full ${
                            i < tbl.filled_seats ? "bg-orange-500" : "bg-slate-200"
                          }`}
                        />
                      ))}
                      <span className="ml-1.5 font-bold text-slate-700">
                        {tbl.filled_seats}/{tbl.max_seats} seated
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-blue-600" /> {tbl.coarse_area}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 flex items-center gap-1.5 font-semibold px-1">
                    <Clock className="w-3.5 h-3.5 text-orange-500" /> {tbl.meal_time_label}
                  </div>

                  {tbl.venue_note ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-950 font-semibold flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-black">Verified Meetup Spot:</strong> {tbl.venue_note}
                      </span>
                    </div>
                  ) : !tbl.is_mine ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>Exact venue note stays hidden until host accepts your request.</span>
                    </div>
                  ) : null}

                  {!tbl.is_mine && tbl.status === "OPEN" && !alreadyRequested && (
                    <input
                      value={customNoteById[tbl.id] ?? ""}
                      onChange={(e) => setCustomNoteById((prev) => ({ ...prev, [tbl.id]: e.target.value }))}
                      placeholder="Optional note for host (e.g. free after Block 2)..."
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-orange-500"
                    />
                  )}

                  {tbl.is_mine && (
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <div className="text-xs font-extrabold text-slate-900">
                        Incoming Join Requests ({tbl.requests.length})
                      </div>
                      {tbl.requests.length === 0 ? (
                        <div className="text-xs text-slate-500">No join requests yet.</div>
                      ) : (
                        tbl.requests.map((req) => (
                          <div
                            key={req.id}
                            className="bg-[#fdfbf7] border border-slate-200 rounded-2xl p-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-slate-900">{req.requester_name}</div>
                              <div className="text-[11px] text-slate-500">{req.requester_note}</div>
                            </div>
                            {req.status === "PENDING" ? (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await decideJoinRequest(tbl.id, req.id, "ACCEPTED");
                                    setFeedback(res.message);
                                  }}
                                  className="px-3 py-1 rounded-full bg-orange-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" /> Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await decideJoinRequest(tbl.id, req.id, "DECLINED");
                                    setFeedback(res.message);
                                  }}
                                  className="px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <X className="w-3 h-3" /> Decline
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                                  req.status === "ACCEPTED"
                                    ? "bg-amber-100 text-orange-900"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {req.status}
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  {tbl.is_mine ? (
                    <button
                      type="button"
                      disabled={tbl.status === "CANCELLED"}
                      onClick={async () => {
                        const res = await cancelMyTable(tbl.id);
                        setFeedback(res.message);
                      }}
                      className="px-4 py-1.5 rounded-full bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {tbl.status === "CANCELLED" ? "Table Cancelled" : "Cancel Table"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={tbl.status !== "OPEN" || alreadyRequested}
                      onClick={async () => {
                        const res = await requestJoinTable(
                          tbl.id,
                          customNoteById[tbl.id]?.trim() || "Free between lectures, let's split!"
                        );
                        setFeedback(res.message);
                      }}
                      className="px-5 py-2 rounded-full bg-orange-500 hover:bg-orange-600 disabled:opacity-45 text-white text-xs font-black cursor-pointer spring-transition"
                    >
                      {viewerStatus === "ACCEPTED"
                        ? "Joined ✓"
                        : alreadyRequested
                        ? "Request Pending"
                        : tbl.status === "OPEN"
                        ? "Request Seat"
                        : "Full"}
                    </button>
                  )}

                  {!tbl.is_mine && (
                    <button
                      type="button"
                      onClick={async () => {
                        await blockHost(tbl.host_name, tbl.host_user_id, tbl.id);
                        setFeedback(`Blocked & reported ${tbl.host_name}. Future tables hidden server-side.`);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-orange-600 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" /> Report / Block
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <div className="bg-[#0b1736] text-slate-200 rounded-2xl p-4 text-xs flex items-center gap-2 border border-white/10">
        <ShieldAlert className="w-4 h-4 text-yellow-300 shrink-0" />
        Privacy Guarantee: Host identity is limited to display name &amp; cohort badge. Raw timetables are never shared.
      </div>
    </div>
  );
}
