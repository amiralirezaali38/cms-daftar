"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Building2, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, LogIn } from "lucide-react";
import { api } from "@/lib/api";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justInitialized = searchParams.get("initialized") === "1";

  const [mode, setMode] = useState<"login" | "forgot-request" | "forgot-reset">("login");

  // Login state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password state
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getSetupStatus()
      .then((res) => {
        if (active && !res.is_initialized) {
          router.replace("/setup");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await api.login(username.trim(), password);
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "نام کاربری یا رمز عبور اشتباه است.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setDevCode(null);
    setLoading(true);
    try {
      const res = await api.forgotPassword(identifier.trim());
      setNotice(res.message);
      if (res.dev_code) setDevCode(res.dev_code);
      setMode("forgot-reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ارسال کد بازیابی رمز");
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 6) {
      setError("رمز عبور جدید باید حداقل ۶ کاراکتر باشد.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("تکرار رمز عبور جدید با رمز جدید مطابقت ندارد.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPassword({
        identifier: identifier.trim(),
        code: otpCode.trim(),
        new_password: newPassword,
      });
      setNotice(res.message);
      setPassword("");
      setOtpCode("");
      setNewPassword("");
      setConfirmPassword("");
      setDevCode(null);
      setMode("login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر رمز عبور");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-100">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-600/20">
            {mode === "login" ? <Building2 className="w-7 h-7" /> : <KeyRound className="w-7 h-7" />}
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === "login" ? "ورود به پنل مدیریت دفتر فنی" : "بازیابی رمز عبور مدیر"}
          </h1>
          <p className="text-sm text-slate-500">
            {mode === "login"
              ? "نام کاربری و رمز عبور خود را وارد نمایید"
              : mode === "forgot-request"
              ? "نام کاربری یا شماره موبایل ثبت‌شده را وارد کنید تا کد تایید ارسال شود"
              : "کد ۶ رقمی ارسال‌شده و رمز عبور جدید خود را وارد کنید"}
          </p>
        </div>

        {justInitialized && mode === "login" && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>سامانه با موفقیت راه‌اندازی شد. اکنون می‌توانید وارد شوید.</span>
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {devCode && mode === "forgot-reset" && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold text-center">
            کد تست حالت توسعه (Dev OTP): <span className="font-mono text-sm font-extrabold">{devCode}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-username" className="block text-sm font-medium text-slate-700">
                نام کاربری یا شماره موبایل
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                dir="ltr"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
                placeholder="admin یا 09123456789"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                  رمز عبور
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setIdentifier(username);
                    setMode("forgot-request");
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  رمز عبور را فراموش کرده‌اید؟
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm text-left"
                  placeholder="••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 shadow-sm shadow-emerald-600/20 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{loading ? "در حال بررسی..." : "ورود به داشبورد"}</span>
            </button>
          </form>
        )}

        {mode === "forgot-request" && (
          <form onSubmit={handleForgotRequest} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="forgot-id" className="block text-sm font-medium text-slate-700">
                نام کاربری یا شماره موبایل
              </label>
              <input
                id="forgot-id"
                type="text"
                dir="ltr"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin یا 09123456789"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              <span>{loading ? "در حال ارسال کد..." : "ارسال کد تایید ۶ رقمی"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode("login");
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به صفحه ورود</span>
            </button>
          </form>
        )}

        {mode === "forgot-reset" && (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-code" className="block text-sm font-medium text-slate-700">
                کد تایید ۶ رقمی
              </label>
              <input
                id="reset-code"
                type="text"
                dir="ltr"
                inputMode="numeric"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-center font-mono tracking-widest"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-new-pass" className="block text-sm font-medium text-slate-700">
                رمز عبور جدید (حداقل ۶ کاراکتر)
              </label>
              <input
                id="reset-new-pass"
                type="password"
                dir="ltr"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-pass" className="block text-sm font-medium text-slate-700">
                تکرار رمز عبور جدید
              </label>
              <input
                id="reset-confirm-pass"
                type="password"
                dir="ltr"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{loading ? "در حال ثبت..." : "ثبت رمز عبور جدید"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode("login");
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به صفحه ورود</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
