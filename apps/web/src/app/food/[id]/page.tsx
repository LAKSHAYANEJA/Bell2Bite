"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import confetti from "canvas-confetti";
import { ArrowLeft, CheckCircle2, Clock, Minus, Plus, ShieldCheck, ShoppingBag, Star } from "lucide-react";
import { BreakFitMeter, CardVisualBanner } from "@/components/FoodVisuals";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function FoodDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    candidates,
    activeWindow,
    tray,
    addToTray,
    updateTrayQty,
    placeCampusOrder,
    dishRatings,
  } = useBell2Bite();
  const [placedMsg, setPlacedMsg] = useState<string | null>(null);

  const item = candidates.find((c) => c.id === params.id);

  if (!item) {
    return (
      <div className="b2b-card max-w-lg mx-auto p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-[#160b3b]">Kitchen Not Found</h1>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#ff5a1f]">
          <ArrowLeft className="w-4 h-4" /> Back to Break Bites
        </Link>
      </div>
    );
  }

  const trayCount = tray.filter((t) => t.restaurantId === item.id).reduce((s, t) => s + t.qty, 0);
  const trayTotal = tray.filter((t) => t.restaurantId === item.id).reduce((s, t) => s + t.priceInr * t.qty, 0);

  return (
    <div className="space-y-5 max-w-4xl mx-auto pt-3 md:pt-0">
      <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 hover:text-[#ff5a1f]">
        <ArrowLeft className="w-4 h-4" /> Back to Break Bites
      </Link>

      {placedMsg && (
        <div className="rounded-2xl bg-[#b6f542] text-[#160b3b] px-4 py-3 text-sm font-black flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5" /> {placedMsg}
        </div>
      )}

      <section className="b2b-card p-4 md:p-5 space-y-4">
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
              <h1 className="text-2xl font-black text-[#160b3b] tracking-tight">{item.restaurant_name}</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {item.area_zone} · {item.cuisines.join(" · ")} · {item.freshness_label}
              </p>
            </div>
            <span className="px-3.5 py-1.5 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-black">
              Break Match: {item.score}/100
            </span>
          </div>

          <BreakFitMeter
            etaMinutes={item.total_eta_minutes}
            usableMinutes={activeWindow.usable_minutes}
            nextClassTime={activeWindow.next_class_time}
            fitsWindow={item.fits_window}
            isAvailable={item.is_available}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#faf7f2] rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 font-semibold">Prep Time</div>
            <div className="text-base font-black text-[#160b3b]">{item.prep_minutes} min</div>
          </div>
          <div className="bg-[#faf7f2] rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 font-semibold">Pickup / Walk</div>
            <div className="text-base font-black text-[#160b3b]">{item.delivery_minutes} min</div>
          </div>
          <div className="bg-[#faf7f2] rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 font-semibold">Your Free Break</div>
            <div className="text-base font-black text-violet-700">{activeWindow.usable_minutes} min</div>
          </div>
          <div className="bg-[#b6f542]/30 rounded-2xl p-3">
            <div className="text-[11px] text-[#160b3b] font-semibold">Time Cushion</div>
            <div className="text-base font-black text-[#160b3b]">
              {item.buffer_remaining_minutes >= 0 ? `+${item.buffer_remaining_minutes} min` : `${item.buffer_remaining_minutes} min`}
            </div>
          </div>
        </div>
      </section>

      <section className="b2b-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-[#160b3b]">Menu &amp; Break Picks</h2>
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <ShieldCheck className="w-4 h-4 text-[#ff5a1f]" /> Updated for {activeWindow.start_time} break
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {item.menu_highlights.map((dish) => {
            const inTray = tray.find((t) => t.dishId === dish.id);
            const rInfo = dishRatings[dish.id];
            return (
              <div key={dish.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-[#160b3b]">{dish.name}</span>
                    {dish.tags.map((tag) => (
                      <span key={tag} className="px-2 py-0.5 rounded-full bg-orange-50 text-[#ff5a1f] text-[10px] font-black">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-slate-500 font-semibold flex items-center gap-2">
                    <span className="font-black text-[#160b3b]">₹{dish.price_inr}</span>
                    <span>· {dish.prep_minutes}m prep</span>
                    {rInfo && (
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> {rInfo.avg}
                      </span>
                    )}
                  </div>
                </div>

                {item.is_available &&
                  (inTray ? (
                    <div className="flex items-center gap-2 rounded-full bg-[#160b3b] text-white px-3 py-1.5 text-xs font-black">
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
                      onClick={() => addToTray(item, dish)}
                      className="px-4 py-2 rounded-full bg-[#ff5a1f] text-white text-xs font-black cursor-pointer"
                    >
                      + Add to Tray
                    </button>
                  ))}
              </div>
            );
          })}
        </div>

        {trayCount > 0 && (
          <div className="pt-3 flex items-center justify-between gap-3 border-t border-slate-100">
            <div className="text-xs font-bold text-[#160b3b] flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#ff5a1f]" />
              {trayCount} items · ₹{trayTotal}
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await placeCampusOrder();
                if (res.ok) {
                  confetti({ particleCount: 70, spread: 70 });
                  setPlacedMsg(res.message);
                }
              }}
              className="px-5 py-2.5 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-black cursor-pointer flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" /> Confirm Break Pickup Order
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
