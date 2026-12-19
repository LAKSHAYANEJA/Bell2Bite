"use client";

import React from "react";
import { Flame, Leaf, MapPin, Salad, Soup, Utensils, UtensilsCrossed } from "lucide-react";

const PHOTO_MAP: Record<string, { src: string; badge: string; alt: string }> = {
  rest_123: {
    src: "/images/dosa.jpg",
    badge: "SOUTH GATE",
    alt: "Udupi Campus Express Dosa",
  },
  rest_456: {
    src: "/images/bowl.jpg",
    badge: "BOWL BAR",
    alt: "Quad Bowl Bar Grain Bowl",
  },
  rest_789: {
    src: "/images/biryani.jpg",
    badge: "THALI COUNTER",
    alt: "Central Thali Counter",
  },
  rest_999: {
    src: "/images/wrap.jpg",
    badge: "EXTENDED ETA",
    alt: "Slow Stone Pizzeria",
  },
  cand_bowl_express: {
    src: "/images/bowl.jpg",
    badge: "BOWL BAR",
    alt: "Peri-Peri Paneer Rice Bowl",
  },
  cand_dosa_hub: {
    src: "/images/dosa.jpg",
    badge: "7M EXPRESS",
    alt: "Ghee Roast Masala Dosa",
  },
  cand_wrap_craft: {
    src: "/images/wrap.jpg",
    badge: "GRAB & GO",
    alt: "Smoky Paneer Tikka Kathi Roll",
  },
  cand_biryani_slow: {
    src: "/images/biryani.jpg",
    badge: "SLOW HANDI",
    alt: "Subz Dum Handi Biryani",
  },
  cand_salad_bar: {
    src: "/images/salad.jpg",
    badge: "FRESH GREENS",
    alt: "Crispy Falafel & Quinoa Salad",
  },
};

export function getCandidatePhoto(candidateId: string) {
  return (
    PHOTO_MAP[candidateId] ?? {
      src: "/images/bowl.jpg",
      badge: "CAMPUS PICK",
      alt: "Campus Meal",
    }
  );
}

export function CardVisualBanner({
  candidateId,
  etaMinutes,
  distanceKm,
  fitsWindow = true,
  isAvailable,
  rank = 1,
  tall = false,
}: {
  candidateId: string;
  etaMinutes: number;
  distanceKm?: number;
  rating?: number;
  ratingCount?: number;
  bufferRemaining?: number;
  fitsWindow?: boolean;
  isAvailable: boolean;
  rank?: number;
  tall?: boolean;
}) {
  const photo = getCandidatePhoto(candidateId);

  return (
    <div
      className={`group/img relative ${
        tall ? "h-52 md:h-60" : "h-44"
      } rounded-2xl overflow-hidden bg-[#0b132b]`}
    >
      <img
        src={photo.src}
        alt={photo.alt}
        className={`w-full h-full object-cover spring-transition group-hover/img:scale-[1.04] ${
          !isAvailable ? "grayscale opacity-65" : ""
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b132b]/75 via-transparent to-[#0b132b]/25 pointer-events-none" />

      <div className="absolute top-3 left-3">
        <span className="px-2.5 py-1 rounded-full bg-[#0b132b]/75 backdrop-blur-md border border-white/15 text-white text-[10px] font-bold tracking-wide">
          {isAvailable ? `#${rank} Match` : "Paused"}
        </span>
      </div>

      <div className="absolute bottom-3 left-3">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold backdrop-blur-md ${
            !isAvailable
              ? "bg-slate-900/80 text-slate-300 border border-white/10"
              : fitsWindow
              ? "bg-white/95 text-[#0b132b] shadow-sm"
              : "bg-amber-950/85 text-amber-200 border border-amber-400/30"
          }`}
        >
          {!isAvailable ? (
            "Currently Offline"
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
              <span>{etaMinutes}m total</span>
              {distanceKm !== undefined && (
                <span className="text-slate-500 font-semibold inline-flex items-center gap-0.5">
                  · <MapPin className="w-2.5 h-2.5 text-slate-400" /> {distanceKm.toFixed(1)} km
                </span>
              )}
            </>
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * Original Bell2Bite signature motif: proportional break-timeline bar showing
 * exact meal ETA against remaining usable break minutes before the next class bell.
 */
export function BreakFitMeter({
  etaMinutes,
  usableMinutes,
  nextClassTime,
  fitsWindow,
  isAvailable,
}: {
  etaMinutes: number;
  usableMinutes: number;
  nextClassTime: string;
  fitsWindow: boolean;
  isAvailable: boolean;
}) {
  if (!isAvailable) {
    return (
      <div className="text-[11px] font-semibold text-slate-400">
        Kitchen temporarily paused
      </div>
    );
  }

  const spare = usableMinutes - etaMinutes;
  const fillPct = usableMinutes > 0 ? Math.min(100, Math.round((etaMinutes / usableMinutes) * 100)) : 100;
  const endText = nextClassTime === "Done" ? "22:00" : nextClassTime;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className={fitsWindow ? "text-[#0b132b]" : "text-orange-600"}>
          {fitsWindow
            ? spare >= 120
              ? `Ready in ${etaMinutes}m · Fits evening gap`
              : `+${spare}m spare to eat`
            : `Needs ${Math.abs(spare)}m more`}
        </span>
        <span className="text-slate-400">until {endText}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full spring-transition ${
            fitsWindow ? "bg-gradient-to-r from-[#0b132b] to-orange-500" : "bg-orange-400/70"
          }`}
          style={{ width: `${fillPct}%` }}
        />
      </div>
    </div>
  );
}

export function CuisineIcon({ cuisine }: { cuisine: string }) {
  switch (cuisine) {
    case "South Indian":
      return <Flame className="w-3.5 h-3.5 stroke-[1.75]" />;
    case "Bowls":
      return <Soup className="w-3.5 h-3.5 stroke-[1.75]" />;
    case "Wraps":
      return <Utensils className="w-3.5 h-3.5 stroke-[1.75]" />;
    case "Salads":
      return <Salad className="w-3.5 h-3.5 stroke-[1.75]" />;
    case "Biryani":
      return <UtensilsCrossed className="w-3.5 h-3.5 stroke-[1.75]" />;
    default:
      return <Leaf className="w-3.5 h-3.5 stroke-[1.75]" />;
  }
}
