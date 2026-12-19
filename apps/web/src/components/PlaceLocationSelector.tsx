"use client";

import React, { useRef, useState } from "react";
import { Crosshair, MapPin, Plus, Search, Sparkles, X } from "lucide-react";
import type { CampusSpot, PlaceCandidate, SelectedLocation } from "@/contracts";
import { useBell2Bite } from "@/lib/bell2bite-store";

interface PlaceLocationSelectorProps {
  selectedLocations: SelectedLocation[];
  onChangeLocations: (next: SelectedLocation[]) => void;
  onSpotsLoaded?: (spots: CampusSpot[], primaryCollegeId: string, primaryName: string) => void;
  singleMode?: boolean;
}

export function PlaceLocationSelector({
  selectedLocations,
  onChangeLocations,
  onSpotsLoaded,
  singleMode = false,
}: PlaceLocationSelectorProps) {
  const { searchPlaces, reversePlace, resolveCollege } = useBell2Bite();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchInput = (val: string) => {
    setQuery(val);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (val.trim().length < 2) {
      setResults([]);
      return;
    }
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const items = await searchPlaces(
          val.trim(),
          selectedLocations[0] ? { lat: selectedLocations[0].lat, lng: selectedLocations[0].lng } : undefined
        );
        setResults(items);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 240);
  };

  const handlePickCandidate = async (candidate: PlaceCandidate) => {
    setResults([]);
    setQuery("");
    setGpsMsg(null);
    try {
      const college = await resolveCollege(candidate);
      const nextLoc: SelectedLocation = {
        id: `loc_${college.id}`,
        label: college.name,
        college_id: college.id,
        college_name: college.name,
        lat: college.lat,
        lng: college.lng,
      };
      const nextList = singleMode
        ? [nextLoc]
        : [
            nextLoc,
            ...selectedLocations.filter((l) => l.college_id !== college.id && l.id !== nextLoc.id),
          ].slice(0, 8);
      onChangeLocations(nextList);
      onSpotsLoaded?.(college.spots ?? [], college.id, college.name);
      setGpsMsg(`Synced location: ${college.name}`);
    } catch {
      const fallbackLoc: SelectedLocation = {
        id: `loc_${candidate.lat.toFixed(4)}_${candidate.lng.toFixed(4)}`,
        label: candidate.name,
        college_id: candidate.college_id ?? null,
        college_name: candidate.name,
        lat: candidate.lat,
        lng: candidate.lng,
      };
      const nextList = singleMode ? [fallbackLoc] : [fallbackLoc, ...selectedLocations].slice(0, 8);
      onChangeLocations(nextList);
    }
  };

  const handleFirstTapGps = () => {
    setGpsMsg(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsMsg("Browser GPS unavailable here. Search any village or college name above.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const item = await reversePlace(lat, lng);
          if (item) {
            await handlePickCandidate(item);
          }
        } catch {
          setGpsMsg(`Locked GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        setGpsMsg(err.message || "Allow location access so GPS detects your campus on first tap.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const removeLoc = (id: string) => {
    onChangeLocations(selectedLocations.filter((l) => l.id !== id));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder="Search any college, campus, town or village..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 pl-10 pr-4 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
          />
        </div>
        <button
          type="button"
          onClick={handleFirstTapGps}
          disabled={locatingGps}
          className="px-4 py-2.5 rounded-2xl bg-[#160b3b] text-[#b6f542] text-xs font-black flex items-center gap-1.5 cursor-pointer hover:bg-[#231157] transition disabled:opacity-60"
        >
          <Crosshair className="w-4 h-4" />
          {locatingGps ? "Detecting..." : "1-Tap GPS"}
        </button>
      </div>

      {searching && <div className="text-[11px] font-bold text-slate-500">Searching places...</div>}

      {results.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
          {results.map((item) => (
            <button
              key={`${item.osm_place_id ?? item.college_id ?? item.name}-${item.lat}`}
              type="button"
              onClick={() => void handlePickCandidate(item)}
              className="w-full text-left px-3.5 py-2.5 hover:bg-orange-50/60 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-black text-[#160b3b] truncate">{item.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{item.place_label}</div>
              </div>
              <span className="shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 flex items-center gap-1">
                {item.source === "bell2bite_college" ? (
                  <>
                    <Sparkles className="w-3 h-3 text-[#ff5a1f]" /> {item.venues_count ?? 0} shops
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" /> Add
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      )}

      {gpsMsg && <div className="text-[11.5px] font-bold text-emerald-700">{gpsMsg}</div>}

      {selectedLocations.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedLocations.map((loc, idx) => (
            <span
              key={loc.id}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${
                idx === 0
                  ? "bg-[#160b3b] text-[#b6f542]"
                  : "bg-orange-50 text-[#ff5a1f] border border-orange-200"
              }`}
            >
              <MapPin className="w-3 h-3" />
              {loc.label}
              {(selectedLocations.length > 1 || !singleMode) && (
                <button
                  type="button"
                  onClick={() => removeLoc(loc.id)}
                  className="hover:opacity-70 cursor-pointer"
                  aria-label={`Remove ${loc.label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
