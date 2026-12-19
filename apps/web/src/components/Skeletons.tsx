"use client";

import React from "react";

export function HeroSkeleton() {
  return (
    <div className="b2b-canopy -mx-4 md:mx-0 rounded-t-none md:rounded-[2.4rem] p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-5 w-36 rounded-full b2b-skeleton-dark" />
          <div className="h-7 w-64 rounded-2xl b2b-skeleton-dark" />
        </div>
        <div className="h-10 w-28 rounded-full b2b-skeleton-dark" />
      </div>
      <div className="h-12 w-full rounded-2xl b2b-skeleton-dark" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-3xl b2b-skeleton-dark" />
        ))}
      </div>
    </div>
  );
}

export function DiscoveryGridSkeleton() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="b2b-card p-3.5 space-y-3">
          <div className="h-44 w-full rounded-2xl b2b-skeleton" />
          <div className="flex justify-between gap-2">
            <div className="h-5 w-40 rounded-lg b2b-skeleton" />
            <div className="h-5 w-16 rounded-full b2b-skeleton" />
          </div>
          <div className="h-3.5 w-3/4 rounded-lg b2b-skeleton" />
          <div className="h-9 w-full rounded-xl b2b-skeleton" />
        </div>
      ))}
    </div>
  );
}

export function AfterClassMapSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-[340px] w-full rounded-[2rem] b2b-skeleton" />
      <div className="grid md:grid-cols-2 gap-4">
        <div className="h-40 rounded-3xl b2b-skeleton" />
        <div className="h-40 rounded-3xl b2b-skeleton" />
      </div>
    </div>
  );
}

export function PageHandoffSkeleton() {
  return (
    <div className="space-y-6 pt-2">
      <HeroSkeleton />
      <DiscoveryGridSkeleton />
    </div>
  );
}
