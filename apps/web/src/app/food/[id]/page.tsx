"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, Minus, Plus, ShieldCheck, AlertTriangle, Star } from "lucide-react";
import { BreakFitMeter, CardVisualBanner } from "@/components/FoodVisuals";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function FoodDetailPage() {
  const params = useParams<{ id: string }>();
  const { candidates, activeWindow, tray, addToTray, updateTrayQty, dishRatings, providerMode } = useBell2Bite();

  const item = candidates.find((c) => c.id === params.id);

  if (!item) {
    return (
      <div className="bezel-outer max-w-lg mx-auto">
        <div className="bezel-inner p-8 text-center space-y-3">
          <h1 className="text-xl font-black text-slate-900">Restaurant Not Found</h1>
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-orange-600">
            <ArrowLeft className="w-4 h-4" /> Back to Discovery
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto pt-3 md:pt-0">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 hover:text-orange-600"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Bell2Bite Home
      </Link>

      <section className="bezel-outer">
        <div className="bezel-inner p-4 md:p-5 space-y-4">
          <CardVisualBanner
            candidateId={item.id}
            etaMinutes={item.total_eta_minutes}
            distanceKm={item.distance_km}
            rating={item.menu_highlights[0] ? dishRatings[item.menu_highlights[0].id]?.avg ?? item.rating : item.rating}
            ratingCount={item.menu_highlights[0] ? dishRatings[item.menu_highlights[0].id]?.count : undefined}
            bufferRemaining={item.buffer_remaining_minutes}
            fitsWindow={item.fits_window}
            isAvailable={item.is_available}
            rank={item.rank}
            tall
          />

            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3 px-1">
                <div>
                  <h1 className="text-2xl font-black text-[#0b132b] tracking-tight">{item.restaurant_name}</h1>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {item.area_zone} · {item.cuisines.join(" · ")} · {item.freshness_label}
                  </p>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-[#0b132b] text-yellow-300 text-xs font-bold">
                  Match Score: {item.score}/100
                </span>
              </div>
              <div className="px-1">
                <BreakFitMeter
                  etaMinutes={item.total_eta_minutes}
                  usableMinutes={activeWindow.usable_minutes}
                  nextClassTime={activeWindow.next_class_time}
                  fitsWindow={item.fits_window}
                  isAvailable={item.is_available}
                />
              </div>
            </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-[#fdfbf7] border border-slate-900/[0.06] rounded-2xl p-3">
              <div className="text-[11px] text-slate-500 font-semibold">Prep Time</div>
              <div className="text-base font-black text-slate-900">{item.prep_minutes} min</div>
            </div>
            <div className="bg-[#fdfbf7] border border-slate-900/[0.06] rounded-2xl p-3">
              <div className="text-[11px] text-slate-500 font-semibold">Delivery</div>
              <div className="text-base font-black text-slate-900">{item.delivery_minutes} min</div>
            </div>
            <div className="bg-[#fdfbf7] border border-slate-900/[0.06] rounded-2xl p-3">
              <div className="text-[11px] text-slate-500 font-semibold">Usable Break</div>
              <div className="text-base font-black text-blue-700">{activeWindow.usable_minutes} min</div>
            </div>
            <div className="bg-amber-50 border border-amber-300/60 rounded-2xl p-3">
              <div className="text-[11px] text-orange-800 font-semibold">Spare Buffer</div>
              <div className="text-base font-black text-orange-700">
                {item.buffer_remaining_minutes >= 0
                  ? `+${item.buffer_remaining_minutes} min`
                  : `${item.buffer_remaining_minutes} min`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {!item.is_available ? (
        <div className="bezel-outer">
          <div className="bezel-inner p-6 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-black text-slate-900">Provider Currently Unavailable</h2>
              <p className="text-sm text-slate-600 mt-1">
                {item.unavailable_reason ?? "This kitchen is temporarily paused."}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <section className="bezel-outer">
          <div className="bezel-inner p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900">Menu</h2>
              <span className="text-xs font-bold text-orange-600 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Window {activeWindow.start_time}–{activeWindow.end_time}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {item.menu_highlights.map((dish) => {
                const inTray = tray.find((t) => t.dishId === dish.id);
                const info = dishRatings[dish.id];
                return (
                  <div key={dish.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`w-3 h-3 rounded-sm border-2 inline-block ${
                            dish.is_veg ? "border-emerald-600 bg-emerald-500" : "border-rose-600 bg-rose-500"
                          }`}
                        />
                        <span className="font-extrabold text-sm text-slate-900">{dish.name}</span>
                        {info && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0b132b]">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {info.avg.toFixed(1)} <span className="text-slate-400 font-medium">({info.count})</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-extrabold text-[#0b132b]">
                          ₹{dish.price_inr}
                        </span>
                        <span>· {dish.prep_minutes}m prep</span>
                        {dish.calories_approx ? <span>· ~{dish.calories_approx} kcal</span> : null}
                      </div>
                    </div>

                    {inTray ? (
                      <div className="flex items-center gap-2 bg-orange-500 text-white rounded-full px-3 py-1.5 text-xs font-black">
                        <button type="button" onClick={() => updateTrayQty(dish.id, -1)} className="cursor-pointer">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span>{inTray.qty}</span>
                        <button type="button" onClick={() => updateTrayQty(dish.id, 1)} className="cursor-pointer">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          addToTray({
                            candidateId: item.id,
                            restaurantName: item.restaurant_name,
                            dishId: dish.id,
                            dishName: dish.name,
                            priceInr: dish.price_inr,
                            prepMinutes: dish.prep_minutes,
                            deliveryMinutes: item.delivery_minutes,
                            swiggyDeeplink: item.swiggy_deeplink,
                          })
                        }
                        className="px-4 py-1.5 rounded-full bg-white hover:bg-orange-500 text-orange-600 hover:text-white border border-orange-400 text-xs font-black spring-transition cursor-pointer"
                      >
                        ADD +
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Source: <strong className="text-slate-900">{item.freshness_label}</strong> (
                {providerMode === "live_mcp" && item.swiggy_deeplink
                  ? "Checkout happens externally on Swiggy"
                  : "Sample menu preview — no real order placed"}
                )
              </div>
              {item.swiggy_deeplink && (
                <a
                  href={item.swiggy_deeplink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-black spring-transition"
                >
                  Continue on Swiggy <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
