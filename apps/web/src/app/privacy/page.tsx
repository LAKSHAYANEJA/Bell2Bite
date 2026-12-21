"use client";

import Link from "next/link";
import React from "react";
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { Bell2BiteLogo } from "@/components/Navbar";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#fff8f1] text-[#160b3b] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#160b3b] border border-slate-200 hover:border-[#ff5a1f] transition"
          >
            <ArrowLeft className="w-4 h-4 text-[#ff5a1f]" /> Back to Bell2Bite
          </Link>
          <div className="flex items-center gap-2">
            <Bell2BiteLogo />
            <span className="font-black text-base tracking-tight">BELL2BITE</span>
          </div>
        </div>

        <section className="rounded-[2rem] bg-[#160b3b] text-white p-6 md:p-8 shadow-xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b6f542] text-[#160b3b] text-[11px] font-black uppercase">
            <ShieldCheck className="w-3.5 h-3.5" /> Privacy &amp; Data Safety
          </span>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Bell2Bite Privacy Policy &amp; Account Control
          </h1>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            Last updated: December 21, 2026 · Built cleanly so students, faculty, and campus food
            partners stay in complete control of their schedule, location, and dining choices.
          </p>
        </section>

        <section className="b2b-card p-6 space-y-4">
          <h2 className="text-base font-black flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#ff5a1f]" /> 1. Information We Collect &amp; Why
          </h2>
          <ul className="space-y-2.5 text-xs md:text-sm text-slate-700 leading-relaxed list-disc pl-5">
            <li>
              <strong>Account Details:</strong> Your name, email address, and role (student,
              faculty/staff, or campus kitchen partner) to verify your account with a 6-digit email
              code and personalize your break planner.
            </li>
            <li>
              <strong>Class Timetable &amp; Preferences:</strong> Class timings, break cushion,
              dietary preference, and comfort budget used exclusively to calculate usable meal
              windows before your next lecture.
            </li>
            <li>
              <strong>Campus / Village Location Selection:</strong> Only the campus or village spots
              you search or pin (with optional one-tap GPS) so nearby campus canteens and restaurants
              match your exact area.
            </li>
            <li>
              <strong>Optional Social Table Visibility (AfterClass):</strong> Off or controlled by
              your Preferences switch — other campus users see your open table only when you host one.
            </li>
            <li>
              <strong>Optional Anonymous Campus Trends:</strong> Never identifies individuals; trends
              are shown only when at least 10 campus members share a craving window.
            </li>
          </ul>
        </section>

        <section className="b2b-card p-6 space-y-4">
          <h2 className="text-base font-black flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 2. Optional Swiggy Account Link
          </h2>
          <p className="text-xs md:text-sm text-slate-700 leading-relaxed">
            If you choose <strong>Connect Swiggy</strong> inside Settings or the home bar, Bell2Bite
            opens Swiggy&apos;s official login page so you can authorize live nearby delivery listings
            and real-time arrival estimates for your break window. Your Swiggy credentials are never
            seen by Bell2Bite, access tokens are stored encrypted, and you can disconnect Swiggy at
            any time with one tap.
          </p>
        </section>

        <section className="b2b-card p-6 space-y-4 border border-rose-200 bg-rose-50/40">
          <h2 className="text-base font-black text-rose-900 flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" /> 3. Instant Account &amp; Data Deletion
          </h2>
          <p className="text-xs md:text-sm text-slate-700 leading-relaxed">
            You can permanently delete your Bell2Bite account and all personal data anytime:
          </p>
          <ol className="space-y-1.5 text-xs md:text-sm text-slate-700 list-decimal pl-5">
            <li>Open the Bell2Bite Web or Mobile app and go to <strong>Settings / Profile</strong>.</li>
            <li>Scroll to <strong>Account &amp; Data Safety</strong> and tap <strong>Delete Account Permanently</strong>.</li>
            <li>Confirm deletion — your name, email, phone, saved campus pins, timetable, preferences, notifications, AfterClass tables, and linked Swiggy access are removed immediately.</li>
          </ol>
          <p className="text-xs text-slate-600">
            Need help with data requests? Contact{" "}
            <a href="mailto:bell2bite.official@gmail.com" className="font-bold text-[#ff5a1f] underline">
              bell2bite.official@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
