"use client";

import React, { useEffect, useRef } from "react";
import type { OpenTable } from "@/contracts";
import { ZONE_COORDS } from "@/lib/core-api";

interface AfterClassMapProps {
  tables: OpenTable[];
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (lat: number, lng: number) => void;
}

export function AfterClassMap({
  tables,
  selectedTableId,
  onSelectTable,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
}: AfterClassMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);

  // Only show real hosted tables that opted into map visibility
  const visibleMapTables = tables.filter(
    (t) => !t.is_demo && t.show_on_map !== false && (t.status === "OPEN" || t.status === "FULL")
  );

  useEffect(() => {
    let disposed = false;
    (async () => {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (disposed || !containerRef.current) return;
      leafletRef.current = L;

      if (!mapRef.current) {
        const center = pickedCoords ?? ZONE_COORDS.central_canteen;
        const map = L.map(containerRef.current, {
          center: [center.lat, center.lng],
          zoom: 16,
          zoomControl: true,
        });
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 19,
        }).addTo(map);

        map.on("click", (e: any) => {
          if (pickerMode && onPickCoords) {
            onPickCoords(
              Number(e.latlng.lat.toFixed(5)),
              Number(e.latlng.lng.toFixed(5))
            );
          }
        });

        mapRef.current = map;
        layerRef.current = L.layerGroup().addTo(map);
      }

      const layer = layerRef.current;
      const map = mapRef.current;
      if (!layer || !map || !L) return;

      layer.clearLayers();

      if (pickerMode && pickedCoords) {
        const pickerIcon = L.divIcon({
          className: "b2b-map-pin",
          html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
            <span class="b2b-beacon-ring" style="position:absolute;width:36px;height:36px;border-radius:9999px;background:#ff5a1f;"></span>
            <div style="width:28px;height:28px;border-radius:9999px;background:#ff5a1f;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:12px;">★</div>
          </div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        L.marker([pickedCoords.lat, pickedCoords.lng], { icon: pickerIcon }).addTo(layer);
        map.panTo([pickedCoords.lat, pickedCoords.lng]);
        return;
      }

      const bounds: Array<[number, number]> = [];
      for (const tbl of visibleMapTables) {
        const fallback = ZONE_COORDS[tbl.area_id ?? "central_canteen"] ?? ZONE_COORDS.central_canteen;
        const lat = tbl.map_lat ?? fallback.lat;
        const lng = tbl.map_lng ?? fallback.lng;
        bounds.push([lat, lng]);

        const isSelected = tbl.id === selectedTableId;
        const bg = tbl.is_mine ? "#b6f542" : isSelected ? "#ff5a1f" : "#160b3b";
        const fg = tbl.is_mine ? "#160b3b" : "#ffffff";
        const seatsLeft = Math.max(0, tbl.max_seats - tbl.filled_seats);
        const initials = tbl.host_name.slice(0, 2).toUpperCase();

        const markerIcon = L.divIcon({
          className: "b2b-host-marker",
          html: `<div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div style="position:relative;display:flex;align-items:center;justify-content:center;">
              <span class="b2b-beacon-ring" style="position:absolute;width:38px;height:38px;border-radius:9999px;background:${bg};"></span>
              <div style="padding:5px 10px;border-radius:9999px;background:${bg};color:${fg};border:2.5px solid #ffffff;box-shadow:0 8px 20px rgba(15,10,40,0.34);font-weight:800;font-size:11px;white-space:nowrap;">
                ${initials} · ${seatsLeft} left
              </div>
            </div>
          </div>`,
          iconSize: [96, 36],
          iconAnchor: [48, 18],
        });

        const marker = L.marker([lat, lng], { icon: markerIcon }).addTo(layer);
        marker.on("click", () => onSelectTable(tbl.id));
      }

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 17 });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 16);
      }
    })();

    return () => {
      disposed = true;
    };
  }, [visibleMapTables.length, selectedTableId, pickerMode, pickedCoords?.lat, pickedCoords?.lng]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div className="relative rounded-[2rem] overflow-hidden border border-slate-900/10 shadow-lg bg-slate-100">
      <div
        ref={containerRef}
        className={pickerMode ? "h-56 w-full" : "h-[340px] md:h-[400px] w-full"}
      />
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-[400]">
        <span className="b2b-glass-dark text-white px-3.5 py-1.5 rounded-full text-[11px] font-extrabold">
          {pickerMode
            ? "Tap anywhere on map to place your meetup pin"
            : visibleMapTables.length > 0
            ? `${visibleMapTables.length} live ${visibleMapTables.length === 1 ? "host" : "hosts"} on campus`
            : "No live host tables on map yet"}
        </span>
      </div>
    </div>
  );
}
