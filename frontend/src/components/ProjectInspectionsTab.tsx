"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  WifiOff,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  compressImage,
  type FieldInspection,
  type InspectionStatusType,
} from "@/lib/phase4";

const OFFLINE_KEY = "daftar_offline_inspections_v1";

interface OfflineItem {
  projectId: string;
  status: InspectionStatusType;
  summary: string;
  createdAt: string;
}

export default function ProjectInspectionsTab({
  projectId,
  onStatusChanged,
}: {
  projectId: string;
  onStatusChanged?: () => void;
}) {
  const [inspections, setInspections] = useState<FieldInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [status, setStatus] = useState<InspectionStatusType>("APPROVED_CONTINUE");
  const [summary, setSummary] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [offlineCount, setOfflineCount] = useState(0);

  const loadInspections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProjectInspections(projectId);
      setInspections(res.inspections || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت گزارش‌های بازدید");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const syncOfflineQueue = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.onLine) return;
    try {
      const raw = localStorage.getItem(OFFLINE_KEY);
      const list: OfflineItem[] = raw ? JSON.parse(raw) : [];
      if (list.length === 0) return;

      const remaining: OfflineItem[] = [];
      for (const item of list) {
        try {
          const fd = new FormData();
          fd.append("status", item.status);
          fd.append("summary", `[همگام‌سازی آفلاین] ${item.summary}`);
          await api.createInspection(item.projectId, fd);
        } catch {
          remaining.push(item);
        }
      }
      localStorage.setItem(OFFLINE_KEY, JSON.stringify(remaining));
      setOfflineCount(remaining.length);
      if (remaining.length < list.length) {
        setNotice("گزارش‌های بازدید آفلاین پس از اتصال به اینترنت همگام‌سازی شدند.");
        loadInspections();
      }
    } catch {}
  }, [loadInspections]);

  useEffect(() => {
    loadInspections();
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(OFFLINE_KEY);
        const list: OfflineItem[] = raw ? JSON.parse(raw) : [];
        setOfflineCount(list.length);
      } catch {}
      window.addEventListener("online", syncOfflineQueue);
      return () => window.removeEventListener("online", syncOfflineQueue);
    }
  }, [loadInspections, syncOfflineQueue]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    const compressed = await Promise.all(selected.map((f) => compressImage(f)));
    setPhotos((prev) => [...prev, ...compressed]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    setError(null);
    setNotice(null);

    if (typeof window !== "undefined" && !navigator.onLine) {
      const raw = localStorage.getItem(OFFLINE_KEY);
      const list: OfflineItem[] = raw ? JSON.parse(raw) : [];
      list.push({
        projectId,
        status,
        summary: summary.trim(),
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(OFFLINE_KEY, JSON.stringify(list));
      setOfflineCount(list.length);
      setSummary("");
      setPhotos([]);
      setVoiceFile(null);
      setNotice("اینترنت قطع است؛ گزارش در صف آفلاین ذخیره شد و با اتصال ارسال می‌شود.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("status", status);
      fd.append("summary", summary.trim());
      photos.forEach((p) => fd.append("photos", p));
      if (voiceFile) fd.append("voice", voiceFile);

      await api.createInspection(projectId, fd);
      setSummary("");
      setPhotos([]);
      setVoiceFile(null);
      setNotice("گزارش بازدید کارگاه با موفقیت ثبت شد.");
      await loadInspections();
      onStatusChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت گزارش بازدید");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFixPhoto = async (inspectionId: string, file: File | undefined) => {
    if (!file) return;
    const compressed = await compressImage(file);
    const fd = new FormData();
    fd.append("photo", compressed);
    fd.append("caption", "عکس رفع ایراد");
    try {
      await api.uploadInspectionFixPhoto(inspectionId, fd);
      setNotice("عکس رفع ایراد ثبت شد.");
      await loadInspections();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود عکس رفع ایراد");
    }
  };

  return (
    <div className="space-y-6">
      {offlineCount > 0 && (
        <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="w-4 h-4" />
            {offlineCount} گزارش در صف آفلاین منتظر اتصال اینترنت است.
          </span>
          <button
            type="button"
            onClick={syncOfflineQueue}
            className="underline cursor-pointer"
          >
            همگام‌سازی اکنون
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Mobile-friendly Site Inspection Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
      >
        <h3 className="text-base font-bold text-slate-900">ثبت سریع گزارش بازدید کارگاه</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setStatus("APPROVED_CONTINUE")}
            className={`p-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition ${
              status === "APPROVED_CONTINUE"
                ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                : "border-slate-200 text-slate-600"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>تایید و ادامه اجرا</span>
          </button>

          <button
            type="button"
            onClick={() => setStatus("REJECTED_FIX_REQUIRED")}
            className={`p-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition ${
              status === "REJECTED_FIX_REQUIRED"
                ? "bg-red-50 border-red-500 text-red-800"
                : "border-slate-200 text-slate-600"
            }`}
          >
            <XCircle className="w-4 h-4" />
            <span>رد و نیاز به اصلاح</span>
          </button>
        </div>

        <textarea
          required
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="خلاصه مشاهدات کارگاهی، آرماتوربندی، بتن‌ریزی یا ایرادات مشاهده‌شده..."
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
            <Camera className="w-4 h-4 text-emerald-600" />
            <span>افزودن عکس (فشرده‌سازی خودکار) {photos.length > 0 ? `(${photos.length})` : ""}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="sr-only"
              onChange={handlePhotoChange}
            />
          </label>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
            <Mic className="w-4 h-4 text-blue-600" />
            <span>{voiceFile ? voiceFile.name : "آپلود ویس کوتاه"}</span>
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => setVoiceFile(e.target.files?.[0] || null)}
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="ms-auto inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>ثبت بازدید</span>
          </button>
        </div>
      </form>

      {/* Inspections Timeline */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : inspections.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          هنوز گزارش بازدیدی برای این پروژه ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {inspections.map((ins) => {
            const approved = ins.status === "APPROVED_CONTINUE";
            return (
              <div
                key={ins.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full border ${
                      approved
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    {approved ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{approved ? "تایید و ادامه" : "رد و نیاز به اصلاح"}</span>
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date(ins.created_at).toLocaleDateString("fa-IR")}
                  </span>
                </div>

                <p className="text-sm text-slate-800 leading-relaxed">{ins.summary}</p>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>تعداد عکس‌ها: {ins.photos?.length || 0}</span>
                  {ins.voice_file_key && <span className="text-blue-700 font-medium">دارای فایل صوتی</span>}
                  {!approved && (
                    <label className="ms-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold cursor-pointer hover:bg-amber-100">
                      <Camera className="w-3.5 h-3.5" />
                      <span>آپلود عکس رفع ایراد</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleFixPhoto(ins.id, e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
