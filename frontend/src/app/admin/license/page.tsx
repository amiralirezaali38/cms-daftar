"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import type { LicenseStatus } from "@/lib/phase6";

export default function AdminLicensePage() {
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState("");
  const [domain, setDomain] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLicenseStatus();
      setStatus(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (typeof window !== "undefined") setDomain(window.location.hostname);
  }, [load]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await api.activateLicense(key.trim(), domain.trim());
      setStatus(res.status);
      setMsg(res.message);
      setKey("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا در فعال‌سازی لایسنس");
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          {status?.valid ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-red-600" />
          )}
          <h2 className="text-lg">وضعیت لایسنس سامانه</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <InfoRow label="وضعیت اعتبار" value={status?.valid ? "معتبر و فعال" : "نامعتبر / منقضی"} />
          <InfoRow label="حالت اعتبارسنجی" value={status?.mode || "—"} />
          <InfoRow label="پلن" value={status?.plan || "—"} />
          <InfoRow
            label="مهلت آفلاین ۱۴ روزه"
            value={status?.offline_grace_ok ? "برقرار" : "نیازمند اتصال"}
          />
          <InfoRow label="کلید لایسنس" value={status?.license_key || "—"} />
          <InfoRow
            label="تاریخ انقضا"
            value={
              status?.expires_at
                ? new Date(status.expires_at).toLocaleDateString("fa-IR")
                : "نامحدود / توسعه"
            }
          />
        </div>
      </section>

      <form onSubmit={handleActivate} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <KeyRound className="w-5 h-5 text-emerald-600" />
          <h3>فعال‌سازی یا تمدید لایسنس</h3>
        </div>
        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{msg}</div>}
        {err && <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">{err}</div>}
        <input
          required
          dir="ltr"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="PRO-PAYLOAD-HMAC8"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
        />
        <input
          dir="ltr"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="example.ir"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
        />
        <button type="submit" className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer">
          فعال‌سازی لایسنس
        </button>
      </form>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
      <span className="text-slate-500 text-xs">{label}</span>
      <span className="font-bold text-slate-900 text-xs font-mono">{value}</span>
    </div>
  );
}
