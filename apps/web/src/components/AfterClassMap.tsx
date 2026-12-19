"use client";

import React, { useEffect, useRef, useState } from "react";
import { Crosshair, Layers } from "lucide-react";
import type { CampusSpot, FoodCandidate, OpenTable } from "@/contracts";
import { ZONE_COORDS } from "@/lib/core-api";

interface AfterClassMapProps {
  tables: OpenTable[];
  venues?: FoodCandidate[];
  spots?: CampusSpot[];
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (lat: number, lng: number) => void;
}

export function AfterClassMap({
  tables,
  venues = [],
  spots = [],
  selectedTableId,
  onSelectTable,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
}: AfterClassMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const markersRef = useRef<import("maplibre-gl").Marker[]>([]);
  const pickerModeRef = useRef(pickerMode);
  const onPickRef = useRef(onPickCoords);
  const onSelectTableRef = useRef(onSelectTable);
  const [locating, setLocating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  pickerModeRef.current = pickerMode;
  onPickRef.current = onPickCoords;
  onSelectTableRef.current = onSelectTable;

  // Strictly real hosted open tables opted into map visibility
  const visibleMapTables = tables.filter(
    (t) => !t.is_demo && t.show_on_map !== false && (t.status === "OPEN" || t.status === "FULL")
  );

  const visibleVenues = venues.filter((v) => v.map_lat && v.map_lng && v.shop_status !== "permanently_closed");

  useEffect(() => {
    let disposed = false;
    (async () => {
      if (!containerRef.current || mapRef.current) return;
      const maplibre = (await import("maplibre-gl")).default;
      await import("maplibre-gl/dist/maplibre-gl.css");
      if (disposed || !containerRef.current) return;

      const start = pickedCoords ?? visibleMapTables[0]
        ? {
            lat: pickedCoords?.lat ?? visibleMapTables[0]?.map_lat ?? ZONE_COORDS.central_canteen.lat,
            lng: pickedCoords?.lng ?? visibleMapTables[0]?.map_lng ?? ZONE_COORDS.central_canteen.lng,
          }
        : ZONE_COORDS.central_canteen;

      const map = new maplibre.Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [start.lng, start.lat],
        zoom: 15.8,
        pitch: 34,
        attributionControl: false,
      });

      map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "top-right");

      map.on("click", (e) => {
        if (pickerModeRef.current && onPickRef.current) {
          onPickRef.current(
            Number(e.lngLat.lat.toFixed(6)),
            Number(e.lngLat.lng.toFixed(6))
          );
        }
      });

      mapRef.current = map;
    })();

    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const map = mapRef.current;
      if (!map) return;
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled) return;

      for (const m of markersRef.current) m.remove();
      markersRef.current = [];

      if (pickerMode && pickedCoords) {
        const el = document.createElement("div");
        el.innerHTML = `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
          <span class="b2b-beacon-ring" style="position:absolute;width:36px;height:36px;border-radius:9999px;background:#ff5a1f;"></span>
          <div style="width:28px;height:28px;border-radius:9999px;background:#ff5a1f;border:3px solid #fff;box-shadow:0 6px 18px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:12px;">★</div>
        </div>`;
        const pin = new maplibre.Marker({ element: el, draggable: true })
          .setLngLat([pickedCoords.lng, pickedCoords.lat])
          .addTo(map);
        pin.on("dragend", () => {
          const p = pin.getLngLat();
          onPickRef.current?.(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
        });
        markersRef.current.push(pin);
        map.flyTo({ center: [pickedCoords.lng, pickedCoords.lat], zoom: 16.2, speed: 1.4 });
        return;
      }

      const bounds = new maplibre.LngLatBounds();
      let pointsCount = 0;

      // 1. Official Campus Spots Pins (e.g. PU StuC / IITH Tower / BITS Clock Tower)
      for (const sp of spots) {
        bounds.extend([sp.map_lng, sp.map_lat]);
        pointsCount += 1;
        const el = document.createElement("div");
        el.innerHTML = `<div style="padding:3px 9px;border-radius:9999px;background:rgba(22,11,59,0.88);color:#e2e8f0;border:1.5px solid #b6f542;font-size:10px;font-weight:800;box-shadow:0 4px 12px rgba(0,0,0,.22);white-space:nowrap;">📍 ${sp.name}</div>`;
        markersRef.current.push(new maplibre.Marker({ element: el }).setLngLat([sp.map_lng, sp.map_lat]).addTo(map));
      }

      // 2. Real Live Shop / Canteen / Food Booth Coordinates
      for (const v of visibleVenues) {
        if (!v.map_lat || !v.map_lng) continue;
        bounds.extend([v.map_lng, v.map_lat]);
        pointsCount += 1;
        const el = document.createElement("div");
        const badgeBg = v.is_available ? "#16a34a" : "#ea580c";
        el.innerHTML = `<div style="padding:4px 9px;border-radius:9999px;background:${badgeBg};color:#fff;border:2px solid #fff;font-size:10.5px;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,.28);white-space:nowrap;">🍽 ${v.restaurant_name} · ₹${v.price_for_one_inr}</div>`;
        markersRef.current.push(new maplibre.Marker({ element: el }).setLngLat([v.map_lng, v.map_lat]).addTo(map));
      }

      // 3. Real Hosted AfterClass Tables
      for (const tbl of visibleMapTables) {
        const fallback = ZONE_COORDS[tbl.area_id ?? "central_canteen"] ?? ZONE_COORDS.central_canteen;
        const lat = tbl.map_lat ?? fallback.lat;
        const lng = tbl.map_lng ?? fallback.lng;
        bounds.extend([lng, lat]);
        pointsCount += 1;

        const isSelected = tbl.id === selectedTableId;
        const bg = tbl.is_mine ? "#b6f542" : isSelected ? "#ff5a1f" : "#160b3b";
        const fg = tbl.is_mine ? "#160b3b" : "#ffffff";
        const seatsLeft = Math.max(0, tbl.max_seats - tbl.filled_seats);
        const initials = tbl.host_name.slice(0, 2).toUpperCase();

        const el = document.createElement("button");
        el.type = "button";
        el.style.cursor = "pointer";
        el.innerHTML = `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
          <span class="b2b-beacon-ring" style="position:absolute;width:38px;height:38px;border-radius:9999px;background:${bg};"></span>
          <div style="padding:5px 10px;border-radius:9999px;background:${bg};color:${fg};border:2.5px solid #ffffff;box-shadow:0 8px 20px rgba(15,10,40,0.34);font-weight:800;font-size:11px;white-space:nowrap;">
            ${initials} · ${seatsLeft} left
          </div>
        </div>`;
        el.onclick = () => onSelectTableRef.current(tbl.id);
        markersRef.current.push(new maplibre.Marker({ element: el }).setLngLat([lng, lat]).addTo(map));
      }

      if (pointsCount > 1) {
        map.fitBounds(bounds, { padding: 52, maxZoom: 17, duration: 600 });
      } else if (pointsCount === 1) {
        const c = bounds.getCenter();
        map.flyTo({ center: [c.lng, c.lat], zoom: 16.2, speed: 1.4 });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    visibleMapTables.length,
    visibleVenues.length,
    spots.length,
    selectedTableId,
    pickerMode,
    pickedCoords?.lat,
    pickedCoords?.lng,
  ]);

  useEffect(() => {
    return () => {
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const handleFirstTapGps = () => {
    setGpsStatus(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("GPS unavailable — tap map directly.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocating(false);
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 16.5, speed: 1.6 });
        if (pickerModeRef.current && onPickRef.current) {
          onPickRef.current(lat, lng);
        }
        setGpsStatus("GPS pinned!");
      },
      () => {
        setLocating(false);
        setGpsStatus("Allow location permission to center on first tap.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  return (
    <div className="relative rounded-[2rem] overflow-hidden border border-slate-900/10 shadow-xl bg-slate-100">
      <div
        ref={containerRef}
        className={pickerMode ? "h-64 w-full" : "h-[360px] md:h-[430px] w-full"}
      />
      <div className="pointer-events-none absolute top-3 left-3 right-14 flex flex-wrap items-center justify-between gap-2 z-10">
        <span className="b2b-glass-dark text-white px-3.5 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[#b6f542]" />
          {pickerMode
            ? "Single tap anywhere on map or press 1-Tap GPS"
            : `${visibleMapTables.length} hosts · ${visibleVenues.length} shops · ${spots.length} spots`}
        </span>

        <button
          type="button"
          onClick={handleFirstTapGps}
          disabled={locating}
          className="pointer-events-auto px-3 py-1.5 rounded-full bg-[#160b3b] hover:bg-[#231157] text-[#b6f542] text-[11px] font-black shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5" />
          {locating ? "Pinning..." : "1-Tap GPS"}
        </button>
      </div>
      {gpsStatus && (
        <div className="pointer-events-none absolute bottom-3 left-3 bg-[#160b3b]/90 text-white px-3 py-1 rounded-full text-[10.5px] font-bold">
          {gpsStatus}
        </div>
      )}
    </div>
  );
}
