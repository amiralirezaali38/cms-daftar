"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Columns2,
  Download,
  Loader2,
  MapPin,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api } from "@/lib/api";
import type { DrawingDocument, DrawingPin } from "@/lib/phase3-types";

interface DrawingViewerProps {
  document: DrawingDocument;
  mode: "STAFF" | "CLIENT";
  canPin?: boolean;
  officeName?: string;
  showWatermark?: boolean;
  onClose: () => void;
  onPinsChanged?: () => void;
}

export default function DrawingViewer({
  document: doc,
  mode,
  canPin = true,
  officeName = "دفتر فنی",
  showWatermark = true,
  onClose,
  onPinsChanged,
}: DrawingViewerProps) {
  const versions = doc.versions || [];
  const [activeVersionId, setActiveVersionId] = useState(versions[0]?.id || "");
  const [compareMode, setCompareMode] = useState(false);
  const [pdfPinMode, setPdfPinMode] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [zoom, setZoom] = useState(1);

  const [pins, setPins] = useState<DrawingPin[]>([]);
  const [loadingPins, setLoadingPins] = useState(false);
  const [highlightedPinId, setHighlightedPinId] = useState<string | null>(null);

  // Pending new pin state
  const [draftPin, setDraftPin] = useState<{ x: number; y: number } | null>(null);
  const [draftComment, setDraftComment] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const activeIdx = Math.max(0, versions.findIndex((v) => v.id === activeVersionId));
  const activeVersion = versions[activeIdx] || versions[0];
  const prevVersion = activeIdx + 1 < versions.length ? versions[activeIdx + 1] : null;
  const isImage = activeVersion
    ? ["JPG", "JPEG", "PNG", "WEBP"].includes(activeVersion.file_ext.toUpperCase())
    : false;
  const isPDF = activeVersion ? activeVersion.file_ext.toUpperCase() === "PDF" : false;

  const loadPins = useCallback(async () => {
    if (!activeVersion) return;
    if (mode !== "STAFF") {
      setPins(activeVersion.pins || []);
      return;
    }
    setLoadingPins(true);
    try {
      const res = await api.getVersionPins(activeVersion.id);
      setPins(res.pins || []);
    } catch {
      setPins(activeVersion.pins || []);
    } finally {
      setLoadingPins(false);
    }
  }, [activeVersion, mode]);

  useEffect(() => {
    loadPins();
  }, [loadPins]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canPin || compareMode || !canvasRef.current) return;
    if (!isImage && !(isPDF && pdfPinMode)) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDraftPin({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
    setDraftComment("");
    setError(null);
  };

  const submitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVersion || !draftPin || !draftComment.trim()) return;
    setSavingPin(true);
    setError(null);
    try {
      const payload = {
        x_percent: draftPin.x,
        y_percent: draftPin.y,
        comment: draftComment.trim(),
        page_number: 1,
      };
      const res =
        mode === "STAFF"
          ? await api.createVersionPin(activeVersion.id, payload)
          : await api.lobbyCreatePin(activeVersion.id, payload);
      setPins((prev) => [...prev, res.pin]);
      setDraftPin(null);
      setDraftComment("");
      setHighlightedPinId(res.pin.id);
      onPinsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت پین روی نقشه");
    } finally {
      setSavingPin(false);
    }
  };

  const handleResolvePin = async (pinId: string) => {
    try {
      await api.resolvePin(pinId);
      setPins((prev) => prev.map((p) => (p.id === pinId ? { ...p, is_resolved: true } : p)));
      onPinsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در بستن پین");
    }
  };

  if (!activeVersion) return null;

  const fileUrl = api.getVersionFileUrl(activeVersion.id);
  const downloadUrl = api.getVersionFileUrl(activeVersion.id, { download: true });
  const prevUrl = prevVersion ? api.getVersionFileUrl(prevVersion.id) : "";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`نمایشگر نقشه ${doc.title}`}
    >
      <div className="bg-white w-full max-w-6xl h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header Toolbar */}
        <header className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">{doc.title}</h3>
            <select
              value={activeVersion.id}
              onChange={(e) => {
                setActiveVersionId(e.target.value);
                setDraftPin(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  نسخه {v.version_number} — {v.label || v.file_ext}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {isPDF && canPin && (
              <button
                type="button"
                onClick={() => {
                  setPdfPinMode((m) => !m);
                  setDraftPin(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  pdfPinMode
                    ? "bg-amber-700 text-white border-amber-500"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{pdfPinMode ? "حالت پین‌گذاری فعال (کلیک روی PDF)" : "پین‌گذاری روی PDF"}</span>
              </button>
            )}
            {prevVersion && isImage && (
              <button
                type="button"
                onClick={() => setCompareMode((c) => !c)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  compareMode
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>{compareMode ? "خروج از مقایسه" : "مقایسه با نسخه قبلی"}</span>
              </button>
            )}

            {isImage && (
              <div className="hidden sm:flex items-center gap-1 border border-slate-200 rounded-lg bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                  aria-label="کوچک‌نمایی"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono px-1.5">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                  className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                  aria-label="بزرگ‌نمایی"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            )}

            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">دانلود</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
              aria-label="بستن نمایشگر"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Canvas Area */}
          <div className="flex-1 bg-slate-900 overflow-auto p-3 sm:p-4 relative">
            <div className="min-w-full min-h-full flex items-start justify-center">
            {isImage ? (
              compareMode && prevVersion ? (
                <div className="relative inline-block max-w-full select-none overflow-hidden rounded-lg shadow-xl leading-none">
                  {/* After (current version) */}
                  <img
                    src={fileUrl}
                    alt="نسخه جدید"
                    className="max-h-[75vh] w-auto max-w-full block pointer-events-none"
                  />
                  {/* Before (previous version clipped by slider) */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                  >
                    <img
                      src={prevUrl}
                      alt="نسخه قبلی"
                      className="w-full h-full object-contain block pointer-events-none"
                    />
                  </div>
                  {/* Slider Handle */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-emerald-400 shadow pointer-events-none"
                    style={{ left: `${sliderPos}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPos}
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    aria-label="اسلایدر مقایسه قبل و بعد"
                    className="absolute inset-x-0 bottom-4 w-4/5 mx-auto accent-emerald-500 cursor-ew-resize"
                  />
                  <div className="absolute top-3 left-3 text-[11px] bg-black/70 text-white px-2 py-0.5 rounded">
                    نسخه {prevVersion.version_number} (قبل)
                  </div>
                  <div className="absolute top-3 right-3 text-[11px] bg-emerald-600/90 text-white px-2 py-0.5 rounded">
                    نسخه {activeVersion.version_number} (جدید)
                  </div>
                </div>
              ) : (
                <div
                  ref={canvasRef}
                  onClick={handleCanvasClick}
                  style={{ width: zoom === 1 ? "auto" : `${Math.round(zoom * 100)}%` }}
                  className={`relative inline-block leading-none max-w-none shrink-0 ${
                    canPin ? "cursor-crosshair" : ""
                  }`}
                >
                  <img
                    src={fileUrl}
                    alt={doc.title}
                    className={
                      zoom === 1
                        ? "max-h-[74vh] max-w-full w-auto h-auto rounded-lg shadow-2xl block select-none"
                        : "w-full h-auto rounded-lg shadow-2xl block select-none"
                    }
                    draggable={false}
                  />

                  {/* Dynamic RTL Office-Name Watermark Overlay (removed automatically upon final approval) */}
                  {showWatermark &&
                    doc.status !== "APPROVED" &&
                    activeVersion.status !== "APPROVED" &&
                    doc.category !== "CLIENT_DOC" && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg grid grid-cols-2 grid-rows-3 place-items-center"
                      >
                        {Array.from({ length: 6 }).map((_, i) => (
                          <span
                            key={i}
                            className="text-red-600/35 font-extrabold text-sm sm:text-xl -rotate-24 select-none whitespace-nowrap drop-shadow-sm"
                          >
                            {officeName} — پیش‌نویس
                          </span>
                        ))}
                      </div>
                    )}

                  {/* Existing Pins — positioned strictly by % of the exact image box */}
                  {pins.map((pin) => {
                    const isHighlighted = highlightedPinId === pin.id;
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHighlightedPinId(pin.id);
                        }}
                        style={{ left: `${pin.x_percent}%`, top: `${pin.y_percent}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-lg border-2 border-white transition-transform cursor-pointer z-10 touch-manipulation ${
                          pin.is_resolved
                            ? "bg-slate-600 text-white"
                            : isHighlighted
                            ? "bg-amber-700 text-white scale-125 ring-4 ring-amber-300/60"
                            : pin.author_type === "CLIENT"
                            ? "bg-red-600 text-white"
                            : "bg-emerald-600 text-white"
                        }`}
                        title={`#${pin.pin_number}: ${pin.comment}`}
                      >
                        {pin.pin_number}
                      </button>
                    );
                  })}

                  {/* Draft Pin */}
                  {draftPin && (
                    <div
                      style={{ left: `${draftPin.x}%`, top: `${draftPin.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-500 border-2 border-white text-white flex items-center justify-center text-xs font-bold shadow-xl animate-pulse z-20"
                    >
                      +
                    </div>
                  )}
                </div>
              )
            ) : isPDF ? (
              <div
                ref={canvasRef}
                onClick={handleCanvasClick}
                className={`relative w-full max-w-3xl aspect-[1/1.414] rounded-lg overflow-hidden bg-white shadow-2xl ${
                  pdfPinMode ? "cursor-crosshair" : ""
                }`}
              >
                <iframe
                  src={fileUrl}
                  title={doc.title}
                  className={`absolute inset-0 w-full h-full border-0 ${pdfPinMode ? "pointer-events-none" : ""}`}
                />

                {/* Transparent Pin Overlay when PDF Pin Mode is active */}
                {pdfPinMode && (
                  <div className="absolute inset-0 bg-amber-500/5 border-2 border-dashed border-amber-400 pointer-events-none">
                    <span className="absolute top-3 right-3 text-xs font-bold bg-amber-700 text-white px-2.5 py-1 rounded-lg shadow">
                      روی هر نقطه از نقشه کلیک کنید تا پین ثبت شود
                    </span>
                  </div>
                )}

                {/* Render Existing Pins on top of PDF — fixed A4 aspect preserves % coordinates */}
                {pins.map((pin) => {
                  const isHighlighted = highlightedPinId === pin.id;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHighlightedPinId(pin.id);
                      }}
                      style={{ left: `${pin.x_percent}%`, top: `${pin.y_percent}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-lg border-2 border-white transition-transform cursor-pointer z-10 touch-manipulation ${
                        pin.is_resolved
                          ? "bg-slate-600 text-white"
                          : isHighlighted
                          ? "bg-amber-700 text-white scale-125 ring-4 ring-amber-300/60"
                          : pin.author_type === "CLIENT"
                          ? "bg-red-600 text-white"
                          : "bg-emerald-600 text-white"
                      }`}
                      title={`#${pin.pin_number}: ${pin.comment}`}
                    >
                      {pin.pin_number}
                    </button>
                  );
                })}

                {draftPin && (
                  <div
                    style={{ left: `${draftPin.x}%`, top: `${draftPin.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-500 border-2 border-white text-white flex items-center justify-center text-xs font-bold shadow-xl animate-pulse z-20"
                  >
                    +
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-800 text-slate-200 rounded-2xl p-8 text-center space-y-3 my-auto">
                <p className="text-sm font-medium">
                  پیش‌نمایش مستقیم برای فرمت <strong>{activeVersion.file_ext}</strong> پشتیبانی
                  نمی‌شود.
                </p>
                <a
                  href={downloadUrl}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                >
                  <Download className="w-4 h-4" />
                  <span>دانلود فایل ({activeVersion.file_name})</span>
                </a>
              </div>
            )}
            </div>
          </div>

          {/* Pins Sidebar */}
          <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-r border-slate-200 bg-white flex flex-col max-h-64 lg:max-h-full">
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>پین‌ها و کامنت‌ها ({pins.length})</span>
              </div>
              {canPin && (isImage || isPDF) && (
                <span className="text-[11px] text-slate-500">
                  {isPDF && !pdfPinMode ? "دکمه پین‌گذاری را بزنید" : "روی نقشه کلیک کنید"}
                </span>
              )}
            </div>

            {error && (
              <div className="m-3 p-2.5 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>
            )}

            {/* New Pin Form */}
            {draftPin && (
              <form
                onSubmit={submitPin}
                className="p-3 border-b border-amber-200 bg-amber-50/70 space-y-2"
              >
                <div className="text-xs font-semibold text-amber-900">
                  ثبت پین جدید (X: {draftPin.x}% / Y: {draftPin.y}%)
                </div>
                <textarea
                  rows={2}
                  required
                  value={draftComment}
                  onChange={(e) => setDraftComment(e.target.value)}
                  placeholder="توضیح یا اصلاحیه مد نظر روی این نقطه..."
                  className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setDraftPin(null)}
                    className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={savingPin}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {savingPin ? "در حال ثبت..." : "ثبت پین"}
                  </button>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {loadingPins ? (
                <div className="py-6 flex justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                </div>
              ) : pins.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  هنوز هیچ پینی روی این نسخه ثبت نشده است.
                </p>
              ) : (
                pins.map((pin) => {
                  const isHighlighted = highlightedPinId === pin.id;
                  return (
                    <div
                      key={pin.id}
                      onClick={() => setHighlightedPinId(pin.id)}
                      className={`p-3 rounded-xl border text-xs cursor-pointer transition space-y-1.5 ${
                        isHighlighted
                          ? "border-amber-400 bg-amber-50/50"
                          : pin.is_resolved
                          ? "border-slate-100 bg-slate-50 opacity-70"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-slate-800">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] text-white flex items-center justify-center ${
                              pin.is_resolved
                                ? "bg-slate-400"
                                : pin.author_type === "CLIENT"
                                ? "bg-red-600"
                                : "bg-emerald-600"
                            }`}
                          >
                            {pin.pin_number}
                          </span>
                          <span>{pin.author_name}</span>
                        </span>
                        {pin.is_resolved ? (
                          <span className="text-[10px] text-emerald-700 font-semibold">بسته‌شده</span>
                        ) : (
                          mode === "STAFF" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleResolvePin(pin.id);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>بستن</span>
                            </button>
                          )
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">{pin.comment}</p>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
