"use client";

import React, { useEffect, useRef } from "react";
import { createApp, computed, defineComponent, h, onBeforeUnmount, onMounted, ref } from "vue";

interface VueBreakWidgetProps {
  usableMinutes: number;
  safetyBuffer: number;
  nextClassTime: string;
  nextClassTitle: string;
  budgetInr: number;
  onQuickBufferAdjust?: (delta: number) => void;
  onBudgetPreset?: (inr: number) => void;
}

/**
 * Interactive Vue 3 reactive micro-widget mounted inside Next.js Student Web.
 * Provides real-time break pacing, interactive buffer adjustment & quick budget meter.
 */
export function VueBreakWidgets({
  usableMinutes,
  safetyBuffer,
  nextClassTime,
  nextClassTitle,
  budgetInr,
  onQuickBufferAdjust,
  onBudgetPreset,
}: VueBreakWidgetProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    usableMinutes,
    safetyBuffer,
    nextClassTime,
    nextClassTitle,
    budgetInr,
    onQuickBufferAdjust,
    onBudgetPreset,
  });

  propsRef.current = {
    usableMinutes,
    safetyBuffer,
    nextClassTime,
    nextClassTitle,
    budgetInr,
    onQuickBufferAdjust,
    onBudgetPreset,
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const WidgetRoot = defineComponent({
      name: "Bell2BiteVueWidgets",
      setup() {
        const tickSeconds = ref(0);
        const mood = ref<"quick" | "chill" | "protein">("quick");
        const activePreset = ref(propsRef.current.budgetInr);
        let timer: ReturnType<typeof setInterval> | null = null;

        onMounted(() => {
          timer = setInterval(() => {
            tickSeconds.value = (tickSeconds.value + 1) % 60;
          }, 1000);
        });

        onBeforeUnmount(() => {
          if (timer) clearInterval(timer);
        });

        const moodAdvice = computed(() => {
          const mins = propsRef.current.usableMinutes;
          if (mood.value === "protein") {
            return mins >= 25
              ? "Grilled paneer bowls & wraps ready with 8m spare."
              : "Try grab-and-go boiled egg / paneer rolls!";
          }
          if (mood.value === "chill") {
            return "Great gap to host an AfterClass lunch table!";
          }
          return mins >= 30
            ? "Smooth window — plenty of time before next lecture."
            : "Pick Express 10-min counters to beat the bell!";
        });

        return () =>
          h("div", { class: "grid md:grid-cols-2 gap-3" }, [
            // Widget 1: Vue Live Break Pace Controller
            h(
              "div",
              {
                class:
                  "rounded-3xl p-4 text-white bg-gradient-to-br from-[#231157] via-[#2c156b] to-[#160b3b] border border-white/15 shadow-lg flex flex-col justify-between gap-3",
              },
              [
                h("div", { class: "flex items-center justify-between gap-2" }, [
                  h("div", { class: "flex items-center gap-2" }, [
                    h("span", {
                      class:
                        "w-2.5 h-2.5 rounded-full bg-[#b6f542] shadow-[0_0_12px_#b6f542]",
                    }),
                    h(
                      "span",
                      {
                        class:
                          "text-[11px] font-extrabold uppercase tracking-wider text-[#b6f542]",
                      },
                      "Live Break Pacer"
                    ),
                  ]),
                  h(
                    "span",
                    {
                      class:
                        "text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-amber-200 border border-white/15",
                    },
                    `Buffer ${propsRef.current.safetyBuffer}m · :${String(tickSeconds.value).padStart(2, "0")}`
                  ),
                ]),
                h("div", { class: "flex items-end justify-between gap-3" }, [
                  h("div", {}, [
                    h(
                      "div",
                      { class: "text-2xl font-black tracking-tight" },
                      `${propsRef.current.usableMinutes} min comfortable eat time`
                    ),
                    h(
                      "div",
                      { class: "text-xs text-slate-300 mt-0.5 truncate max-w-[260px]" },
                      `Next: ${propsRef.current.nextClassTitle} (${propsRef.current.nextClassTime})`
                    ),
                  ]),
                  h("div", { class: "flex items-center gap-1.5" }, [
                    h(
                      "button",
                      {
                        type: "button",
                        class:
                          "px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer transition",
                        onClick: () => propsRef.current.onQuickBufferAdjust?.(-5),
                      },
                      "-5m buffer"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        class:
                          "px-2.5 py-1.5 rounded-xl bg-[#ff5a1f] hover:bg-orange-500 text-xs font-extrabold cursor-pointer transition",
                        onClick: () => propsRef.current.onQuickBufferAdjust?.(5),
                      },
                      "+5m buffer"
                    ),
                  ]),
                ]),
              ]
            ),

            // Widget 2: Vue Quick Craving & Budget Tuner
            h(
              "div",
              {
                class:
                  "b2b-glass rounded-3xl p-4 flex flex-col justify-between gap-3",
              },
              [
                h("div", { class: "flex items-center justify-between gap-2" }, [
                  h(
                    "span",
                    {
                      class:
                        "text-[11px] font-extrabold uppercase tracking-wider text-[#ff5a1f]",
                    },
                    "Craving & Spend Widget"
                  ),
                  h("div", { class: "flex gap-1" }, [
                    (["quick", "protein", "chill"] as const).map((m) =>
                      h(
                        "button",
                        {
                          key: m,
                          type: "button",
                          onClick: () => {
                            mood.value = m;
                          },
                          class: `px-2.5 py-1 rounded-full text-[11px] font-bold capitalize cursor-pointer transition ${
                            mood.value === m
                              ? "bg-[#160b3b] text-[#b6f542]"
                              : "bg-slate-900/5 text-slate-700 hover:bg-slate-900/10"
                          }`,
                        },
                        m === "quick" ? "Express" : m === "protein" ? "Fuel" : "Social"
                      )
                    ),
                  ]),
                ]),
                h(
                  "p",
                  { class: "text-xs font-semibold text-slate-700" },
                  moodAdvice.value
                ),
                h("div", { class: "flex items-center justify-between gap-2" }, [
                  h("span", { class: "text-[11px] font-bold text-slate-500" }, "Quick cap:"),
                  h(
                    "div",
                    { class: "flex items-center gap-1.5" },
                    [99, 150, 220].map((val) =>
                      h(
                        "button",
                        {
                          key: val,
                          type: "button",
                          onClick: () => {
                            activePreset.value = val;
                            propsRef.current.onBudgetPreset?.(val);
                          },
                          class: `px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer transition ${
                            activePreset.value === val
                              ? "bg-[#b6f542] text-[#160b3b] shadow-sm"
                              : "bg-white border border-slate-200 text-slate-700 hover:border-[#ff5a1f]"
                          }`,
                        },
                        `≤ ₹${val}`
                      )
                    )
                  ),
                ]),
              ]
            ),
          ]);
      },
    });

    const app = createApp(WidgetRoot);
    app.mount(el);

    return () => {
      app.unmount();
    };
  }, [usableMinutes, safetyBuffer, nextClassTime, nextClassTitle, budgetInr]);

  return <div ref={hostRef} className="w-full" />;
}
