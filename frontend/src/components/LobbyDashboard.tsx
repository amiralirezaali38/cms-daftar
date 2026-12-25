"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileUp,
  Loader2,
  MessageSquareWarning,
  Upload,
  Wallet,
} from "lucide-react";
import { api, type FinanceSummary, type Project } from "@/lib/api";
import { formatJalaliShort } from "@/lib/jalali";
import { BALL_IN_COURT_META, STEP_STATUS_META } from "@/lib/phase2";
import { DOC_CATEGORY_META, DOC_STATUS_META } from "@/lib/phase3";
import type { DrawingDocument, LobbyRules } from "@/lib/phase3-types";
import DrawingViewer from "./DrawingViewer";

export default function LobbyDashboard({ initialToken }: { initialToken?: string }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState<"kyc" | "drawings" | "timeline" | "finance">("kyc");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Login form (national_id + phone)
  const [nationalId, setNationalId] = useState("");
  const [phone, setPhone] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Lobby data
  const [officeName, setOfficeName] = useState("دفتر فنی");
  const [project, setProject] = useState<Project | null>(null);
  const [queueRank, setQueueRank] = useState(0);
  const [documents, setDocuments] = useState<DrawingDocument[]>([]);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [rules, setRules] = useState<LobbyRules | null>(null);

  // Viewer & review state
  const [viewerDoc, setViewerDoc] = useState<DrawingDocument | null>(null);
  const [rejectDoc, setRejectDoc] = useState<DrawingDocument | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<{ kind: "APPROVED" | "REVISION"; title: string; text: string } | null>(null);

  // Client doc upload
  const [docTitle, setDocTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadLobby = useCallback(async () => {
    try {
      const res = await api.lobbyGetProject();
      setOfficeName(res.office_name);
      setProject(res.project);
      setQueueRank(res.queue_rank);
      setDocuments(res.documents || []);
      setFinance((res as unknown as { finance?: FinanceSummary | null }).finance || null);
      setRules(res.rules);
      setAuthenticated(true);
    } catch {
      setAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) {
      api
        .lobbyAuth({ token: initialToken })
        .then(() => loadLobby())
        .catch((err) => {
          setError(err instanceof Error ? err.message : "لینک لابی معتبر نیست.");
          setLoading(false);
        });
    } else {
      loadLobby();
    }
  }, [initialToken, loadLobby]);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoggingIn(true);
    try {
      await api.lobbyAuth({ national_id: nationalId.trim(), phone: phone.trim() });
      await loadLobby();
    } catch (err) {
      setError(err instanceof Error ? err.message : "پرونده‌ای با این مشخصات یافت نشد.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleApprove = async (doc: DrawingDocument) => {
    setError(null);
    setNotice(null);
    setSubmittingReview(true);
    try {
      await api.lobbyReviewDocument(doc.id, "APPROVED", "");
      setNotice(`نقشه «${doc.title}» با موفقیت تایید نهایی شد.`);
      setFeedbackModal({
        kind: "APPROVED",
        title: "تایید شما با موفقیت ثبت شد",
        text: `نقشه «${doc.title}» تایید نهایی شد، واترمارک آن برداشته شد و مرحله بعدی پرونده به‌صورت خودکار برای دفتر فنی فعال گردید.`,
      });
      await loadLobby();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت تایید");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectDoc) return;
    setError(null);
    setNotice(null);
    setSubmittingReview(true);
    try {
      const res = await api.lobbyReviewDocument(rejectDoc.id, "REVISION_REQUESTED", rejectReason);
      const feedbackText = res.exceeded_free
        ? "درخواست اصلاحیه ثبت شد. توجه: تعداد اصلاحیه‌ها از سقف رایگان عبور کرده است."
        : "درخواست اصلاحیه با موفقیت ثبت و به دفتر فنی ارسال شد.";
      setNotice(feedbackText);
      setFeedbackModal({
        kind: "REVISION",
        title: "درخواست اصلاحیه ارسال شد",
        text: feedbackText,
      });
      setRejectDoc(null);
      setRejectReason("");
      await loadLobby();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت درخواست اصلاحیه");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleUploadClientDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    setUploadingDoc(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      fd.append("title", docTitle.trim() || docFile.name);
      await api.lobbyUploadClientDoc(fd);
      setDocTitle("");
      setDocFile(null);
      setNotice("مدرک شما با موفقیت در پرونده بارگذاری شد.");
      await loadLobby();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود مدرک");
    } finally {
      setUploadingDoc(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!authenticated || !project) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-50 via-emerald-50/30 to-slate-100">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-600/20">
              <Building2 className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">لابی اختصاصی کارفرما</h1>
            <p className="text-sm text-slate-500">
              برای پیگیری پرونده و بررسی نقشه‌ها، کد ملی و شماره موبایل خود را وارد کنید
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleManualLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">کد ملی</label>
              <input
                required
                dir="ltr"
                inputMode="numeric"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="0012345678"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">شماره موبایل</label>
              <input
                required
                dir="ltr"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {loggingIn ? "در حال بررسی..." : "ورود به پرونده"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const ball = BALL_IN_COURT_META[project.ball_in_court] || BALL_IN_COURT_META.OFFICE;
  const REQUIRED_KYC_DOCS = [
    "کارت ملی (رو)",
    "کارت ملی (پشت)",
    "شناسنامه (صفحه اول)",
    "سند ملک (رو)",
    "سند ملک (پشت)",
  ];
  const uploadedKycCount = REQUIRED_KYC_DOCS.filter((lbl) =>
    documents.some((d) => d.title.includes(lbl))
  ).length;
  const approvedKycCount = REQUIRED_KYC_DOCS.filter((lbl) =>
    documents.some((d) => d.title.includes(lbl) && d.status === "APPROVED")
  ).length;
  const kycComplete = !rules?.client_doc_upload || approvedKycCount === REQUIRED_KYC_DOCS.length;
  const drawingDocs = documents.filter((d) => d.category !== "CLIENT_DOC");

  return (
    <div className="min-h-screen bg-slate-50 pb-28 sm:pb-16">
      <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-20 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-500">{officeName}</div>
              <div className="text-sm font-bold text-slate-900 truncate">لابی کارفرما</div>
            </div>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 shrink-0">
            {project.code}
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
        {notice && (
          <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Progress & Ball in Court */}
        <section id="lobby-progress" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">{project.title}</h1>
              <p className="text-xs text-slate-500 mt-1">
                کارفرما: {project.client_name} • {project.usage_type} • {project.area_sqm} متر
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${ball.badgeClass}`}>
                نوبت اقدام: {ball.label}
              </span>
              {rules?.show_queue && queueRank > 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-900 text-white">
                  رتبه در صف: #{queueRank}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">پیشرفت کل پرونده</span>
              <span className="font-extrabold text-emerald-700">{project.progress_percent}%</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{ width: `${project.progress_percent}%` }}
              />
            </div>
          </div>

          {/* Clear "Where are we now & Next Delivery Date" summary */}
          {(() => {
            const currentStep = (project.steps || []).find(
              (s) => s.status !== "COMPLETED" && s.status !== "SKIPPED"
            );
            return (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">مرحله فعلی پرونده:</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {currentStep ? currentStep.title : "تمام مراحل تکمیل شده است ✓"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">تاریخ تحویل تخمینی مرحله بعدی:</div>
                  <div className="font-bold text-emerald-700 mt-0.5">
                    {currentStep?.due_date
                      ? formatJalaliShort(currentStep.due_date)
                      : project.due_date
                      ? formatJalaliShort(project.due_date)
                      : "در حال برنامه‌ریزی"}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>

        {/* Prominent Client Action Required Alert Banner */}
        {kycComplete && (project.status === "WAITING_CLIENT" || project.ball_in_court === "CLIENT") && (
          <section className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-amber-950">
                نوبت اقدام شماست: پرونده منتظر بررسی و تایید کارفرما است
              </h2>
              <p className="text-xs text-amber-900">
                {drawingDocs.some((d) => d.category === "PLAN")
                  ? "نقشه معماری فاز ۱ آماده بررسی است. لطفاً آن را در بخش «نقشه‌ها و تاییدیه‌ها» مشاهده و تایید یا درخواست اصلاحیه ثبت کنید."
                  : "در انتظار بارگذاری نقشه معماری فاز ۱ توسط دفتر فنی جهت بررسی و تایید شما."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("drawings")}
              className="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer shrink-0"
            >
              رفتن به نقشه‌ها و تایید
            </button>
          </section>
        )}

        {/* Client Login Credentials Reminder Card */}
        <section className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-bold text-emerald-900 text-sm">اطلاعات ورود مجدد شما به لابی</div>
            <p className="text-emerald-800">
              نام کاربری (کد ملی): <strong className="font-mono">{project.client_national_id || "—"}</strong>
              {" • "}
              رمز/تایید (شماره موبایل): <strong className="font-mono" dir="ltr">{project.client_phone || "—"}</strong>
            </p>
          </div>
          <span className="text-[11px] bg-white border border-emerald-200 text-emerald-800 px-3 py-1 rounded-full font-semibold shrink-0">
            برای ورود بعدی ذخیره کنید
          </span>
        </section>

        {/* Clean Lobby Top Menu Tabs */}
        <nav aria-label="منوی لابی کارفرما" className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveTab("kyc")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
              activeTab === "kyc" ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            مدارک هویتی و ملک ({approvedKycCount}/{REQUIRED_KYC_DOCS.length})
          </button>
          {kycComplete && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab("drawings")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                  activeTab === "drawings" ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                نقشه‌ها و تاییدیه‌ها ({drawingDocs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("timeline")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                  activeTab === "timeline" ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                مراحل پرونده
              </button>
              {finance && (
                <button
                  type="button"
                  onClick={() => setActiveTab("finance")}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                    activeTab === "finance" ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"
                  }`}
                >
                  وضعیت مالی و اقساط
                </button>
              )}
            </>
          )}
        </nav>

        {/* Required Identity & Property Deed Checklist (shown ONLY on KYC tab) */}
        {rules?.client_doc_upload && (activeTab === "kyc" || !kycComplete) && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">تکمیل و تایید مدارک هویتی و سند ملک</h2>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${kycComplete ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  {approvedKycCount} تاییدشده • {uploadedKycCount} از {REQUIRED_KYC_DOCS.length} ارسال‌شده
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {kycComplete
                  ? "تمام ۵ مدرک توسط مهندس تایید شده‌اند و تمامی بخش‌های پرونده برای شما فعال است."
                  : "پس از بارگذاری ۵ مدرک زیر، مهندس آن‌ها را بررسی و تایید می‌کند. تا تایید نهایی مهندس، سایر بخش‌ها قفل می‌مانند."}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {REQUIRED_KYC_DOCS.map((reqLabel) => {
                const matched = documents.find((d) => d.title.includes(reqLabel));
                const isApproved = matched?.status === "APPROVED";
                const uploaded = Boolean(matched);
                return (
                  <label
                    key={reqLabel}
                    className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs cursor-pointer transition ${
                      isApproved
                        ? "border-emerald-300 bg-emerald-50/50 text-emerald-800"
                        : uploaded
                        ? "border-amber-300 bg-amber-50/50 text-amber-900"
                        : "border-dashed border-slate-300 bg-slate-50 text-slate-700 hover:border-emerald-400"
                    }`}
                  >
                    <span className="font-semibold">{reqLabel}</span>
                    <span className="font-bold shrink-0">
                      {isApproved ? "تایید شده ✓" : uploaded ? "منتظر تایید مهندس" : "آپلود"}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="sr-only"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setError(null);
                        try {
                          const fd = new FormData();
                          fd.append("file", f);
                          fd.append("title", reqLabel);
                          await api.lobbyUploadClientDoc(fd);
                          setNotice(`مدرک «${reqLabel}» با موفقیت بارگذاری شد.`);
                          await loadLobby();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "خطا در آپلود مدرک");
                        }
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </section>
        )}

        {/* Locked Banner when KYC docs are not ALL approved by engineer */}
        {!kycComplete && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-6 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
            <h3 className="text-sm font-bold text-amber-900">
              بخش نقشه‌ها و مراحل تا زمان تایید مدارک توسط مهندس قفل است
            </h3>
            <p className="text-xs text-amber-800">
              هر ۵ مدرک باید ارسال و توسط مهندس دفتر فنی تایید شوند تا بقیه بخش‌های لابی برای شما باز شود.
            </p>
          </div>
        )}

        {/* Documents & Drawings Box (shown ONLY on drawings tab after KYC approved) */}
        {kycComplete && activeTab === "drawings" && (
        <>
        {/* Active UTM Request Banner for Client */}
        {(() => {
          const utmStep = (project.steps || []).find(
            (s) =>
              s.status !== "COMPLETED" &&
              s.status !== "SKIPPED" &&
              (s.title.toLowerCase().includes("utm") || s.title.includes("نقشه‌برداری")) &&
              (s.status === "WAITING_CLIENT" || s.ball_in_court === "CLIENT")
          );
          if (!utmStep) return null;
          return (
            <section className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-amber-900">
                  درخواست ارسال نقشه UTM ({utmStep.title})
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  دفتر فنی منتظر ارسال فایل نقشه‌برداری UTM توسط شما است. پس از تایید مهندس، این مرحله خودکار تکمیل می‌شود.
                </p>
              </div>
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer shrink-0">
                <Upload className="w-4 h-4" />
                <span>آپلود نقشه UTM</span>
                <input
                  type="file"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setError(null);
                    try {
                      const fd = new FormData();
                      fd.append("file", f);
                      fd.append("title", `نقشه‌برداری UTM — ${f.name}`);
                      fd.append("step_id", utmStep.id);
                      await api.lobbyUploadClientDoc(fd);
                      setNotice("نقشه UTM با موفقیت ارسال و برای مهندس اعلان فرستاده شد.");
                      await loadLobby();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "خطا در آپلود نقشه UTM");
                    }
                  }}
                />
              </label>
            </section>
          );
        })()}

        <section id="lobby-docs" className="space-y-3 scroll-mt-20">
          <h2 className="text-base font-bold text-slate-900">صندوق نقشه‌ها</h2>
          {drawingDocs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              هنوز نقشه یا مدرکی برای بررسی شما ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-3">
              {drawingDocs.map((doc) => {
                const st = DOC_STATUS_META[doc.status] || DOC_STATUS_META.PENDING_REVIEW;
                const maxFree = rules?.max_free_revisions ?? 3;
                const exceeded = doc.revision_count >= maxFree;
                const isApprovedDoc = doc.status === "APPROVED";
                const needsReview = !isApprovedDoc;
                const latestVer = doc.versions?.[0];
                return (
                  <div
                    key={doc.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-slate-900 text-sm">{doc.title}</h3>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {DOC_CATEGORY_META[doc.category] || doc.category}
                          </span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${st.badgeClass}`}>
                            {st.label}
                          </span>
                          {!isApprovedDoc && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              همراه با واترمارک {officeName}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-3">
                          <span>اصلاحیه‌های انجام‌شده: {doc.revision_count} از {maxFree}</span>
                          {exceeded && (
                            <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              پایان سقف رایگان
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => setViewerDoc(doc)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 sm:py-2 rounded-xl bg-slate-900 text-white text-sm sm:text-xs font-semibold hover:bg-slate-800 cursor-pointer touch-manipulation"
                        >
                          <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span>{needsReview ? "مشاهده و پین‌گذاری نقشه" : "مشاهده نقشه"}</span>
                        </button>

                        {latestVer && (
                          <a
                            href={api.getVersionFileUrl(latestVer.id, { download: true })}
                            className={`inline-flex items-center justify-center gap-1.5 px-4 py-3 sm:py-2 rounded-xl text-xs font-semibold border ${
                              isApprovedDoc
                                ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{isApprovedDoc ? "دانلود نهایی (بدون واترمارک)" : "دانلود پیش‌نویس"}</span>
                          </a>
                        )}

                        {needsReview && (
                          <div className="grid grid-cols-2 sm:flex gap-2">
                            <button
                              type="button"
                              disabled={submittingReview}
                              onClick={() => handleApprove(doc)}
                              className="inline-flex items-center justify-center gap-1 px-3 py-3 sm:py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer touch-manipulation"
                            >
                              <CheckCircle2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                              <span>تایید نهایی</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectDoc(doc);
                                setRejectReason("");
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-3 sm:py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 cursor-pointer touch-manipulation"
                            >
                              <MessageSquareWarning className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                              <span>اصلاحیه</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        </>
        )}

        {/* Client Document Upload (shown ONLY on KYC tab) */}
        {kycComplete && activeTab === "kyc" && rules?.client_doc_upload && (
          <section id="lobby-upload" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 scroll-mt-20">
            <h2 className="text-base font-bold text-slate-900">آپلود مدرک تکمیلی توسط کارفرما</h2>
            <p className="text-xs text-slate-500">
              تصویر سند، کارت ملی، فیش عوارض یا مدارک مورد نیاز را از این بخش ارسال کنید.
            </p>
            <form onSubmit={handleUploadClientDoc} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="عنوان مدرک (مثال: تصویر سند)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer truncate">
                <FileUp className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">{docFile ? docFile.name : "انتخاب فایل..."}</span>
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="submit"
                disabled={uploadingDoc || !docFile}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>ارسال مدرک</span>
              </button>
            </form>
          </section>
        )}

        {/* Finance Summary (shown ONLY on finance tab after KYC approved) */}
        {kycComplete && activeTab === "finance" && finance && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">وضعیت قرارداد و اقساط مالی</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">مبلغ کل قرارداد</div>
                <div className="font-extrabold text-slate-900 text-sm mt-1">
                  {(finance.total_amount || 0).toLocaleString("fa-IR")} {finance.currency || "تومان"}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-emerald-700">پرداخت‌شده</div>
                <div className="font-extrabold text-emerald-800 text-sm mt-1">
                  {(finance.total_paid || 0).toLocaleString("fa-IR")} {finance.currency || "تومان"}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-amber-800">مانده</div>
                <div className="font-extrabold text-amber-900 text-sm mt-1">
                  {(finance.remaining || 0).toLocaleString("fa-IR")} {finance.currency || "تومان"}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {(finance.payments || []).map((p) => (
                <div key={p.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{p.title}</div>
                    <div className="text-slate-500">
                      {p.amount.toLocaleString("fa-IR")} تومان
                      {p.due_date ? ` • سررسید: ${formatJalaliShort(p.due_date)}` : ""}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      p.status === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : p.status === "OVERDUE"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {p.status === "PAID" ? "پرداخت‌شده" : p.status === "OVERDUE" ? "معوق" : "در انتظار پرداخت"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Timeline (shown ONLY on timeline tab after KYC approved) */}
        {kycComplete && activeTab === "timeline" && (
        <section id="lobby-timeline" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 scroll-mt-20">
          <h2 className="text-base font-bold text-slate-900">تایم‌لاین مراحل پرونده</h2>
          <div className="space-y-2.5">
            {(project.steps || []).map((step, idx) => {
              const st = STEP_STATUS_META[step.status] || STEP_STATUS_META.PENDING;
              return (
                <div
                  key={step.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition ${st.cardClass}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${st.dotClass}`}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold text-slate-900 truncate ${step.status === "SKIPPED" ? "line-through text-slate-500" : ""}`}>
                        {step.title}
                      </div>
                      {step.note && <div className="text-xs text-slate-600 mt-0.5">{step.note}</div>}
                    </div>
                  </div>
                  <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${st.colorClass}`}>
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        )}
      </main>

      {/* Reject Reason Modal */}
      {rejectDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              ثبت درخواست اصلاحیه: {rejectDoc.title}
            </h3>
            {rules && rejectDoc.revision_count >= rules.max_free_revisions && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  سقف اصلاحیه رایگان ({rules.max_free_revisions} مرتبه) تکمیل شده است. این اصلاحیه
                  به‌عنوان خارج از تعرفه ثبت می‌شود.
                </span>
              </div>
            )}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                دلیل و جزئیات اصلاحیه{" "}
                {rules?.require_reject_reason && <span className="text-red-500">*</span>}
              </label>
              <textarea
                rows={4}
                required={rules?.require_reject_reason ?? true}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="لطفاً تغییرات مورد نیاز را دقیق بنویسید..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectDoc(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm text-slate-700 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                ارسال درخواست اصلاحیه
              </button>
            </div>
          </form>
        </div>
      )}

      {feedbackModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                feedbackModal.kind === "APPROVED"
                  ? "bg-emerald-100 text-emerald-600"
                  : "bg-amber-100 text-amber-600"
              }`}
            >
              {feedbackModal.kind === "APPROVED" ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <MessageSquareWarning className="w-6 h-6" />
              )}
            </div>
            <h3 className="text-base font-bold text-slate-900">{feedbackModal.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{feedbackModal.text}</p>
            <button
              type="button"
              onClick={() => setFeedbackModal(null)}
              className={`w-full py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer ${
                feedbackModal.kind === "APPROVED"
                  ? "bg-emerald-700 hover:bg-emerald-800"
                  : "bg-amber-700 hover:bg-amber-800"
              }`}
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}

      {viewerDoc && (
        <DrawingViewer
          document={viewerDoc}
          mode="CLIENT"
          canPin={rules?.pin_annotations ?? true}
          officeName={officeName}
          showWatermark={rules?.auto_watermark ?? true}
          onClose={() => setViewerDoc(null)}
          onPinsChanged={loadLobby}
        />
      )}

      {/* Mobile-First Sticky Bottom Navigation Bar (switches active tab exclusively) */}
      <nav
        aria-label="ناوبری سریع لابی"
        className={`sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-2 py-2 grid gap-1 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] ${
          finance ? "grid-cols-4" : "grid-cols-3"
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab("kyc")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
            activeTab === "kyc" ? "bg-emerald-50 text-emerald-700" : "text-slate-700"
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>مدارک</span>
        </button>
        <button
          type="button"
          disabled={!kycComplete}
          onClick={() => setActiveTab("drawings")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
            activeTab === "drawings" ? "bg-emerald-50 text-emerald-700" : "text-slate-700"
          }`}
        >
          <Eye className="w-4 h-4" />
          <span>نقشه‌ها</span>
        </button>
        <button
          type="button"
          disabled={!kycComplete}
          onClick={() => setActiveTab("timeline")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
            activeTab === "timeline" ? "bg-emerald-50 text-emerald-700" : "text-slate-700"
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>مراحل</span>
        </button>
        {finance && (
          <button
            type="button"
            disabled={!kycComplete}
            onClick={() => setActiveTab("finance")}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
              activeTab === "finance" ? "bg-emerald-50 text-emerald-700" : "text-slate-700"
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>مالی</span>
          </button>
        )}
      </nav>
    </div>
  );
}
