"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useBell2Bite } from "@/lib/bell2bite-store";
import { Navbar } from "@/components/Navbar";
import { PageHandoffSkeleton } from "@/components/Skeletons";

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/register", "/forgot-password", "/privacy"]);

function sanitizeMetricRoute(rawPath: string): string {
  const base = rawPath.split("?")[0] || "/";
  const cleaned = base.replace(/[^a-zA-Z0-9/_-]/g, "").slice(0, 80);
  return cleaned.startsWith("/") ? cleaned : "/";
}

export function MotionShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { authStatus, profile, loadingData, coreApiUrl } = useBell2Bite();

  const isAuthPage = PUBLIC_AUTH_ROUTES.has(pathname);
  const isOnboardingPage = pathname === "/onboarding";

  useEffect(() => {
    if (typeof window === "undefined" || !coreApiUrl) return;
    const sent = new Set<string>();
    const route = sanitizeMetricRoute(pathname);
    const sendMetric = (metric: "TTFB" | "FCP" | "LCP" | "INP" | "CLS", valueMs: number) => {
      if (!Number.isFinite(valueMs) || valueMs < 0 || sent.has(metric)) return;
      sent.add(metric);
      const payload = JSON.stringify({
        surface: "web",
        metric,
        value_ms: Math.min(120000, Math.round(valueMs * 100) / 100),
        route,
      });
      const url = `${coreApiUrl}/v1/telemetry/web-vitals`;
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon(url, blob);
          return;
        }
      } catch {
        // Fallback to keepalive fetch
      }
      void fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
    };

    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (nav && nav.responseStart > 0) {
        sendMetric("TTFB", nav.responseStart - nav.requestStart);
      }
    } catch {
      // ignore unsupported Timing API
    }

    const observers: PerformanceObserver[] = [];
    if (typeof PerformanceObserver !== "undefined") {
      try {
        const paintObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint") {
              sendMetric("FCP", entry.startTime);
            }
          }
        });
        paintObs.observe({ type: "paint", buffered: true });
        observers.push(paintObs);
      } catch {
        // ignore
      }

      try {
        let lastLcp = 0;
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) lastLcp = last.startTime;
        });
        lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
        observers.push(lcpObs);

        const flushLcp = () => {
          if (lastLcp > 0) sendMetric("LCP", lastLcp);
        };
        window.addEventListener("pagehide", flushLcp, { once: true });
      } catch {
        // ignore
      }
    }

    return () => {
      for (const obs of observers) {
        try {
          obs.disconnect();
        } catch {
          // ignore
        }
      }
    };
  }, [coreApiUrl, pathname]);

  useEffect(() => {
    if (authStatus === "checking") return;
    if (authStatus === "unauthenticated" && !isAuthPage) {
      router.replace("/login");
      return;
    }
    if (authStatus === "authenticated") {
      if (profile.onboarding_completed === false && !isOnboardingPage) {
        router.replace("/onboarding");
        return;
      }
      if (isAuthPage) {
        router.replace(profile.onboarding_completed === false ? "/onboarding" : "/");
      }
    }
  }, [authStatus, profile.onboarding_completed, isAuthPage, isOnboardingPage, router]);

  const showNavbar = authStatus === "authenticated" && !isAuthPage && !isOnboardingPage;

  return (
    <>
      {showNavbar && <Navbar />}
      <main
        className={
          showNavbar
            ? "flex-1 max-w-6xl w-full mx-auto px-4 pt-0 pb-24 md:py-6"
            : "flex-1 w-full"
        }
      >
        {authStatus === "checking" && !isAuthPage ? (
          <div className="max-w-6xl mx-auto px-4 py-6">
            <PageHandoffSkeleton />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 12, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.995 }}
              transition={{ type: "spring", stiffness: 280, damping: 26, mass: 0.7 }}
            >
              {loadingData && showNavbar && !isOnboardingPage ? (
                <div className="space-y-4">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
                    <motion.div
                      className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#ff5a1f] via-[#ffb800] to-[#b6f542]"
                      animate={{ x: ["-100%", "350%"] }}
                      transition={{ repeat: Infinity, duration: 1.2, ease: "easeInOut" }}
                    />
                  </div>
                  {children}
                </div>
              ) : (
                children
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </>
  );
}
