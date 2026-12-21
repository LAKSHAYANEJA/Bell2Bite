"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { Bell2BiteLogo } from "@/components/Navbar";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithPassword, verifyEmailOtp, resendOtp } = useBell2Bite();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Smooth inline verification handoff if user registered earlier without entering OTP yet
  const [needsOtp, setNeedsOtp] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpNote, setOtpNote] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await loginWithPassword(email.trim(), password);
      router.replace(user.onboarding_completed === false ? "/onboarding" : "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not sign in. Please check your details.";
      setErrorMsg(msg);
      if (msg.toLowerCase().includes("verify your email")) {
        setNeedsOtp(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInlineOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await verifyEmailOtp(email.trim(), otp.trim());
      router.replace(user.onboarding_completed === false ? "/onboarding" : "/");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    try {
      const res = await resendOtp(email.trim(), "signup_verify");
      setOtpNote(
        res.preview_otp
          ? `Fresh verification code ready: ${res.preview_otp}`
          : "A fresh 6-digit verification code was sent to your inbox."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to resend code.");
    }
  };

  return (
    <div className="min-h-[100dvh] b2b-canopy text-white flex items-center justify-center p-4 md:p-8">
      <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-6 items-center">
        {/* Left Campus Energy Showcase */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 space-y-6 py-2"
        >
          <div className="flex items-center gap-3">
            <Bell2BiteLogo chiming />
            <div>
              <div className="font-black text-2xl tracking-tight">
                BELL<span className="text-[#ff5a1f]">2</span>BITE
              </div>
              <div className="text-xs text-[#b6f542] font-bold tracking-wider uppercase">
                Campus Break Dining &amp; Social Tables
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl md:text-5xl font-black leading-[1.08] tracking-tight">
              Eat hot before the <span className="text-[#b6f542]">next bell</span> rings.
            </h1>
            <p className="text-sm md:text-base text-slate-200 max-w-md leading-relaxed">
              Match meals to your class timetable gaps, discover campus kitchens with live wait times,
              and meet peers sharing tables right on the AfterClass map.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { icon: Clock, title: "Break Fit", desc: "Ready inside your exact free gap", bg: "bg-[#b6f542] text-[#160b3b]" },
              { icon: MapPin, title: "Live Map", desc: "See real campus table hosts near you", bg: "bg-[#ffb800] text-[#160b3b]" },
              { icon: Users, title: "Zero Solo Wait", desc: "Request a seat in 1 tap", bg: "bg-[#ff3d7f] text-white" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="b2b-glass-dark rounded-3xl p-4 space-y-2"
                >
                  <div className={`w-9 h-9 rounded-2xl ${item.bg} flex items-center justify-center`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-black">{item.title}</div>
                  <div className="text-[11px] text-slate-300 leading-snug">{item.desc}</div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Right Translucent Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="lg:col-span-6"
        >
          <div className="bg-white/95 backdrop-blur-2xl text-[#141a24] rounded-[2.2rem] p-6 md:p-8 shadow-2xl border border-white space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#fff0e8] text-[#ff5a1f] text-[10.5px] font-extrabold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" /> Student Sign In
                </span>
                <h2 className="text-2xl font-black mt-2 tracking-tight">Welcome back</h2>
                <p className="text-xs text-slate-500 font-medium">
                  Sign in with your verified email &amp; password
                </p>
              </div>
              <Link
                href="/register"
                className="px-4 py-2 rounded-full bg-[#160b3b] text-[#b6f542] text-xs font-extrabold hover:scale-105 transition"
              >
                Join Free
              </Link>
            </div>

            {errorMsg && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
                {errorMsg}
              </div>
            )}

            {otpNote && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
                {otpNote}
              </div>
            )}

            <AnimatePresence mode="wait">
              {!needsOtp ? (
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onSubmit={handleSubmit}
                  className="space-y-4"
                >
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">Email Address</span>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@campus.edu"
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f] focus:bg-white transition"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Password</span>
                      <Link
                        href="/forgot-password"
                        className="text-xs font-extrabold text-[#ff5a1f] hover:underline"
                      >
                        Forgot Password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? "text" : "password"}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f] focus:bg-white transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Toggle password visibility"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] hover:opacity-95 text-white font-black text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] disabled:opacity-60"
                  >
                    {loading ? "Signing you in..." : "Sign In to Bell2Bite"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="inline-otp"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onSubmit={handleVerifyInlineOtp}
                  className="space-y-4"
                >
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-900">
                    Enter the 6-digit verification code sent to <strong>{email}</strong> to finish activating your account.
                  </div>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit code"
                    className="w-full text-center tracking-[0.45em] text-xl font-black rounded-2xl border border-slate-200 py-3.5 focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleResend}
                      className="px-4 py-3 rounded-2xl border border-slate-200 text-xs font-extrabold text-slate-700 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                    <button
                      type="submit"
                      disabled={loading || otp.length !== 6}
                      className="flex-1 py-3 rounded-2xl bg-[#160b3b] text-[#b6f542] text-sm font-black cursor-pointer disabled:opacity-50"
                    >
                      {loading ? "Verifying..." : "Verify & Continue"}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="text-center text-xs font-semibold text-slate-600">
              New to Bell2Bite?{" "}
              <Link href="/register" className="text-[#ff5a1f] font-extrabold hover:underline">
                Create a free account in 15 seconds
              </Link>
            </div>

            {/* Dedicated Partner / Admin Portal Button ONLY */}
            <div className="pt-4 border-t border-slate-200/80 space-y-3">
              <a
                href="/partner/"
                className="w-full rounded-2xl bg-[#160b3b]/5 hover:bg-[#160b3b] hover:text-white border border-[#160b3b]/15 p-3.5 flex items-center justify-between gap-3 transition group"
              >
                <div className="flex items-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-xl bg-[#160b3b] text-[#b6f542] group-hover:bg-[#b6f542] group-hover:text-[#160b3b] flex items-center justify-center shrink-0 transition">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black">Admin / Partner Portal Login</div>
                    <div className="text-[11px] opacity-75">
                      For Campus Shops, Canteens, Restaurants &amp; Food Booths
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-1 transition-transform" />
              </a>
              <div className="text-center text-[11px] text-slate-500">
                <Link href="/privacy" className="font-bold hover:text-[#ff5a1f] underline">
                  Privacy Policy &amp; Data Deletion
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
