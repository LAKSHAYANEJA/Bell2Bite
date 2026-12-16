"use client";

import React, { useState } from "react";

/**
 * Scene 1: Midnight Navy + Coral-Orange + Sunny Yellow Doorstep Handoff
 * Extracted directly from Lakshy's 1st delivery illustration palette.
 */
export function ScooterDoorstepScene({ className = "w-full h-36" }: { className?: string }) {
  const [active, setActive] = useState(false);

  return (
    <div
      onClick={() => setActive((v) => !v)}
      title="Tap to preview live campus delivery rush"
      data-active={active}
      className={`interactive-scene cursor-pointer select-none relative ${className}`}
    >
      <svg viewBox="0 0 320 175" className="w-full h-full">
        {/* Midnight Navy Wall Backdrop (#0b2859) */}
        <rect x="6" y="8" width="308" height="158" rx="18" fill="#0b2859" stroke="#facc15" strokeOpacity="0.35" strokeWidth="1.5" />
        {/* Warm Amber Window */}
        <rect x="44" y="26" width="54" height="44" rx="5" fill="#d97706" stroke="#ffffff" strokeWidth="2.5" />
        <line x1="71" y1="26" x2="71" y2="70" stroke="#ffffff" strokeWidth="2" />
        <line x1="44" y1="48" x2="98" y2="48" stroke="#ffffff" strokeWidth="2" />
        {/* Warm Golden Doorway */}
        <rect x="206" y="20" width="76" height="126" rx="6" fill="#facc15" />
        <rect x="214" y="26" width="36" height="120" fill="#ca8a04" />
        {/* Student in Mint Top & White Pants */}
        <g className="float-bob">
          <circle cx="248" cy="54" r="10" fill="#ef4444" />
          <path d="M236 67c0-4 24-4 24 0v28h-24V67z" fill="#6ee7b7" />
          <rect x="239" y="95" width="8" height="40" rx="3" fill="#ffffff" />
          <rect x="250" y="95" width="8" height="40" rx="3" fill="#ffffff" />
        </g>
        {/* Coral-Orange Scooter + Rider */}
        <g className="scooter-move">
          <line x1="22" y1="108" x2="54" y2="108" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="6 4" />
          {/* Yellow Delivery Box */}
          <rect x="64" y="84" width="28" height="24" rx="4" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
          {/* Coral-Red Scooter Body */}
          <path d="M84 114h54l10-20h14l-6 28c-2 6-8 10-16 10H88c-8 0-12-8-4-18z" fill="#f97316" />
          {/* Wheels */}
          <circle cx="94" cy="134" r="13" fill="#0f172a" stroke="#ffffff" strokeWidth="2.5" />
          <circle cx="152" cy="134" r="13" fill="#0f172a" stroke="#ffffff" strokeWidth="2.5" />
          {/* Rider */}
          <circle cx="132" cy="58" r="11" fill="#facc15" />
          <path d="M121 55c2-7 19-7 21 0z" fill="#ef4444" />
          <path d="M118 71c6-3 22-2 26 5l6 20h-26z" fill="#f97316" />
          <path d="M122 80h22" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
          {/* White Takeout Bag */}
          <rect x="164" y="68" width="22" height="24" rx="4" fill="#ffffff" />
          <circle cx="175" cy="80" r="4" fill="#ea580c" />
        </g>
        {/* Ochre Ground */}
        <rect x="6" y="146" width="308" height="20" rx="6" fill="#ca8a04" fillOpacity="0.8" />
      </svg>
    </div>
  );
}

/**
 * Scene 2: White + Sunny Yellow Scooter + Lavender-Blue Route Phone
 * Extracted directly from Lakshy's 2nd route-map illustration palette.
 */
export function RouteMapRiderScene({ className = "w-full h-36" }: { className?: string }) {
  const [active, setActive] = useState(false);

  return (
    <div
      onClick={() => setActive((v) => !v)}
      title="Tap to animate delivery route"
      data-active={active}
      className={`interactive-scene cursor-pointer select-none ${className}`}
    >
      <svg viewBox="0 0 320 175" className="w-full h-full">
        {/* Crisp White Backdrop Card */}
        <rect x="6" y="8" width="308" height="158" rx="18" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
        {/* Phone Frame */}
        <rect x="48" y="16" width="124" height="142" rx="16" fill="#ffffff" stroke="#818cf8" strokeWidth="3" />
        <rect x="57" y="26" width="106" height="122" rx="10" fill="#f8fafc" />
        {/* Dashed Route */}
        <path
          d="M78 48 C100 95, 130 95, 148 54"
          fill="none"
          stroke="#64748b"
          strokeWidth="2.5"
          strokeDasharray="5 4"
        />
        {/* Route Pins */}
        <g className="pin-pulse">
          <circle cx="78" cy="44" r="9" fill="#818cf8" />
          <circle cx="78" cy="44" r="3.5" fill="#ffffff" />
          <circle cx="148" cy="48" r="9" fill="#6366f1" />
          <circle cx="148" cy="48" r="3.5" fill="#ffffff" />
        </g>
        {/* Pizza/Dish Emblem */}
        <g className="float-bob">
          <circle cx="88" cy="96" r="18" fill="#fef08a" stroke="#eab308" strokeWidth="2.5" />
          <circle cx="83" cy="93" r="3" fill="#ec4899" />
          <circle cx="94" cy="98" r="2.5" fill="#22c55e" />
          <circle cx="88" cy="103" r="2.5" fill="#f97316" />
        </g>
        {/* Sunny Yellow Scooter + Periwinkle Rider */}
        <g className="scooter-move">
          <rect x="114" y="96" width="30" height="8" rx="3" fill="#facc15" />
          <rect x="114" y="106" width="30" height="8" rx="3" fill="#fbbf24" />
          <path d="M148 118h58l10-22h16l-6 30c-2 6-8 9-14 9h-58c-7 0-11-9-6-17z" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="160" cy="138" r="13" fill="#0f172a" stroke="#6366f1" strokeWidth="3" />
          <circle cx="222" cy="138" r="13" fill="#0f172a" stroke="#6366f1" strokeWidth="3" />
          <circle cx="192" cy="66" r="11" fill="#7c2d12" />
          <path d="M180 64c2-8 22-8 24 0z" fill="#facc15" />
          <path d="M178 78c6-3 22-2 26 6l8 22h-26z" fill="#facc15" />
          <path d="M184 106h28l8 22h-22z" fill="#818cf8" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Scene 3: Cobalt Blue + Tangerine Orange + Sunny Yellow Storefront
 * Extracted directly from Lakshy's 3rd storefront phone illustration palette.
 */
export function StorefrontOrderScene({ className = "w-full h-36" }: { className?: string }) {
  const [active, setActive] = useState(false);

  return (
    <div
      onClick={() => setActive((v) => !v)}
      title="Tap to animate Open Table storefront"
      data-active={active}
      className={`interactive-scene cursor-pointer select-none ${className}`}
    >
      <svg viewBox="0 0 320 175" className="w-full h-full">
        <rect x="6" y="8" width="308" height="158" rx="18" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
        {/* Sun + Clouds */}
        <g className="float-bob">
          <circle cx="190" cy="28" r="10" fill="#facc15" />
          <path d="M62 46c0-7 6-12 13-12 6 0 11 4 12 9h8c5 0 9 4 9 9H62z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
        </g>
        {/* Phone Storefront */}
        <rect x="132" y="28" width="110" height="130" rx="16" fill="#ffffff" stroke="#eab308" strokeWidth="2.5" />
        {/* Orange & White Awning */}
        <path d="M128 28h118l6 18H122z" fill="#ea580c" />
        <rect x="148" y="28" width="16" height="18" fill="#ffffff" />
        <rect x="180" y="28" width="16" height="18" fill="#ffffff" />
        <rect x="212" y="28" width="16" height="18" fill="#ffffff" />
        {/* Order Button inside Phone */}
        <g className="pin-pulse">
          <circle cx="187" cy="76" r="18" fill="#fef3c7" />
          <path d="M174 80c2-10 24-10 26 0z" fill="#f59e0b" />
          <rect x="155" y="102" width="64" height="20" rx="10" fill="#ea580c" />
          <text x="187" y="115" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffffff">ORDER / JOIN</text>
        </g>
        {/* Cobalt Blue + Yellow Scooter */}
        <g className="scooter-move">
          <rect x="34" y="96" width="22" height="18" rx="4" fill="#facc15" />
          <path d="M52 114h54l8-20h12l-5 26c-2 6-7 9-14 9H54c-7 0-10-8-2-15z" fill="#2563eb" />
          <circle cx="62" cy="134" r="12" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
          <circle cx="112" cy="134" r="12" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
        </g>
        {/* Friend Standing Right (Blue Top + Yellow Pants) */}
        <g className="float-bob">
          <circle cx="268" cy="58" r="10" fill="#fb923c" />
          <path d="M254 72c0-4 28-4 28 0v28h-28z" fill="#2563eb" />
          <path d="M254 100h28l4 44h-12l-3-24-3 24h-14z" fill="#facc15" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Scene 4: Cobalt Blue Awning + Sunny Yellow Scooter + Orange Rating Card
 * Extracted directly from Lakshy's 4th group storefront illustration palette.
 */
export function GroupOrderStatsScene({ className = "w-full h-36" }: { className?: string }) {
  const [active, setActive] = useState(false);

  return (
    <div
      onClick={() => setActive((v) => !v)}
      title="Tap to animate campus demand pulse"
      data-active={active}
      className={`interactive-scene cursor-pointer select-none ${className}`}
    >
      <svg viewBox="0 0 320 175" className="w-full h-full">
        <rect x="6" y="8" width="308" height="158" rx="18" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
        {/* Yellow Check Badge */}
        <g className="pin-pulse">
          <circle cx="44" cy="48" r="14" fill="#facc15" />
          <path d="M38 48l4 4 8-8" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        {/* Central Storefront with Cobalt Blue Awning */}
        <rect x="86" y="22" width="128" height="132" rx="16" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        <path d="M82 22h136l6 20H76z" fill="#2563eb" />
        <rect x="100" y="22" width="16" height="20" fill="#ffffff" />
        <rect x="132" y="22" width="16" height="20" fill="#ffffff" />
        <rect x="164" y="22" width="16" height="20" fill="#ffffff" />
        <rect x="196" y="22" width="16" height="20" fill="#ffffff" />
        {/* Burger + Yellow Stars + Orange Pill */}
        <g className="float-bob">
          <circle cx="150" cy="70" r="16" fill="#fef9c3" stroke="#f59e0b" strokeWidth="2" />
          <rect x="139" y="67" width="22" height="6" rx="3" fill="#ea580c" />
          <rect x="108" y="96" width="84" height="14" rx="7" fill="#fff7ed" />
          <text x="150" y="106" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#ea580c">★★★★★ 94% FIT</text>
        </g>
        {/* Student Left (Orange Top + Yellow Pants) */}
        <g className="float-bob">
          <circle cx="62" cy="68" r="9" fill="#fb923c" />
          <path d="M50 80h24l4 42H46z" fill="#facc15" />
        </g>
        {/* Sunny Yellow Scooter + Blue Shirt Rider */}
        <g className="scooter-move">
          <path d="M214 118h58l9-20h14l-5 28c-2 5-7 9-13 9h-58c-6 0-10-8-5-17z" fill="#facc15" />
          <circle cx="226" cy="138" r="12" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
          <circle cx="282" cy="138" r="12" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
          <circle cx="246" cy="64" r="9" fill="#fb923c" />
          <path d="M236 76h22l4 24h-26z" fill="#2563eb" />
        </g>
      </svg>
    </div>
  );
}
