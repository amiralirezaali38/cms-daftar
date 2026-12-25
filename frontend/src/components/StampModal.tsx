"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Stamp, X } from "lucide-react";
import { api } from "@/lib/api";
import type { DrawingDocument } from "@/lib/phase3-types";
import { STAMP_POS_LABELS, type StampPositionType, type StampProfile } from "@/lib/phase4";

interface StampModalProps {
  document: DrawingDocument;
  onClose: () => void;
  onSuccess: () => void;
}

export default function StampModal({ document: doc, onClose, onSuccess }: StampModalProps) {
  const [stamps, setStamps] = useState<StampProfile[]>([]);
  const [selectedStampId, setSelectedStampId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState(doc.versions?.[0]?.id || "");
  const [position, setPosition] = useState<StampPositionType>("BOTTOM_LEFT");
  const [pages, setPages] = useState("all");
  const [flatten, setFlatten] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getStamps()
      .then((res) => {
        const list = res.stamps || [];
        setStamps(list);
        if (list.length > 0) {
          setSelectedStampId(list[0].id);
          setPosition(list[0].default_position);
          setFlatten(list[0].flatten_pdf);
        }
      })
      .catch(() => {});
  }, []);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVersionId) return;
    setApplying(true);
    setError(null);
    setDoneMsg(null);
    try {
      const res = await api.applyStampToVersion(selectedVersionId, {
        stamp_profile_id: selectedStampId || undefined,
        position,
        pages,
        flatten,
      });
      setDoneMsg(
        res.pdfcpu_applied
          ? "مُهر دیجیتال با pdfcpu روی PDF اعمال و نسخه نهایی ثبت شد."
          : "نسخه نهایی مُهرشده ثبت شد (برای ادغام گرافیکی روی PDF، ابزار pdfcpu روی سرور Docker نصب شود)."
      );
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در اعمال مُهر دیجیتال");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="مُهر زدن و انتشار نهایی"
    >
      <form
        onSubmit={handleApply}
        className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Stamp className="w-5 h-5 text-emerald-600" />
            <h3>مُهر زدن و انتشار نهایی</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-500">سند: {doc.title}</p>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}
        {doneMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{doneMsg}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700">نسخه مبنا</label>
          <select
            value={selectedVersionId}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {(doc.versions || []).map((v) => (
              <option key={v.id} value={v.id}>
                نسخه {v.version_number} — {v.label || v.file_ext}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700">پروفایل مُهر</label>
          <select
            value={selectedStampId}
            onChange={(e) => setSelectedStampId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {stamps.length === 0 ? (
              <option value="">ابتدا در تنظیمات یک مُهر PNG ثبت کنید</option>
            ) : (
              stamps.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">موقعیت مُهر</label>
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

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">بازه صفحات</label>
            <input
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              dir="ltr"
              placeholder="all / 1 / 1-3"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={flatten}
            onChange={(e) => setFlatten(e.target.checked)}
            className="w-4 h-4 accent-emerald-600"
          />
          <span>Flatten و قفل‌سازی خروجی نهایی (حفظ نسخه خام در آرشیو)</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={applying}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4" />}
            <span>اعمال مُهر و انتشار</span>
          </button>
        </div>
      </form>
    </div>
  );
}
