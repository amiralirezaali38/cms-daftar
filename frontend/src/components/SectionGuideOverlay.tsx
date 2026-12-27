"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles, X, CheckCircle2, Lightbulb } from "lucide-react";
import {
  getGuideForPath,
  hasSeenGuide,
  markGuideSeen,
  type SectionGuideDef,
} from "@/lib/section-guides";

export default function SectionGuideOverlay({ pathname }: { pathname: string }) {
  const [guide, setGuide] = useState<SectionGuideDef | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [celebrating, setCelebrating] = useState(false);

  // Auto-open once per section on first visit
  useEffect(() => {
    const found = getGuideForPath(pathname);
    if (!found) {
      setGuide(null);
      return;
    }
    if (!hasSeenGuide(found.id)) {
      const t = setTimeout(() => {
        setStepIdx(0);
        setCelebrating(false);
        setGuide(found);
      }, 380);
      return () => clearTimeout(t);
    } else {
      setGuide(null);
    }
  }, [pathname]);

  // Allow manual replay from sidebar "مشاهده مجدد راهنما" button
  useEffect(() => {
    const onReplay = () => {
      const found = getGuideForPath(pathname);
      if (found) {
        setStepIdx(0);
        setCelebrating(false);
        setGuide(found);
      }
    };
    window.addEventListener("daftar-replay-section-guide", onReplay);
    return () => window.removeEventListener("daftar-replay-section-guide", onReplay);
  }, [pathname]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!guide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
      else if (e.key === "ArrowLeft") {
        if (stepIdx < guide.steps.length - 1) setStepIdx((i) => i + 1);
      } else if (e.key === "ArrowRight") {
        if (stepIdx > 0) setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guide, stepIdx]);

  if (!guide) return null;

  const currentStep = guide.steps[stepIdx] || guide.steps[0];
  const isLast = stepIdx === guide.steps.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / guide.steps.length) * 100);

  const handleClose = () => {
    markGuideSeen(guide.id);
    setGuide(null);
  };

  const handleFinish = () => {
    markGuideSeen(guide.id);
    setCelebrating(true);
    setTimeout(() => {
      setGuide(null);
      setCelebrating(false);
    }, 520);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-slate-950/55 backdrop-blur-sm animate-[guideFadeIn_240ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={guide.title}
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-white border border-slate-200/80 shadow-2xl overflow-hidden animate-[guidePopIn_380ms_cubic-bezier(0.22,1,0.36,1)]">
        {/* Animated Gradient Hero */}
        <div className={`relative bg-gradient-to-l ${guide.gradient} text-white px-6 pt-6 pb-7 overflow-hidden`}>
          {/* Soft floating glow circles */}
          <div className="pointer-events-none absolute -top-10 -left-10 w-36 h-36 rounded-full bg-white/15 blur-2xl animate-pulse" />
          <div className="pointer-events-none absolute -bottom-12 -right-8 w-40 h-40 rounded-full bg-black/10 blur-2xl" />

          <button
            type="button"
            onClick={handleClose}
            aria-label="بستن راهنما"
            className="absolute top-4 left-4 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-3xl shadow-lg animate-[guideFloat_3s_ease-in-out_infinite] shrink-0">
              {guide.emoji}
            </div>
            <div className="space-y-1 pl-6">
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                <Sparkles className="w-3 h-3" />
                <span>راهنمای سریع این بخش (فقط همین یک‌بار)</span>
              </div>
              <h2 className="text-lg font-extrabold leading-snug">{guide.title}</h2>
              <p className="text-xs text-white/90">{guide.subtitle}</p>
            </div>
          </div>

          {/* Animated progress bar */}
          <div className="mt-5 h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step Content with smooth slide transition */}
        <div key={`${guide.id}-${stepIdx}`} className="p-6 space-y-4 animate-[guideStepIn_320ms_cubic-bezier(0.22,1,0.36,1)]">
          <div className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
              {stepIdx + 1}
            </span>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">{currentStep.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{currentStep.description}</p>
            </div>
          </div>

          {currentStep.tip && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-amber-950 text-xs leading-relaxed">
              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">نکته طلایی: </strong>
                {currentStep.tip}
              </div>
            </div>
          )}

          {/* Step Dots + Action Buttons */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {guide.steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  aria-label={`گام ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === stepIdx ? "w-6 bg-emerald-600" : "w-2 bg-slate-200 hover:bg-slate-300"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => i - 1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>قبلی</span>
                </button>
              )}

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => i + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-700 shadow-sm cursor-pointer transition active:scale-95"
                >
                  <span>بعدی</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinish}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-l ${guide.gradient} text-white text-xs font-extrabold shadow-md hover:opacity-95 cursor-pointer transition ${
                    celebrating ? "scale-105 ring-4 ring-emerald-300/60" : "active:scale-95"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{celebrating ? "عالی! شروع می‌کنیم..." : "متوجه شدم، بزن بریم ✨"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
