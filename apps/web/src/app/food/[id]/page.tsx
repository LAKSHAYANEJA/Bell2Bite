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

      {item.shop_status === "temporarily_closed" && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-black text-amber-900">
          Kitchen Temporarily Closed{item.closure_reason ? `: ${item.closure_reason}` : " — accepting orders once reopened by partner."}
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
          isAvailable={item.is_available && item.shop_status !== "temporarily_closed"}
          rank={item.rank}
          tall
        />

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3 px-1">
            <div>
              <h1 className="text-2xl font-black text-[#160b3b] tracking-tight">{item.restaurant_name}</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {item.campus_spot_name || item.exact_landmark || item.area_zone}
                {item.college_name ? ` · ${item.college_name}` : ""} · {item.cuisines.join(" · ")} · {item.freshness_label}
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
            isAvailable={item.is_available && item.shop_status !== "temporarily_closed"}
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
            <div className="text-base font-black text-violet-700">
              {activeWindow.usable_minutes >= 120
                ? `${Math.floor(activeWindow.usable_minutes / 60)}h ${activeWindow.usable_minutes % 60}m`
                : `${activeWindow.usable_minutes} min`}
            </div>
          </div>
          <div className="bg-[#b6f542]/30 rounded-2xl p-3">
            <div className="text-[11px] text-[#160b3b] font-semibold">Time Cushion</div>
            <div className="text-base font-black text-[#160b3b]">
              {activeWindow.usable_minutes >= 120
                ? `Fits (${item.total_eta_minutes}m ETA)`
                : item.buffer_remaining_minutes >= 0
                  ? `+${item.buffer_remaining_minutes} min`
                  : `${item.buffer_remaining_minutes} min`}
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
            const shopClosed = item.shop_status === "temporarily_closed" || item.shop_status === "permanently_closed";
            const dishSoldOut = Boolean(dish.is_sold_out) || dish.is_available === false || dish.stock_quantity === 0;
            const lowStock =
              !dishSoldOut && typeof dish.stock_quantity === "number" && dish.stock_quantity > 0 && dish.stock_quantity <= 5;
            return (
              <div key={dish.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-[#160b3b]">{dish.name}</span>
                    {dish.tags.map((tag) => (
                      <span key={tag} className="px-2 py-0.5 rounded-full bg-orange-50 text-[#ff5a1f] text-[10px] font-black">
                        {tag}
                      </span>
                    ))}
                    {dishSoldOut && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">
                        Sold Out
                      </span>
                    )}
                    {lowStock && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                        Only {dish.stock_quantity} left
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-semibold flex items-center gap-2">
                    <span className="font-black text-[#160b3b]">₹{dish.price_inr}</span>
                    <span>· {dish.prep_minutes}m prep</span>
                    {typeof dish.stock_quantity === "number" && dish.stock_quantity > 5 && (
                      <span>· {dish.stock_quantity} left</span>
                    )}
                    {rInfo && (
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> {rInfo.avg}
                      </span>
                    )}
                  </div>
                </div>

                {!shopClosed && !dishSoldOut ? (
                  inTray ? (
                    <div className="flex items-center gap-2 rounded-full bg-[#160b3b] text-white px-3 py-1.5 text-xs font-black">
                      <button type="button" onClick={() => updateTrayQty(dish.id, -1)} className="cursor-pointer">
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span>{inTray.qty}</span>
                      <button
                        type="button"
                        disabled={typeof dish.stock_quantity === "number" && inTray.qty >= dish.stock_quantity}
                        onClick={() => updateTrayQty(dish.id, 1)}
                        className="cursor-pointer disabled:opacity-40"
                      >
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
                  )
                ) : (
                  <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold">
                    {shopClosed ? "Closed" : "Sold Out"}
                  </span>
                )}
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
                  const ord = res.order;
                  setPlacedMsg(
                    ord
                      ? `Order ${ord.order_number || ord.pickup_code} placed at ${new Date(ord.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · Pickup ${ord.pickup_code}`
                      : res.message
                  );
                } else {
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
