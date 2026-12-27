"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  Star,
  Upload,
} from "lucide-react";
import {
  api,
  type FinanceSummary,
  type OwnerRole,
  type Project,
  type ProjectMessengerPrefs,
  type ProjectStep,
  type StepStatus,
} from "@/lib/api";
import { buildWhatsAppUrl } from "@/lib/persian-utils";
import OfficialInvoiceModal from "@/components/OfficialInvoiceModal";
import OfficialContractModal from "@/components/OfficialContractModal";
import { SPECIALTY_LABELS, type PartnerEngineer } from "@/lib/phase5";
import {
  BALL_IN_COURT_META,
  PROJECT_STATUS_META,
  STEP_STATUS_META,
} from "@/lib/phase2";
import ProjectDocumentsTab from "@/components/ProjectDocumentsTab";
import ProjectShareTab from "@/components/ProjectShareTab";
import ProjectInspectionsTab from "@/components/ProjectInspectionsTab";
import ProjectPartnersTab from "@/components/ProjectPartnersTab";
import ProjectFinanceTab from "@/components/ProjectFinanceTab";
import VoiceNoteRecorder from "@/components/VoiceNoteRecorder";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const projectId = params.id;
  const tabParam = searchParams.get("tab") as
    | "timeline"
    | "documents"
    | "inspections"
    | "partners"
    | "finance"
    | "share"
    | null;

  const [activeTab, setActiveTab] = useState<"timeline" | "documents" | "inspections" | "partners" | "finance" | "share">(
    tabParam || "timeline"
  );

  useEffect(() => {
    if (tabParam && ["timeline", "documents", "inspections", "partners", "finance", "share"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedLobby, setCopiedLobby] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [financeData, setFinanceData] = useState<FinanceSummary | null>(null);
  const [enabledModules, setEnabledModules] = useState({
    finance: false,
    partners: false,
    pdf_report: false,
  });
  const [projectMessengers, setProjectMessengers] = useState<ProjectMessengerPrefs>({
    telegram: false,
    eitaa: false,
    whatsapp: false,
  });
  const [globalMessengers, setGlobalMessengers] = useState<ProjectMessengerPrefs>({
    telegram: false,
    eitaa: false,
    whatsapp: false,
  });
  const [officeMeta, setOfficeMeta] = useState({
    name: "دفتر فنی و مهندسی",
    logo: "",
    licenseNo: "",
    phone: "",
    engineerName: "",
  });

  useEffect(() => {
    Promise.all([
      api.getSettings(),
      api.me(),
      api.getProjectFinance(projectId),
      api.getProjectMessengers(projectId),
    ])
      .then(([sRes, meRes, fRes, mRes]) => {
        const s = sRes.settings || {};
        setOfficeMeta({
          name: String(s["office.name"] || "دفتر فنی و مهندسی"),
          logo: String(s["office.logo_url"] || ""),
          licenseNo: String(s["office.license_no"] || meRes.user?.license_no || ""),
          phone: String(meRes.user?.phone || ""),
          engineerName: String(meRes.user?.name || ""),
        });
        setFinanceData(fRes);
        setProjectMessengers(mRes);
        setGlobalMessengers({
          telegram: Boolean(s["modules.telegram"]),
          eitaa: Boolean(s["modules.eitaa"]),
          whatsapp: Boolean(s["modules.whatsapp"]),
        });
        setEnabledModules({
          finance: Boolean(s["modules.finance"]),
          partners: Boolean(s["modules.partners"]),
          pdf_report: Boolean(s["modules.pdf_report"]),
        });
      })
      .catch(() => {});
  }, [projectId]);

  const toggleProjectMessenger = async (key: keyof ProjectMessengerPrefs) => {
    const next = { ...projectMessengers, [key]: !projectMessengers[key] };
    setProjectMessengers(next);
    try {
      await api.updateProjectMessengers(projectId, next);
      setNotice("کانال ارسال پیام‌رسان این پروژه بروزرسانی شد.");
    } catch {
      setError("خطا در ذخیره تنظیمات پیام‌رسان پروژه");
    }
  };

  // Add step form
  const [showAddStep, setShowAddStep] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newWeight, setNewWeight] = useState("10");
  const [newDays, setNewDays] = useState("5");
  const [newRole, setNewRole] = useState<OwnerRole>("OFFICE");

  // Inline Partner Picker Modal when switching step to WAITING_PARTNER
  const [partnerModalStep, setPartnerModalStep] = useState<ProjectStep | null>(null);
  const [orgModalStep, setOrgModalStep] = useState<ProjectStep | null>(null);
  const [partnersList, setPartnersList] = useState<PartnerEngineer[]>([]);
  const [assigningPartner, setAssigningPartner] = useState(false);

  // 2-minute temporary override unlock (requires OWNER password)
  const [unlockSecondsLeft, setUnlockSecondsLeft] = useState(0);
  useEffect(() => {
    if (unlockSecondsLeft <= 0) return;
    const t = setInterval(() => {
      setUnlockSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [unlockSecondsLeft]);

  const handleRequestUnlock = async () => {
    const code = window.prompt("برای باز کردن موقت قفل مراحل (۲ دقیقه)، رمز عبور مدیر (OWNER) را وارد کنید:");
    if (!code) return;
    setError(null);
    try {
      const res = await api.unlockProjectSteps(projectId, code.trim());
      setUnlockSecondsLeft(res.seconds_remain || 120);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "رمز عبور مدیر اشتباه است");
    }
  };

  const openPartnerPicker = async (step: ProjectStep) => {
    setPartnerModalStep(step);
    try {
      const res = await api.getPartners();
      setPartnersList(res.partners || []);
    } catch {
      setPartnersList([]);
    }
  };

  const assignPartnerFromModal = async (partner: PartnerEngineer) => {
    if (!partnerModalStep) return;
    setAssigningPartner(true);
    setError(null);
    try {
      await api.createAssignment(projectId, {
        partner_id: partner.id,
        manager_note: `ارجاع خودکار از مرحله «${partnerModalStep.title}»`,
      });
      await api.updateProjectStep(projectId, partnerModalStep.id, {
        status: "WAITING_PARTNER",
        ball_in_court: "PARTNER",
      });
      setPartnerModalStep(null);
      setNotice(`نقشه پایه و درخواست مرحله «${partnerModalStep.title}» برای ${partner.name} ارسال شد.`);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ارجاع به همکار");
    } finally {
      setAssigningPartner(false);
    }
  };

  const loadProject = useCallback(async () => {
    try {
      const res = await api.getProject(projectId);
      setProject(res.project);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت پروژه");
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleStepUpdate = async (
    step: ProjectStep,
    updates: {
      status?: StepStatus;
      ball_in_court?: OwnerRole;
      note?: string;
      internal_note?: string;
    }
  ) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateProjectStep(projectId, step.id, updates);
      setProject(res.project);
      setNotice(`مرحله «${step.title}» بروزرسانی شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در بروزرسانی مرحله");
    }
  };

  const handleTogglePriority = async () => {
    if (!project) return;
    const next = project.priority === "VIP" ? "NORMAL" : "VIP";
    try {
      await api.updateProjectPriority(project.id, next);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر اولویت");
    }
  };

  const handleSaveAsTemplate = async () => {
    if (!project) return;
    const name = window.prompt("نام قالب جدید را وارد کنید:", `قالب ${project.title}`);
    if (!name) return;
    try {
      await api.saveProjectAsTemplate(project.id, name);
      setNotice(`قالب «${name}» با موفقیت در قالب‌ساز ذخیره شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره قالب");
    }
  };

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await api.addProjectStep(projectId, {
        title: newTitle.trim(),
        weight_percent: Number(newWeight) || 0,
        estimated_days: Number(newDays) || 3,
        ball_in_court: newRole,
      });
      setProject(res.project);
      setNewTitle("");
      setShowAddStep(false);
      setNotice("مرحله جدید اضافه شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در افزودن مرحله");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-600 gap-2 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>در حال بارگذاری پرونده...</span>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
        {error || "پروژه یافت نشد."}
      </div>
    );
  }

  const ball = BALL_IN_COURT_META[project.ball_in_court] || BALL_IN_COURT_META.OFFICE;
  const statusMeta = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.ACTIVE;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/projects"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به صف پروژه‌ها</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePriority}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              project.priority === "VIP"
                ? "bg-amber-100 text-amber-800 border-amber-300"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            <Star
              className={`w-4 h-4 ${
                project.priority === "VIP" ? "fill-amber-500 text-amber-600" : ""
              }`}
            />
            <span>{project.priority === "VIP" ? "VIP فعال" : "ارتقا به VIP"}</span>
          </button>

          <button
            type="button"
            onClick={handleRequestUnlock}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              unlockSecondsLeft > 0
                ? "bg-amber-100 border-amber-400 text-amber-900"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {unlockSecondsLeft > 0
                ? `قفل باز است (${Math.floor(unlockSecondsLeft / 60)}:${String(
                    unlockSecondsLeft % 60
                  ).padStart(2, "0")})`
                : "باز کردن موقت قفل"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSaveAsTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4 text-emerald-600" />
            <span>ذخیره به‌عنوان قالب جدید</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInvoiceModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>فاکتور رسمی</span>
          </button>

          <button
            type="button"
            onClick={() => setShowContractModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>قرارداد رسمی</span>
          </button>

          {enabledModules.pdf_report && (
            <a
              href={api.getProjectReportPdfUrl(project.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <FileDown className="w-4 h-4" />
              <span>دانلود شناسنامه PDF</span>
            </a>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Header Summary Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                {project.code}
              </span>
              {project.queue_rank ? (
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                  جایگاه در صف FIFO: #{project.queue_rank}
                </span>
              ) : null}
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ball.badgeClass}`}>
                توپ در زمین: {ball.label}
              </span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{project.title}</h2>
            <p className="text-sm text-slate-600">
              کارفرما: <strong>{project.client_name}</strong>
              {project.client_phone ? ` • ${project.client_phone}` : ""} • {project.usage_type} •{" "}
              {project.area_sqm} متر • {project.floors} طبقه
            </p>
          </div>

          <div className="w-full md:w-56 space-y-2 shrink-0">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">پیشرفت کل</span>
              <span className="font-extrabold text-emerald-700">{project.progress_percent}%</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${project.progress_percent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Direct Client Lobby Link + QR Code right inside Project Detail */}
        {(() => {
          const origin =
            typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
          const lobbyUrl = `${origin}/lobby/${project.access_token}`;
          return (
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-emerald-50/50 border border-emerald-200/70 rounded-2xl p-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="bg-white p-1.5 rounded-xl border border-emerald-200 shadow-sm shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${encodeURIComponent(
                      lobbyUrl
                    )}`}
                    alt={`QR Code لابی ${project.code}`}
                    width={84}
                    height={84}
                    className="rounded-lg block"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-900">
                    <QrCode className="w-4 h-4 text-emerald-600" />
                    <span>لینک اختصاصی و QR Code لابی کارفرما</span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 truncate" dir="ltr">
                    {lobbyUrl}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(lobbyUrl).catch(() => {});
                        setCopiedLobby(true);
                        setTimeout(() => setCopiedLobby(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      {copiedLobby ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLobby ? "کپی شد!" : "کپی لینک لابی"}</span>
                    </button>
                    <a
                      href={lobbyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-semibold hover:bg-emerald-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>باز کردن لابی کارفرما</span>
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        project.client_phone,
                        `سلام ${project.client_name} عزیز،\nلینک اختصاصی پیگیری پرونده «${project.title}» (کد ${project.code}):\n${lobbyUrl}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>ارسال در واتساپ</span>
                    </a>
                  </div>
                  {(globalMessengers.telegram || globalMessengers.eitaa || globalMessengers.whatsapp) && (
                    <div className="pt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-600 font-semibold">کانال‌های ارسال این پروژه:</span>
                      {(
                        [
                          { key: "telegram", label: "تلگرام", onCls: "bg-sky-600 text-white border-sky-600" },
                          { key: "eitaa", label: "ایتا", onCls: "bg-orange-500 text-white border-orange-500" },
                          { key: "whatsapp", label: "واتساپ", onCls: "bg-green-600 text-white border-green-600" },
                        ] as const
                      )
                        .filter((ch) => globalMessengers[ch.key])
                        .map((ch) => (
                          <button
                            key={ch.key}
                            type="button"
                            onClick={() => toggleProjectMessenger(ch.key)}
                            className={`px-2.5 py-0.5 rounded-full border font-bold transition cursor-pointer ${
                              projectMessengers[ch.key]
                                ? ch.onCls
                                : "bg-white text-slate-500 border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            {projectMessengers[ch.key] ? `✓ ${ch.label}` : ch.label}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Clear 1-Line Next-Step Guidance Banner for First-Time Engineers */}
      {(() => {
        const curStep = (project.steps || []).find(
          (s) => s.status !== "COMPLETED" && s.status !== "SKIPPED"
        );
        if (!curStep) return null;
        return (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-emerald-950">
              <strong className="font-extrabold">گام فعلی پروژه:</strong> {curStep.title}
              <span className="text-emerald-700 mr-2">
                ({BALL_IN_COURT_META[curStep.ball_in_court]?.label || "دفتر فنی"})
              </span>
            </div>
            <span className="text-[11px] font-semibold text-emerald-800">
              برای انجام یا آپلود نقشه روی دکمه‌های همین مرحله کلیک کنید
            </span>
          </div>
        );
      })()}

      {/* Tabs Navigation (dynamically simplified based on active add-ons) */}
      <nav className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-2">
        {(
          [
            { id: "timeline", label: "مراحل و تایم‌لاین", show: true },
            { id: "documents", label: "نقشه‌ها و مدارک", show: true },
            { id: "inspections", label: "بازدید کارگاه", show: true },
            { id: "partners", label: "ارجاع به همکاران", show: enabledModules.partners },
            { id: "finance", label: "مالی و اقساط", show: enabledModules.finance },
            { id: "share", label: "لینک مهمان و QR", show: true },
          ] as const
        )
          .filter((t) => t.show)
          .map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.id
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Active Tab Content */}
      {activeTab === "documents" && (
        <ProjectDocumentsTab
          projectId={projectId}
          steps={(project.steps || []).map((s) => ({ id: s.id, title: s.title }))}
          permitApproved={Boolean(
            (project.steps || []).some(
              (st) => st.title.includes("صدور پروانه") && st.status === "COMPLETED"
            )
          )}
        />
      )}
      {activeTab === "inspections" && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <VoiceNoteRecorder projectId={projectId} />
          </div>
          <ProjectInspectionsTab projectId={projectId} onStatusChanged={loadProject} />
        </div>
      )}
      {activeTab === "partners" && (
        <ProjectPartnersTab projectId={projectId} onStatusChanged={loadProject} />
      )}
      {activeTab === "finance" && <ProjectFinanceTab projectId={projectId} />}
      {activeTab === "share" && <ProjectShareTab projectId={projectId} />}

      {activeTab === "timeline" && (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">تایم‌لاین و مراحل پروژه</h3>
          <button
            type="button"
            onClick={() => setShowAddStep((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>افزودن مرحله دلخواه</span>
          </button>
        </div>

        {showAddStep && (
          <form
            onSubmit={handleAddStep}
            className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-slate-700">عنوان مرحله</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مثال: بازدید کارشناسی تکمیلی"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">وزن (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">مسئول</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as OwnerRole)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="OFFICE">دفتر فنی</option>
                <option value="CLIENT">کارفرما</option>
                <option value="ORG">سازمان</option>
                <option value="PARTNER">همکار</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              افزودن
            </button>
          </form>
        )}

        <div className="space-y-3">
          {(project.steps || []).map((step, idx, all) => {
            const isDone = (s: ProjectStep) => s.status === "COMPLETED" || s.status === "SKIPPED";
            const engIdx = all.findIndex((s) => s.title.includes("نظام مهندسی"));
            const isFinalPermit = step.title.includes("صدور پروانه");
            const unlockedAfterEng = engIdx !== -1 && isDone(all[engIdx]) && idx > engIdx && !isFinalPermit;

            let seqBlocker: string | null = null;
            if (!unlockedAfterEng) {
              for (let i = 0; i < idx; i++) {
                const prev = all[i];
                if (step.is_parallel && prev.is_parallel) continue;
                if (!isDone(prev)) {
                  seqBlocker = prev.title;
                  break;
                }
              }
            }
            return (
              <StepCard
                key={step.id}
                index={idx + 1}
                step={step}
                projectId={projectId}
                temporarilyUnlocked={unlockSecondsLeft > 0}
                seqBlocker={seqBlocker}
                onUpdate={handleStepUpdate}
                onPickPartner={openPartnerPicker}
                onOpenOrgModal={(s) => setOrgModalStep(s)}
                onUploaded={(msg) => {
                  setNotice(msg);
                  loadProject();
                }}
              />
            );
          })}
        </div>
      </section>
      )}

      {/* Official Printable Invoice Modal */}
      {showInvoiceModal && (
        <OfficialInvoiceModal
          officeName={officeMeta.name}
          officeLogo={officeMeta.logo}
          officeLicenseNo={officeMeta.licenseNo}
          officePhone={officeMeta.phone}
          engineerName={officeMeta.engineerName}
          projectTitle={project.title}
          clientName={project.client_name}
          clientNationalId={project.client_national_id}
          clientPhone={project.client_phone}
          usageType={project.usage_type}
          areaSqm={project.area_sqm}
          floors={project.floors}
          address={project.address}
          baseAmount={financeData?.total_amount || 0}
          discountType="AMOUNT"
          discountValue={0}
          discountAmount={0}
          finalAmount={financeData?.total_amount || 0}
          onClose={() => setShowInvoiceModal(false)}
        />
      )}

      {/* Official Printable Contract Modal */}
      {showContractModal && (
        <OfficialContractModal
          officeName={officeMeta.name}
          officeLogo={officeMeta.logo}
          officeLicenseNo={officeMeta.licenseNo}
          officePhone={officeMeta.phone}
          engineerName={officeMeta.engineerName}
          projectCode={project.code}
          projectTitle={project.title}
          clientName={project.client_name}
          clientNationalId={project.client_national_id}
          clientPhone={project.client_phone}
          usageType={project.usage_type}
          areaSqm={project.area_sqm}
          floors={project.floors}
          address={project.address}
          dueDate={project.due_date}
          totalAmount={financeData?.total_amount || 0}
          onClose={() => setShowContractModal(false)}
        />
      )}

      {/* Org Step Compact Decision Modal */}
      {orgModalStep && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
            <h3 className="text-base font-bold text-slate-900">
              وضعیت بررسی سازمان: «{orgModalStep.title}»
            </h3>
            <p className="text-xs text-slate-500">
              لطفاً نتیجه بررسی سازمان را ثبت کنید:
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={async () => {
                  await handleStepUpdate(orgModalStep, {
                    status: "COMPLETED",
                    note: "تاییدیه سازمان ثبت شد",
                  });
                  setOrgModalStep(null);
                }}
                className="flex flex-col items-center gap-1.5 p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
              >
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                <span>تایید سازمان</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleStepUpdate(orgModalStep, {
                    status: "WAITING_ORG",
                    ball_in_court: "OFFICE",
                    note: "رد / نیاز به اصلاح برای سازمان",
                  });
                  setOrgModalStep(null);
                }}
                className="flex flex-col items-center gap-1.5 p-4 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs font-bold hover:bg-red-100 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center text-sm font-bold">
                  ×
                </span>
                <span>رد / اصلاح</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOrgModalStep(null)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* Inline Partner Picker Modal */}
      {partnerModalStep && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              انتخاب مهندس همکار برای «{partnerModalStep.title}»
            </h3>
            <p className="text-xs text-slate-500">
              نقشه پایه فاز ۱ معماری به‌صورت خودکار برای همکار انتخاب‌شده ارسال خواهد شد.
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {partnersList.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  ابتدا از منوی «همکاران برون‌سپاری» مهندس همکار ثبت کنید.
                </p>
              ) : (
                partnersList.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    disabled={assigningPartner}
                    onClick={() => assignPartnerFromModal(pt)}
                    className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-purple-400 hover:bg-purple-50/50 flex items-center justify-between text-right transition cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{pt.name}</div>
                      <div className="text-xs text-slate-500">{SPECIALTY_LABELS[pt.specialty]} • {pt.phone}</div>
                    </div>
                    <span className="text-xs font-semibold text-purple-700">ارسال نقشه</span>
                  </button>
                ))
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPartnerModalStep(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StepCard({
  index,
  step,
  projectId,
  temporarilyUnlocked,
  seqBlocker,
  onUpdate,
  onPickPartner,
  onOpenOrgModal,
  onUploaded,
}: {
  index: number;
  step: ProjectStep;
  projectId: string;
  temporarilyUnlocked: boolean;
  seqBlocker: string | null;
  onUpdate: (
    step: ProjectStep,
    updates: {
      status?: StepStatus;
      ball_in_court?: OwnerRole;
      note?: string;
      internal_note?: string;
    }
  ) => void;
  onPickPartner: (step: ProjectStep) => void;
  onOpenOrgModal: (step: ProjectStep) => void;
  onUploaded: (msg: string) => void;
}) {
  const isCompletedLocked = step.status === "COMPLETED" && !temporarilyUnlocked;
  const isSeqLocked = Boolean(seqBlocker) && step.status !== "COMPLETED" && step.status !== "SKIPPED" && !temporarilyUnlocked;
  const isStructuralStep = step.title.includes("سازه");
  const isOrgStep =
    !isStructuralStep &&
    (step.status === "WAITING_ORG" ||
      step.ball_in_court === "ORG" ||
      step.title.includes("شهرداری") ||
      step.title.includes("نظام مهندسی") ||
      step.title.includes("آتش‌نشانی"));
  const [note, setNote] = useState(step.note || "");
  const [internalNote, setInternalNote] = useState(step.internal_note || "");
  const [openNotes, setOpenNotes] = useState(false);
  const [inlineUploading, setInlineUploading] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);

  const handleInlineUpload = async (file: File | undefined) => {
    if (!file) return;
    setInlineUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const isClientApproval = step.requires_client_approval || step.title.includes("تایید کارفرما");
      fd.append("title", isClientApproval ? `نقشه معماری فاز ۱ — ${file.name}` : `${step.title} — ${file.name}`);
      fd.append("category", step.title.includes("سازه") ? "STRUCTURAL" : step.title.includes("مکانیک") ? "MECHANICAL" : step.title.includes("برق") ? "ELECTRICAL" : step.title.includes("پروانه") ? "PERMIT" : "PLAN");
      fd.append("visibility", "CLIENT");
      fd.append("step_id", step.id);
      await api.uploadDocument(projectId, fd);
      onUploaded(
        isClientApproval
          ? `نقشه معماری فاز ۱ («${file.name}») برای بررسی و تایید به لابی کارفرما ارسال شد.`
          : `فایل «${file.name}» مستقیم برای مرحله «${step.title}» آپلود شد.`
      );
    } finally {
      setInlineUploading(false);
    }
  };

  const st = STEP_STATUS_META[step.status] || STEP_STATUS_META.PENDING;
  const role = BALL_IN_COURT_META[step.ball_in_court] || BALL_IN_COURT_META.OFFICE;

  const statusChoices: { value: StepStatus; label: string; hint: string; color: string }[] = isStructuralStep
    ? [
        { value: "COMPLETED", label: "تکمیل‌شده", hint: "اتمام و قفل مرحله سازه", color: "bg-emerald-50 border-emerald-300 text-emerald-800" },
        { value: "WAITING_PARTNER", label: "منتظر همکار (انتخاب مهندس)", hint: "ارسال نقشه پایه به مهندس سازه", color: "bg-purple-50 border-purple-300 text-purple-800" },
        { value: "SKIPPED", label: "رد شده (Skip)", hint: "رد کردن یا عدم نیاز به این مرحله", color: "bg-red-50 border-red-300 text-red-800" },
      ]
    : [
        { value: "PENDING", label: "در انتظار شروع", hint: "هنوز شروع نشده", color: "bg-slate-50 border-slate-300 text-slate-800" },
        { value: "IN_PROGRESS", label: "در حال انجام", hint: "در دست اقدام دفتر فنی", color: "bg-blue-50 border-blue-300 text-blue-800" },
        { value: "WAITING_CLIENT", label: "منتظر کارفرما", hint: "ارسال اعلان به لابی کارفرما", color: "bg-amber-50 border-amber-300 text-amber-800" },
        { value: "WAITING_ORG", label: "منتظر سازمان", hint: "در صف بررسی شهرداری/نظام/آتش‌نشانی", color: "bg-indigo-50 border-indigo-300 text-indigo-800" },
        { value: "WAITING_PARTNER", label: "منتظر همکار (انتخاب مهندس)", hint: "انتخاب و ارسال نقشه پایه", color: "bg-purple-50 border-purple-300 text-purple-800" },
        { value: "COMPLETED", label: "تکمیل‌شده", hint: "تایید و قفل کردن مرحله", color: "bg-emerald-50 border-emerald-300 text-emerald-800" },
        { value: "SKIPPED", label: "رد شده (Skip)", hint: "عبور از این مرحله", color: "bg-red-50 border-red-300 text-red-800" },
      ];

  const roleChoices: { value: OwnerRole; label: string; color: string }[] = isStructuralStep
    ? [
        { value: "OFFICE", label: "دفتر فنی", color: "bg-emerald-50 border-emerald-300 text-emerald-800" },
        { value: "PARTNER", label: "همکار سازه", color: "bg-purple-50 border-purple-300 text-purple-800" },
      ]
    : [
        { value: "OFFICE", label: "دفتر فنی", color: "bg-emerald-50 border-emerald-300 text-emerald-800" },
        { value: "CLIENT", label: "کارفرما", color: "bg-amber-50 border-amber-300 text-amber-800" },
        { value: "ORG", label: "سازمان", color: "bg-indigo-50 border-indigo-300 text-indigo-800" },
        { value: "PARTNER", label: "همکار", color: "bg-purple-50 border-purple-300 text-purple-800" },
      ];

  return (
    <div className={`border rounded-2xl p-5 shadow-sm space-y-3 transition ${isSeqLocked ? "opacity-75" : ""} ${st.cardClass}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${st.dotClass}`}>
              {index}
            </span>
            <h4 className={`font-bold text-slate-900 text-sm ${step.status === "SKIPPED" ? "line-through text-slate-500" : ""}`}>
              {step.title}
            </h4>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
              وزن: {step.weight_percent}%
            </span>
            <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${st.colorClass}`}>
              {st.label}
            </span>
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${role.badgeClass}`}>
              {role.label}
            </span>
          </div>
          {step.description && <p className="text-xs text-slate-500">{step.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCompletedLocked ? (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              <span>تکمیل و قفل‌شده (فقط خواندنی)</span>
            </span>
          ) : isSeqLocked ? (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 border border-slate-300 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" />
              <span>قفل تا تکمیل «{seqBlocker}»</span>
            </span>
          ) : isOrgStep ? (
            <button
              type="button"
              onClick={() => onOpenOrgModal(step)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>ثبت تایید / رد سازمان</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowStatusModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <span>وضعیت: {st.label}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRoleModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <span>مسئول: {role.label}</span>
              </button>

              <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer">
                {inlineUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>آپلود نقشه</span>
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) => handleInlineUpload(e.target.files?.[0])}
                />
              </label>
            </>
          )}

          <button
            type="button"
            onClick={() => setOpenNotes((o) => !o)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {openNotes ? "بستن یادداشت" : "یادداشت‌ها"}
          </button>
        </div>
      </div>

      {/* Popup Modal for Step Status */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <h4 className="text-sm font-bold text-slate-900">
              انتخاب وضعیت برای «{step.title}»
            </h4>
            <div className="space-y-2">
              {statusChoices.map((ch) => (
                <button
                  key={ch.value}
                  type="button"
                  onClick={() => {
                    setShowStatusModal(false);
                    if (ch.value === "WAITING_PARTNER") {
                      onPickPartner(step);
                    } else {
                      onUpdate(step, { status: ch.value });
                    }
                  }}
                  className={`w-full text-right p-3 rounded-xl border transition hover:shadow-sm cursor-pointer ${ch.color}`}
                >
                  <div className="text-xs font-bold">{ch.label}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">{ch.hint}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowStatusModal(false)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 text-xs text-slate-600 cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Modal for Step Responsible Role */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <h4 className="text-sm font-bold text-slate-900">
              انتخاب مسئول «{step.title}»
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              {roleChoices.map((ch) => (
                <button
                  key={ch.value}
                  type="button"
                  onClick={() => {
                    setShowRoleModal(false);
                    if (ch.value === "PARTNER") {
                      onPickPartner(step);
                    } else {
                      onUpdate(step, { ball_in_court: ch.value });
                    }
                  }}
                  className={`p-3 rounded-xl border text-xs font-bold text-center transition hover:shadow-sm cursor-pointer ${ch.color}`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 text-xs text-slate-600 cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {openNotes && (
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">یادداشت مرحله (قابل نمایش در لابی)</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-amber-800">یادداشت محرمانه داخلی دفتر</label>
            <textarea
              rows={2}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              className="w-full rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={() => onUpdate(step, { note, internal_note: internalNote })}
              className="px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              ذخیره یادداشت‌ها
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
