"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Eye,
  FileUp,
  Loader2,
  MapPin,
  Stamp,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { DOC_CATEGORY_META, DOC_STATUS_META, DOC_VISIBILITY_META, formatBytes } from "@/lib/phase3";
import type { DocumentCategory, DocumentVisibility, DrawingDocument } from "@/lib/phase3-types";
import DrawingViewer from "./DrawingViewer";
import StampModal from "./StampModal";

export default function ProjectDocumentsTab({
  projectId,
  permitApproved = false,
  steps = [],
}: {
  projectId: string;
  permitApproved?: boolean;
  steps?: Array<{ id: string; title: string }>;
}) {
  const [docs, setDocs] = useState<DrawingDocument[]>([]);
  const [maxFree, setMaxFree] = useState(3);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sendingMsgKey, setSendingMsgKey] = useState<string | null>(null);
  const [messengers, setMessengers] = useState({ telegram: false, eitaa: false, whatsapp: false });

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        const s = res.settings || {};
        setMessengers({
          telegram: Boolean(s["modules.telegram"]),
          eitaa: Boolean(s["modules.eitaa"]),
          whatsapp: Boolean(s["modules.whatsapp"]),
        });
      })
      .catch(() => {});
  }, []);

  const handleSendMessenger = async (versionId: string, channel: "TELEGRAM" | "EITAA" | "WHATSAPP") => {
    setSendingMsgKey(`${versionId}-${channel}`);
    setError(null);
    setNotice(null);
    try {
      const res = await api.sendToMessenger({ project_id: projectId, version_id: versionId, channel });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ارسال به پیام‌رسان");
    } finally {
      setSendingMsgKey(null);
    }
  };

  // Upload form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("PLAN");
  const [visibility, setVisibility] = useState<DocumentVisibility>("CLIENT");
  const [stepId, setStepId] = useState("");
  const [file, setFile] = useState<File | null>(null);

  // Viewer, Stamp & Revision Upload modals
  const [viewerDoc, setViewerDoc] = useState<DrawingDocument | null>(null);
  const [stampDoc, setStampDoc] = useState<DrawingDocument | null>(null);
  const [revModal, setRevModal] = useState<{ doc: DrawingDocument; file: File } | null>(null);
  const [revLabel, setRevLabel] = useState("");
  const [revChangeType, setRevChangeType] = useState<"MINOR" | "REDESIGN">("MINOR");
  const [revChangelog, setRevChangelog] = useState("");
  const [uploadingRev, setUploadingRev] = useState(false);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProjectDocuments(projectId);
      setDocs(res.documents || []);
      setMaxFree(res.max_free_revisions ?? 3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت نقشه‌ها");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleUploadNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("لطفاً یک فایل انتخاب کنید.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title.trim() || file.name);
      fd.append("category", category);
      fd.append("visibility", visibility);
      if (stepId) fd.append("step_id", stepId);
      await api.uploadDocument(projectId, fd);
      setTitle("");
      setFile(null);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود نقشه");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadRevision = (doc: DrawingDocument, f: File | undefined) => {
    if (!f) return;
    setError(null);
    setRevLabel(`نسخه ${(doc.versions?.length || 1) + 1} - اصلاحیه`);
    setRevChangeType("MINOR");
    setRevChangelog("");
    setRevModal({ doc, file: f });
  };

  const submitRevisionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revModal) return;
    setUploadingRev(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", revModal.file);
    fd.append("label", revLabel.trim());
    fd.append("change_type", revChangeType);
    fd.append("changelog", revChangelog.trim());
    try {
      await api.uploadDocumentVersion(revModal.doc.id, fd);
      setRevModal(null);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود نسخه جدید");
    } finally {
      setUploadingRev(false);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Upload Box */}
      <form
        onSubmit={handleUploadNew}
        className="bg-white border border-dashed border-emerald-300 rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-3 space-y-1">
          <label className="text-xs font-medium text-slate-700">عنوان نقشه / مدرک</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: پلان معماری طبقه اول"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-3 space-y-1">
          <label className="text-xs font-medium text-slate-700">مرحله مرتبط</label>
          <select
            value={stepId}
            onChange={(e) => setStepId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            <option value="">بدون مرحله خاص</option>
            {steps.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 space-y-1">
          <label className="text-xs font-medium text-slate-700">دسته‌بندی</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            {Object.entries(DOC_CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 space-y-1">
          <label className="text-xs font-medium text-slate-700">سطح نمایش</label>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            <option value="CLIENT">کارفرما</option>
            <option value="CONTRACTOR">مهمان / پیمانکار</option>
            <option value="INTERNAL">داخلی دفتر</option>
          </select>
        </div>
        <div className="sm:col-span-9 space-y-1">
          <label className="text-xs font-medium text-slate-700">فایل نقشه</label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-100 truncate">
            <FileUp className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{file ? file.name : "انتخاب فایل..."}</span>
            <input
              type="file"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={uploading}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>آپلود</span>
          </button>
        </div>
      </form>

      {/* Documents List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : docs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          هنوز هیچ نقشه یا مدرکی برای این پروژه بارگذاری نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((doc) => {
            const st = DOC_STATUS_META[doc.status] || DOC_STATUS_META.PENDING_REVIEW;
            const vis = DOC_VISIBILITY_META[doc.visibility] || DOC_VISIBILITY_META.CLIENT;
            const exceeded = doc.revision_count >= maxFree;
            const latestVer = doc.versions?.[0];
            return (
              <div
                key={doc.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-sm">{doc.title}</h4>
                    <span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                      {DOC_CATEGORY_META[doc.category] || doc.category}
                    </span>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${vis.badgeClass}`}>
                      {vis.label}
                    </span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${st.badgeClass}`}>
                      {st.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>تعداد نسخه: {doc.versions?.length || 0}</span>
                    <span className={exceeded ? "text-red-600 font-semibold inline-flex items-center gap-1" : ""}>
                      {exceeded && <AlertTriangle className="w-3.5 h-3.5" />}
                      اصلاحیه: {doc.revision_count} / {maxFree} رایگان
                    </span>
                    {doc.open_pins_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <MapPin className="w-3.5 h-3.5" />
                        {doc.open_pins_count} پین باز
                      </span>
                    )}
                    {latestVer && <span>{formatBytes(latestVer.file_size)}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {doc.category === "CLIENT_DOC" ? (
                    <>
                      <a
                        href={latestVer ? api.getVersionFileUrl(latestVer.id) : "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>مشاهده مدرک</span>
                      </a>
                      {doc.status !== "APPROVED" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.reviewClientKYC(doc.id, "APPROVE");
                            await loadDocs();
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          <span>تایید مدرک</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm("آیا از رد و حذف کامل این مدرک مطمئن هستید؟ کارفرما باید دوباره آن را آپلود کند.")) return;
                          await api.reviewClientKYC(doc.id, "REJECT");
                          await loadDocs();
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                      >
                        <span>رد و حذف</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setViewerDoc(doc)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>نمایش و پین‌ها</span>
                      </button>

                      {doc.status === "PENDING_REVIEW" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.reviewClientKYC(doc.id, "APPROVE");
                            await loadDocs();
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          <span>تایید و ادامه مرحله</span>
                        </button>
                      )}

                      {(permitApproved || doc.category === "PERMIT") && (
                        <button
                          type="button"
                          onClick={() => setStampDoc(doc)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                        >
                          <Stamp className="w-3.5 h-3.5" />
                          <span>مُهر زدن نهایی</span>
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>نسخه جدید (اصلاحیه)</span>
                        <input
                          type="file"
                          className="sr-only"
                          onChange={(e) => handleUploadRevision(doc, e.target.files?.[0])}
                        />
                      </label>

                      {latestVer && messengers.telegram && (
                        <button
                          type="button"
                          disabled={sendingMsgKey === `${latestVer.id}-TELEGRAM`}
                          onClick={() => handleSendMessenger(latestVer.id, "TELEGRAM")}
                          className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-300 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                        >
                          ارسال به تلگرام
                        </button>
                      )}
                      {latestVer && messengers.eitaa && (
                        <button
                          type="button"
                          disabled={sendingMsgKey === `${latestVer.id}-EITAA`}
                          onClick={() => handleSendMessenger(latestVer.id, "EITAA")}
                          className="px-3 py-2 rounded-xl bg-orange-50 border border-orange-300 text-orange-800 text-xs font-bold hover:bg-orange-100 cursor-pointer"
                        >
                          ارسال به ایتا
                        </button>
                      )}
                      {latestVer && messengers.whatsapp && (
                        <button
                          type="button"
                          disabled={sendingMsgKey === `${latestVer.id}-WHATSAPP`}
                          onClick={() => handleSendMessenger(latestVer.id, "WHATSAPP")}
                          className="px-3 py-2 rounded-xl bg-green-50 border border-green-300 text-green-800 text-xs font-bold hover:bg-green-100 cursor-pointer"
                        >
                          ارسال به واتساپ
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewerDoc && (
        <DrawingViewer
          document={viewerDoc}
          mode="STAFF"
          onClose={() => setViewerDoc(null)}
          onPinsChanged={loadDocs}
        />
      )}

      {stampDoc && (
        <StampModal
          document={stampDoc}
          onClose={() => setStampDoc(null)}
          onSuccess={loadDocs}
        />
      )}

      {revModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitRevisionModal} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              آپلود نسخه جدید: {revModal.doc.title}
            </h3>
            <p className="text-xs text-slate-500">
              فایل انتخاب‌شده: <strong className="font-mono">{revModal.file.name}</strong> (نام استاندارد به‌صورت خودکار تولید می‌شود)
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">برچسب نسخه</label>
              <input
                required
                value={revLabel}
                onChange={(e) => setRevLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">نوع تغییر</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRevChangeType("MINOR")}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    revChangeType === "MINOR" ? "bg-emerald-50 border-emerald-400 text-emerald-800" : "border-slate-200 text-slate-600"
                  }`}
                >
                  اصلاح جزئی (Minor)
                </button>
                <button
                  type="button"
                  onClick={() => setRevChangeType("REDESIGN")}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    revChangeType === "REDESIGN" ? "bg-red-50 border-red-400 text-red-800" : "border-slate-200 text-slate-600"
                  }`}
                >
                  بازطراحی کلی (Redesign)
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">شرح تغییرات (Changelog)</label>
              <textarea
                rows={3}
                value={revChangelog}
                onChange={(e) => setRevChangelog(e.target.value)}
                placeholder="تغییرات اعمال‌شده در این نسخه را بنویسید..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs text-slate-700 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={uploadingRev}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {uploadingRev ? "در حال آپلود..." : "ثبت نسخه جدید"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
