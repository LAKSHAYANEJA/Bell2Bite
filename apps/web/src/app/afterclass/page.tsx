"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { Check, Clock, Crosshair, Lock, MapPin, Plus, ShieldAlert, Store, Users, X } from "lucide-react";
import { AfterClassMap } from "@/components/AfterClassMap";
import { ZONE_COORDS, ZONE_LABELS } from "@/lib/core-api";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function AfterClassPage() {
  const {
    profile,
    candidates,
    campusVenues,
    collegeSpots,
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
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [customNoteById, setCustomNoteById] = useState<Record<string, string>>({});

  const [title, setTitle] = useState("");
  const [mealTime, setMealTime] = useState("Today • Next Break");
  const [cuisine, setCuisine] = useState("South Indian");
  const [budget, setBudget] = useState(150);
  const [targetAudience, setTargetAudience] = useState<"students_primary" | "all_campus">(
    "students_primary"
  );
  const [selectedSpotId, setSelectedSpotId] = useState<string>(
    () => collegeSpots[0]?.id || profile.campus_zone_id || "custom"
  );
  const [customSpotName, setCustomSpotName] = useState("");
  const [partnerVenueId, setPartnerVenueId] = useState<string>("");
  const [showOnMap, setShowOnMap] = useState(true);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number }>(() => {
    const firstLoc = profile.selected_locations?.[0];
    if (firstLoc?.lat && firstLoc?.lng) {
      return { lat: firstLoc.lat, lng: firstLoc.lng };
    }
    if (collegeSpots[0]) {
      return { lat: collegeSpots[0].map_lat, lng: collegeSpots[0].map_lng };
    }
    return ZONE_COORDS.central_canteen;
  });
  const [venueNote, setVenueNote] = useState("");
  const [maxSeats, setMaxSeats] = useState(4);

  const openPartnerVenues = useMemo(
    () => campusVenues.filter((v) => v.venue.shop_status !== "permanently_closed"),
    [campusVenues]
  );

  // Strictly real users' active tables only (no demo fixtures)
  const realTables = useMemo(
    () => openTables.filter((tbl) => !tbl.is_demo && !blockedHosts.includes(tbl.host_user_id ?? "")),
    [openTables, blockedHosts]
  );

  const visibleTables = useMemo(
    () =>
      realTables.filter((tbl) => {
        if (tab === "mine" && !tbl.is_mine) return false;
        if (tab === "browse" && tbl.is_mine) return false;
        if (cuisineFilter !== "ALL" && tbl.cuisine !== cuisineFilter) return false;
        return true;
      }),
    [realTables, tab, cuisineFilter]
  );

  const selectedMapTable = realTables.find((t) => t.id === selectedTableId) ?? null;
  const myTableCount = realTables.filter((t) => t.is_mine).length;
  const browseTableCount = realTables.filter((t) => !t.is_mine).length;

  const handleSpotSelection = (val: string) => {
    setSelectedSpotId(val);
    const dynamicSpot = collegeSpots.find((s) => s.id === val);
    if (dynamicSpot) {
      setPickedCoords({ lat: dynamicSpot.map_lat, lng: dynamicSpot.map_lng });
      return;
    }
    const preset = ZONE_COORDS[val];
    if (preset) setPickedCoords(preset);
  };

  const handlePartnerVenueChange = (val: string) => {
    setPartnerVenueId(val);
    const matched = openPartnerVenues.find((item) => item.venue.id === val);
    if (matched?.venue.map_lat && matched.venue.map_lng) {
      setPickedCoords({ lat: matched.venue.map_lat, lng: matched.venue.map_lng });
    }
  };

  const handleUseMyGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback("Location permission unavailable in this browser — tap any point on the map instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickedCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setFeedback("Pinned your live location on the map!");
      },
      () => {
        setFeedback("Could not read GPS — tap anywhere on the map preview to set your table pin.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const dynamicSpot = collegeSpots.find((s) => s.id === selectedSpotId);
    const areaLabel =
      customSpotName.trim() ||
      dynamicSpot?.name ||
      ZONE_LABELS[selectedSpotId] ||
      profile.campus ||
      "Campus Spot";
    const res = await createOpenTable({
      title: title.trim(),
      meal_time_label: mealTime,
      cuisine,
      budget_band_inr: budget,
      coarse_area: areaLabel,
      area_id:
        dynamicSpot || selectedSpotId === "custom" || !ZONE_LABELS[selectedSpotId]
          ? undefined
          : selectedSpotId,
      college_id: profile.primary_college_id ?? profile.selected_locations?.[0]?.college_id ?? null,
      campus_spot_id: dynamicSpot?.id ?? null,
      custom_spot_name: customSpotName.trim() || null,
      target_audience: targetAudience,
      partner_venue_id: partnerVenueId || null,
      venue_note: venueNote.trim() || `${areaLabel} meetup counter`,
      max_seats: maxSeats,
      show_on_map: showOnMap,
      map_lat: showOnMap ? pickedCoords.lat : undefined,
      map_lng: showOnMap ? pickedCoords.lng : undefined,
    });
    setFeedback(res.message);
    if (res.ok) {
      confetti({ particleCount: 65, spread: 60, origin: { y: 0.7 } });
      setTitle("");
      setVenueNote("");
      setPartnerVenueId("");
      setShowCreate(false);
      setTab("mine");
    }
  };

  return (
    <div className="space-y-6">
      <section className="b2b-canopy -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] text-white p-5 md:p-7 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <span className="inline-flex px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[10.5px] font-black uppercase tracking-wider">
            AfterClass • Live Campus Meetup Map
          </span>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Share a Table &amp; Split Meals Between Classes
          </h1>
          <p className="text-xs text-slate-200">
            Only verified students actively hosting appear on the map · Exact spot stays private until approved
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-5 py-3 rounded-full bg-[#ff5a1f] hover:bg-orange-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg transition active:scale-95"
        >
          <Plus className="w-4 h-4" />
          {showCreate ? "Close Form" : "Host Open Table"}
        </button>
      </section>

      {feedback && (
        <div className="rounded-2xl bg-[#b6f542]/40 border border-lime-500/40 px-4 py-3 text-xs font-black text-[#160b3b] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Host Form Drawer */}
      <AnimatePresence>
        {showCreate && (
          <motion.form
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            onSubmit={handleCreate}
            className="b2b-card p-5 md:p-6 space-y-4 border-2 border-[#ff5a1f]/30"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black text-[#160b3b]">Host a Campus Meal Table</h2>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[11px] font-bold text-slate-600">
                  Who can join:
                </span>
                <select
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value as "students_primary" | "all_campus")}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold bg-slate-50"
                >
                  <option value="students_primary">Students Focused</option>
                  <option value="all_campus">All Campus (incl. Teachers)</option>
                </select>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnMap}
                    onChange={(e) => setShowOnMap(e.target.checked)}
                    className="w-4 h-4 accent-[#ff5a1f]"
                  />
                  Appear on Campus Map
                </label>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Table Headline *</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Crispy Dosa Lunch @ Student Center"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Campus Spot / Meetup Zone</span>
                {collegeSpots.length > 0 ? (
                  <select
                    value={selectedSpotId}
                    onChange={(e) => handleSpotSelection(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                  >
                    {collegeSpots.map((spot) => (
                      <option key={spot.id} value={spot.id}>
                        {spot.name} {spot.is_official ? "· Campus Official" : ""}
                      </option>
                    ))}
                    <option value="custom">Custom spot...</option>
                  </select>
                ) : (
                  <select
                    value={selectedSpotId}
                    onChange={(e) => handleSpotSelection(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                  >
                    <option value="custom">Enter custom spot below</option>
                    {Object.entries(ZONE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                )}
              </label>

              {(selectedSpotId === "custom" || collegeSpots.length === 0) && (
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Exact Campus Landmark / Spot Name</span>
                  <input
                    type="text"
                    value={customSpotName}
                    onChange={(e) => setCustomSpotName(e.target.value)}
                    placeholder="e.g., Student Center (StuC), Clock Tower"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                  />
                </label>
              )}

              {openPartnerVenues.length > 0 && (
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Reserve at Shop / Canteen (Optional)</span>
                  <select
                    value={partnerVenueId}
                    onChange={(e) => handlePartnerVenueChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                  >
                    <option value="">Self-hosted open meetup (no shop reservation)</option>
                    {openPartnerVenues.map((entry) => (
                      <option key={entry.venue.id} value={entry.venue.id}>
                        {entry.venue.name} ({entry.venue.venue_type.replace("_", " ")})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Food Style</span>
                <select
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                >
                  {["South Indian", "North Indian", "Bowls", "Wraps", "Salads", "Biryani"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Budget / Person (₹)</span>
                <input
                  type="number"
                  min={50}
                  max={600}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Total Seats</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">Exact Table Note (Shared only after Accept)</span>
                <input
                  type="text"
                  value={venueNote}
                  onChange={(e) => setVenueNote(e.target.value)}
                  placeholder="e.g., Green bench near Canteen Counter #2"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-semibold"
                />
              </label>
            </div>

            {showOnMap && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#160b3b]">
                    Pin your live location on the map (or tap GPS):
                  </span>
                  <button
                    type="button"
                    onClick={handleUseMyGps}
                    className="px-3.5 py-1.5 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" /> Use My Current Spot
                  </button>
                </div>
                <AfterClassMap
                  tables={[]}
                  selectedTableId={null}
                  onSelectTable={() => {}}
                  pickerMode
                  pickedCoords={pickedCoords}
                  onPickCoords={(lat, lng) => setPickedCoords({ lat, lng })}
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full sm:w-auto px-6 py-3 rounded-full bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] text-white text-xs font-black cursor-pointer shadow-md"
            >
              Publish Table &amp; Appear on Map
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Live Map Section (ONLY real active hosts & live shops) */}
      <section className="space-y-3">
        <AfterClassMap
          tables={realTables}
          venues={candidates}
          spots={collegeSpots}
          selectedTableId={selectedTableId}
          onSelectTable={(id) => setSelectedTableId(id)}
        />

        {selectedMapTable && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="b2b-glass rounded-3xl p-4 md:p-5 flex flex-wrap items-center justify-between gap-4 border-2 border-[#ff5a1f]/40"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#160b3b] text-[#b6f542] text-[10px] font-black">
                  {selectedMapTable.host_badge}
                </span>
                <span className="text-xs font-bold text-slate-600">{selectedMapTable.coarse_area}</span>
              </div>
              <h3 className="text-base font-black text-[#160b3b]">{selectedMapTable.title}</h3>
              <p className="text-xs text-slate-600 font-medium">
                {selectedMapTable.host_name} · {selectedMapTable.cuisine} · ₹{selectedMapTable.budget_band_inr} ·{" "}
                {selectedMapTable.filled_seats}/{selectedMapTable.max_seats} seats filled
              </p>
            </div>

            {!selectedMapTable.is_mine && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedMapTable.viewer_request_status ? (
                  <span className="px-4 py-2 rounded-full bg-amber-100 text-amber-900 text-xs font-black capitalize">
                    Request {selectedMapTable.viewer_request_status}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await requestJoinTable(
                        selectedMapTable.id,
                        customNoteById[selectedMapTable.id] || "Hey! Would love to join for lunch."
                      );
                      setFeedback(res.message);
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#ff5a1f] hover:bg-orange-600 text-white text-xs font-black cursor-pointer shadow"
                  >
                    Request to Join &rarr;
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </section>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("browse")}
            className={`px-4 py-2 rounded-full text-xs font-black cursor-pointer transition ${
              tab === "browse" ? "bg-[#160b3b] text-[#b6f542]" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            Live Campus Tables ({browseTableCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`px-4 py-2 rounded-full text-xs font-black cursor-pointer transition ${
              tab === "mine" ? "bg-[#160b3b] text-[#b6f542]" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            Tables I Host ({myTableCount})
          </button>
        </div>

        <select
          value={cuisineFilter}
          onChange={(e) => setCuisineFilter(e.target.value)}
          className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-bold"
        >
          <option value="ALL">All Cuisines</option>
          {["South Indian", "North Indian", "Bowls", "Wraps", "Salads", "Biryani"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Real Tables List */}
      {visibleTables.length === 0 ? (
        <div className="b2b-card p-8 text-center space-y-3">
          <Users className="w-8 h-8 text-[#ff5a1f] mx-auto" />
          <h3 className="text-base font-black text-[#160b3b]">
            {tab === "mine" ? "You haven’t hosted a table yet" : "No other live host tables right now"}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Only real students who actively click “Host Open Table” appear here and on the campus map.
            Start one anytime to invite classmates!
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {visibleTables.map((tbl) => (
            <div key={tbl.id} className="b2b-card p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-black">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#160b3b] text-[#b6f542]">
                      {tbl.host_badge}
                    </span>
                    <span className="text-[#ff5a1f]">{tbl.status}</span>
                  </div>
                  <h3 className="text-base font-black text-[#160b3b] mt-1">{tbl.title}</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Hosted by {tbl.host_name} · {tbl.cuisine} · ~₹{tbl.budget_band_inr}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-[#160b3b] text-xs font-black shrink-0">
                  {tbl.filled_seats}/{tbl.max_seats} seats
                </span>
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-600">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#ff5a1f]" /> {tbl.meal_time_label}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#ff5a1f]" /> {tbl.coarse_area}
                </span>
                {tbl.target_audience === "all_campus" && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-black">
                    Open to Teachers &amp; Staff
                  </span>
                )}
              </div>

              {tbl.partner_venue_name && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-[#160b3b] flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#ff5a1f]" /> {tbl.partner_venue_name}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        tbl.partner_ack_status === "accepted"
                          ? "bg-emerald-100 text-emerald-800"
                          : tbl.partner_ack_status === "acknowledged"
                            ? "bg-sky-100 text-sky-800"
                            : tbl.partner_ack_status === "declined"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {tbl.partner_ack_status === "pending"
                        ? "Awaiting Partner Confirmation"
                        : `Partner ${tbl.partner_ack_status}`}
                    </span>
                  </div>
                  {tbl.partner_ack_status === "declined" && tbl.partner_decline_reason && (
                    <p className="text-[11px] font-semibold text-rose-700">
                      Shop note: {tbl.partner_decline_reason}
                    </p>
                  )}
                </div>
              )}

              {tbl.venue_note ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-900">
                  Meetup Spot: {tbl.venue_note}
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" /> Exact meetup note unlocks after host accepts you
                </div>
              )}

              {tbl.is_mine ? (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#160b3b]">
                      Join Requests ({tbl.requests.length})
                    </span>
                    {tbl.status === "OPEN" && (
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await cancelMyTable(tbl.id);
                          setFeedback(r.message);
                        }}
                        className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Close Table
                      </button>
                    )}
                  </div>

                  {tbl.requests.length === 0 ? (
                    <p className="text-xs text-slate-500">Waiting for classmates to request a seat.</p>
                  ) : (
                    tbl.requests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-2xl bg-[#faf7f2] border border-slate-200 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black text-[#160b3b]">{req.requester_name}</div>
                          <div className="text-[11px] text-slate-600 truncate">{req.requester_note}</div>
                        </div>
                        {req.status === "PENDING" ? (
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await decideJoinRequest(tbl.id, req.id, "ACCEPTED");
                                if (r.ok) confetti({ particleCount: 40, spread: 55 });
                                setFeedback(r.message);
                              }}
                              className="p-2 rounded-xl bg-emerald-600 text-white cursor-pointer"
                              title="Accept"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await decideJoinRequest(tbl.id, req.id, "DECLINED");
                                setFeedback(r.message);
                              }}
                              className="p-2 rounded-xl bg-red-100 text-red-700 cursor-pointer"
                              title="Decline"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-black text-emerald-700">{req.status}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {!tbl.viewer_request_status ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customNoteById[tbl.id] ?? ""}
                        onChange={(e) =>
                          setCustomNoteById((prev) => ({ ...prev, [tbl.id]: e.target.value }))
                        }
                        placeholder="Quick note (e.g., coming from Engg block)"
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await requestJoinTable(
                            tbl.id,
                            customNoteById[tbl.id] || "Joining for this break!"
                          );
                          setFeedback(r.message);
                        }}
                        className="px-4 py-2 rounded-xl bg-[#ff5a1f] text-white text-xs font-black cursor-pointer shrink-0"
                      >
                        Request Seat
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-extrabold text-amber-700">
                      Status: {tbl.viewer_request_status}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void blockHost(tbl.host_name, tbl.host_user_id, tbl.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" /> Report or hide host
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
