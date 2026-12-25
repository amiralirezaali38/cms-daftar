"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Download, FileUp, Handshake, KeyRound, Loader2, Phone, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { SPECIALTY_LABELS, type PartnerSpecialty } from "@/lib/phase5";

export default function PartnerLobbyPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [data, setData] = useState<{
    assignment: {
      id: string;
      status: string;
      manager_note?: string;
      output_file_name?: string;
      arch_changed_alert?: boolean;
    };
    partner_name: string;
    specialty: PartnerSpecialty;
    base_files?: Array<{
      version_id: string;
      title: string;
      file_name: string;
      standard_file_name?: string;
      file_ext: string;
      version_number: number;
    }>;
    project: { code: string; title: string; usage_type: string };
  } | null>(null);

  // OTP Verification state
  const [verified, setVerified] = useState(false);
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api
      .getPartnerLobby(token)
      .then((res) => {
        setData(res);
        setVerified(true);
        setLoading(false);
      })
      .catch(() => {
        // Server enforces OTP cookie; show OTP verification form cleanly
        setVerified(false);
        setLoading(false);
      });
  }, [token]);

  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpLoading(true);
    setError(null);
    try {
      const res = await api.requestPartnerOTP(token, phone.trim());
      setOtpSent(true);
      setDevCode(res.dev_code || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "شماره موبایل با مشخصات همکار مطابقت ندارد");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpLoading(true);
    setError(null);
    try {
      await api.verifyPartnerOTP(token, phone.trim(), otpCode.trim());
      const res = await api.getPartnerLobby(token);
      setData(res);
      setVerified(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "کد تایید اشتباه است");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("partner_note", note.trim());
      const res = await api.uploadPartnerOutput(token, fd);
      setDoneMsg(res.message);
      setFile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در آپلود خروجی");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-md w-full text-center text-sm text-red-700">
          {error || "لینک لابی مهندس همکار معتبر نیست."}
        </div>
      </main>
    );
  }

  if (!verified || !data) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center mx-auto">
              <Handshake className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">ورود امن مهندس همکار</h1>
            <p className="text-xs text-slate-500">
              {data.partner_name} ({SPECIALTY_LABELS[data.specialty]}) — {data.project.code}
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {!otpSent ? (
            <form onSubmit={handleRequestOTP} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">شماره موبایل ثبت‌شده</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09121111001"
                    className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2.5 text-sm text-left"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 disabled:opacity-60 cursor-pointer"
              >
                {otpLoading ? "در حال ارسال کد..." : "ارسال کد تایید پیامکی (OTP)"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP} className="space-y-4">
              {devCode && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs text-center">
                  کد تایید حالت تست (Dev Mode): <strong className="font-mono text-sm">{devCode}</strong>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">کد ۶ رقمی ارسال‌شده</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    dir="ltr"
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2.5 text-sm text-left font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {otpLoading ? "در حال بررسی..." : "تایید کد و ورود به لابی"}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <div className="bg-purple-600 text-white rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm sm:text-base font-extrabold shadow-sm">
            <Handshake className="w-5 h-5 shrink-0" />
            <span>موضوع ارجاع: {SPECIALTY_LABELS[data.specialty]}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{data.project.title}</h1>
          <p className="text-xs text-slate-500">
            همکار: <strong>{data.partner_name}</strong> • کد پرونده: <span className="font-mono">{data.project.code}</span>
          </p>
          {data.assignment.arch_changed_alert && (
            <div className="p-3.5 rounded-xl bg-red-50 border-2 border-red-400 text-red-900 text-xs font-bold">
              هشدار مهم: نسخه نقشه معماری مبنا تغییر کرده است! لطفاً آخرین فایل پایه را بررسی و خروجی خود را به‌روزرسانی کنید.
            </div>
          )}
          {data.assignment.manager_note && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 mt-2">
              توضیحات مدیر: {data.assignment.manager_note}
            </div>
          )}
        </header>

        {doneMsg && (
          <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{doneMsg}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}

        {/* Auto-attached Phase 1 / Architectural base files for editing */}
        {data.base_files && data.base_files.length > 0 && (
          <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-blue-900">فایل‌های پایه معماری (فاز ۱ — آماده ویرایش)</h2>
            <div className="space-y-2">
              {data.base_files.map((bf) => (
                <div key={bf.version_id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-blue-50/50 border border-blue-100 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{bf.title}</div>
                    <div className="text-slate-500">نسخه {bf.version_number} • {bf.file_ext}</div>
                  </div>
                  <a
                    href={api.getVersionFileUrl(bf.version_id, { download: true, partnerToken: token })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود</span>
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">ارسال فایل خروجی</h2>
            <p className="text-xs text-slate-500">فقط فایل‌های اتوکد (<strong>.dwg / .dxf</strong>) یا <strong>.pdf</strong> پذیرفته می‌شود.</p>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-700 cursor-pointer hover:bg-slate-100">
            <FileUp className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="truncate">{file ? file.name : "انتخاب فایل خروجی (فقط DWG / DXF / PDF)..."}</span>
            <input
              type="file"
              accept=".dwg,.dxf,.pdf,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (f) {
                  const ext = f.name.split(".").pop()?.toLowerCase() || "";
                  if (!["dwg", "dxf", "pdf"].includes(ext)) {
                    setError("فقط فایل اتوکد (DWG / DXF) یا PDF مجاز است.");
                    setFile(null);
                    return;
                  }
                }
                setError(null);
                setFile(f);
              }}
            />
          </label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="یادداشت برای مدیر دفتر..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!file || uploading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>ارسال و تحویل خروجی</span>
          </button>
        </form>
      </div>
    </main>
  );
}
