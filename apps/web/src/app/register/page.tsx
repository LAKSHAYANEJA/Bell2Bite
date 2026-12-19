"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Mail, Sparkles, User } from "lucide-react";
import type { CampusPersona } from "@/contracts";
import { Bell2BiteLogo } from "@/components/Navbar";
import { useBell2Bite } from "@/lib/bell2bite-store";

export default function RegisterPage() {
  const router = useRouter();
  const { registerAccount, verifyEmailOtp, resendOtp } = useBell2Bite();

  const [step, setStep] = useState<"details" | "otp">("details");
  const [persona, setPersona] = useState<CampusPersona>("student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [deliveryChannel, setDeliveryChannel] = useState<"smtp" | "preview_fallback">("smtp");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await registerAccount({
        display_name: name.trim(),
        email: email.trim(),
        password,
        account_type: persona,
      });
      setDeliveryChannel(res.delivery_channel);
      setPreviewOtp(res.preview_otp ?? null);
      setStep("otp");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await verifyEmailOtp(email.trim(), otp.trim());
      confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
      router.replace("/onboarding");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Incorrect verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    try {
      const res = await resendOtp(email.trim(), "signup_verify");
      setDeliveryChannel(res.delivery_channel);
      setPreviewOtp(res.preview_otp ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not resend code.");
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
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#fff0e8] text-[#ff5a1f] text-[10.5px] font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" /> {step === "details" ? "Quick Registration" : "Verify Email"}
          </span>
          <h1 className="text-2xl font-black mt-2 tracking-tight">
            {step === "details" ? "Create your Bell2Bite account" : "Check your email inbox"}
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {step === "details"
              ? "Just your name, email, and password to get started. We’ll ask your campus food preferences right after."
              : `Enter the 6-digit code we sent to ${email}`}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === "details" ? (
            <motion.form
              key="step-details"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              onSubmit={handleRegister}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "student", label: "Student" },
                    { id: "teacher", label: "Teacher" },
                    { id: "staff", label: "College Staff" },
                  ] as const
                ).map((roleItem) => (
                  <button
                    key={roleItem.id}
                    type="button"
                    onClick={() => setPersona(roleItem.id)}
                    className={`py-2 px-2 rounded-2xl text-xs font-extrabold border cursor-pointer transition ${
                      persona === roleItem.id
                        ? "bg-[#160b3b] text-[#b6f542] border-[#160b3b]"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    {roleItem.label}
                  </button>
                ))}
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Full Name</span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Ananya Sharma"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f] focus:bg-white"
                  />
                </div>
              </label>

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
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f] focus:bg-white"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Password (min 8 characters)</span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#ff5a1f] focus:bg-white"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#ff5a1f] to-[#ff3d7f] text-white font-black text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? "Sending Verification Code..." : "Send Verification Code"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="step-otp"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              onSubmit={handleVerifyOtp}
              className="space-y-4"
            >
              {deliveryChannel === "preview_fallback" && previewOtp && (
                <div className="rounded-2xl bg-[#b6f542]/25 border border-[#84cc16] px-4 py-3 text-xs font-bold text-[#160b3b]">
                  Email delivery helper code: <span className="text-base font-black tracking-widest ml-1">{previewOtp}</span>
                </div>
              )}

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full text-center tracking-[0.5em] text-2xl font-black rounded-2xl border-2 border-slate-200 py-4 focus:outline-none focus:border-[#ff5a1f]"
              />

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full py-3.5 rounded-2xl bg-[#160b3b] text-[#b6f542] font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {loading ? "Verifying..." : "Verify Email & Continue"}
              </button>

              <div className="flex items-center justify-between text-xs font-bold text-slate-600 pt-1">
                <button
                  type="button"
                  onClick={() => setStep("details")}
                  className="hover:text-[#ff5a1f] cursor-pointer"
                >
                  Change Email
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  className="text-[#ff5a1f] hover:underline cursor-pointer"
                >
                  Resend 6-digit code
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
