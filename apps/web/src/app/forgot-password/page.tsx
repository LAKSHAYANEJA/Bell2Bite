"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { ArrowLeft, ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { Bell2BiteLogo } from "@/components/Navbar";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { requestPasswordResetOtp, resetPasswordWithOtp } = useBell2Bite();

  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await requestPasswordResetOtp(email.trim());
      setPreviewOtp(res.preview_otp ?? null);
      setStep("reset");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send reset code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await resetPasswordWithOtp(email.trim(), otp.trim(), newPassword);
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.7 } });
      router.replace(user.onboarding_completed === false ? "/onboarding" : "/");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reset failed. Check your code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] b2b-canopy flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white/95 backdrop-blur-2xl text-[#141a24] rounded-[2.2rem] p-6 md:p-8 shadow-2xl border border-white space-y-5"
      >
        <div className="flex items-center justify-between">
          <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-[#ff5a1f]">
            <ArrowLeft className="w-4 h-4" /> Back to Sign In
          </Link>
          <Bell2BiteLogo />
        </div>

        <div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-[10.5px] font-extrabold uppercase tracking-wider">
            <KeyRound className="w-3 h-3" /> Password Recovery
          </span>
          <h1 className="text-2xl font-black mt-2 tracking-tight">
            {step === "email" ? "Forgot your password?" : "Set your new password"}
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {step === "email"
              ? "We’ll email a 6-digit recovery code so you can get right back in."
              : `Enter the 6-digit code sent to ${email} and choose a fresh password.`}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === "email" ? (
            <motion.form
              key="req-otp"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleRequestCode}
              className="space-y-4"
            >
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Your Registered Email</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@campus.edu"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-[#160b3b] text-[#b6f542] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? "Sending Email OTP..." : "Send Reset OTP"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="do-reset"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              onSubmit={handleResetPassword}
              className="space-y-4"
            >
              {previewOtp && (
                <div className="rounded-2xl bg-[#b6f542]/25 border border-[#84cc16] px-4 py-3 text-xs font-bold text-[#160b3b]">
                  Reset code: <span className="text-base font-black tracking-widest ml-1">{previewOtp}</span>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">6-Digit OTP from Email</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="w-full text-center tracking-[0.45em] text-xl font-black rounded-2xl border border-slate-200 py-3 focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">New Password (min 8 chars)</span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Choose a new password"
                    className="w-full rounded-2xl border border-slate-200 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f]"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] text-white font-black text-sm cursor-pointer disabled:opacity-50"
              >
                {loading ? "Updating Password..." : "Reset Password & Sign In"}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
