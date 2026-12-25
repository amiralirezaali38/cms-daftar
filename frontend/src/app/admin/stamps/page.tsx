"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Stamp, Upload } from "lucide-react";
import { api } from "@/lib/api";
import type { StampProfile } from "@/lib/phase4";

export default function AdminStampsPage() {
  const [stamps, setStamps] = useState<StampProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("مُهر رسمی دفتر فنی");
  const [position, setPosition] = useState("BOTTOM_RIGHT");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getStamps();
      setStamps(res.stamps || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت لیست مُهرها");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title);
      fd.append("default_position", position);
      fd.append("include_date", "true");
      fd.append("include_code", "true");
      fd.append("flatten_pdf", "true");
      await api.createStamp(fd);
      setFile(null);
      setNotice("پروفایل مُهر دیجیتال با موفقیت ذخیره شد. پس از صدور پروانه می‌توانید روی نقشه‌ها مُهر بزنید.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره مُهر دیجیتال");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-2">
        <Stamp className="w-6 h-6 text-amber-600" />
        <h2 className="text-xl font-bold text-slate-900">مدیریت مُهر دیجیتال رسمی</h2>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">عنوان مُهر</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">موقعیت پیش‌فرض روی PDF</label>
            <select value={position} onChange={(e) => setPosition(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="BOTTOM_RIGHT">پایین راست</option>
              <option value="BOTTOM_LEFT">پایین چپ</option>
              <option value="BOTTOM_CENTER">پایین وسط</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-700 cursor-pointer">
          <Upload className="w-4 h-4 text-emerald-600" />
          <span>{file ? file.name : "انتخاب تصویر PNG مُهر (حذف خودکار پس‌زمینه سفید)..."}</span>
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <button type="submit" disabled={saving || !file} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
          {saving ? "در حال ذخیره..." : "ثبت مُهر دیجیتال"}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900">مُهرهای ثبت‌شده ({stamps.length})</h3>
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        ) : stamps.length === 0 ? (
          <p className="text-xs text-slate-500">هنوز مُهری ثبت نشده است.</p>
        ) : (
          stamps.map((s) => (
            <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-slate-900">{s.title}</div>
                <div className="text-slate-500">موقعیت: {s.default_position} • Flatten: {s.flatten_pdf ? "فعال" : "خاموش"}</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">فعال</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
