"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Stamp, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { STAMP_POS_LABELS, type StampPositionType, type StampProfile } from "@/lib/phase4";

export default function StampSettingsSection() {
  const [stamps, setStamps] = useState<StampProfile[]>([]);
  const [title, setTitle] = useState("مُهر رسمی دفتر فنی");
  const [position, setPosition] = useState<StampPositionType>("BOTTOM_LEFT");
  const [includeDate, setIncludeDate] = useState(true);
  const [includeCode, setIncludeCode] = useState(true);
  const [flattenPdf, setFlattenPdf] = useState(true);
  const [removeBg, setRemoveBg] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    api
      .getStamps()
      .then((res) => setStamps(res.stamps || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErr("لطفاً تصویر PNG مُهر را انتخاب کنید.");
      return;
    }
    setUploading(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title.trim() || "مُهر رسمی");
      fd.append("default_position", position);
      fd.append("include_date", String(includeDate));
      fd.append("include_code", String(includeCode));
      fd.append("flatten_pdf", String(flattenPdf));
      fd.append("remove_bg", String(removeBg));
      await api.createStamp(fd);
      setFile(null);
      setMsg("پروفایل مُهر دیجیتال با موفقیت ذخیره شد.");
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا در آپلود مُهر");
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2 font-bold text-slate-900">
        <Stamp className="w-5 h-5 text-emerald-600" />
        <h2>مدیریت پروفایل‌های مُهر دیجیتال (فقط مدیر)</h2>
      </div>

      {msg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
          {err}
        </div>
      )}

      <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">عنوان مُهر</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">موقعیت پیش‌فرض</label>
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value as StampPositionType)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {Object.entries(STAMP_POS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">تصویر PNG مُهر</label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs cursor-pointer truncate">
            <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{file ? file.name : "انتخاب فایل PNG..."}</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={uploading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4" />}
          <span>افزودن مُهر</span>
        </button>

        <div className="sm:col-span-4 flex flex-wrap gap-4 text-xs text-slate-700 pt-1">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeDate} onChange={(e) => setIncludeDate(e.target.checked)} className="accent-emerald-600" />
            درج تاریخ کنار مُهر
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeCode} onChange={(e) => setIncludeCode(e.target.checked)} className="accent-emerald-600" />
            درج کد پرونده
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={flattenPdf} onChange={(e) => setFlattenPdf(e.target.checked)} className="accent-emerald-600" />
            Flatten و قفل‌سازی PDF
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="accent-emerald-600" />
            حذف خودکار پس‌زمینه سفید
          </label>
        </div>
      </form>

      {stamps.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          {stamps.map((s) => (
            <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-slate-900">{s.title}</div>
                <div className="text-slate-500">موقعیت: {STAMP_POS_LABELS[s.default_position] || s.default_position}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">
                فعال
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
