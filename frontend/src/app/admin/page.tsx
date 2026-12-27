"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Building2,
  Calculator,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  Clock,
  Folder,
  FolderKanban,
  FolderOpen,
  Loader2,
  Plus,
  Puzzle,
  Star,
  UserCheck,
} from "lucide-react";
import { api, type DashboardStats } from "@/lib/api";
import { BALL_IN_COURT_META, EVENT_TYPE_META, PROJECT_STATUS_META } from "@/lib/phase2";
import { formatJalaliFull } from "@/lib/jalali";
import PersianDatePicker from "@/components/PersianDatePicker";

interface DashNotif {
  id: string;
  type: "PARTNER_SUBMITTED" | "CLIENT_APPROVED" | "CLIENT_REVISION" | "CLIENT_DOC_UPLOADED" | "DRAFT_PENDING";
  title: string;
  message: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  href: string;
  created_at: string;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [notifs, setNotifs] = useState<DashNotif[]>([]);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 5-second quick reminder state
  const [remTitle, setRemTitle] = useState("");
  const [remDate, setRemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remTime, setRemTime] = useState("10:00");
  const [savingRem, setSavingRem] = useState(false);

  const handleQuickReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDate) return;
    setSavingRem(true);
    try {
      await api.createCalendarEvent({
        title: remTitle.trim(),
        event_type: "VISIT",
        event_date: remDate,
        start_time: remTime || "10:00",
        notes: "ثبت سریع از پیشخوان",
      });
      setRemTitle("");
      const s = await api.getDashboardStats();
      setStats(s);
    } finally {
      setSavingRem(false);
    }
  };

  useEffect(() => {
    Promise.all([
      api.getDashboardStats(),
      api.getNotifications().catch(() => ({ notifications: [] })),
    ])
      .then(([res, nRes]) => {
        setStats(res);
        setNotifs(nRes.notifications || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "خطا در دریافت آمار داشبورد");
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-600 text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>در حال بارگذاری آمار و صف هوشمند...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Action Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-l from-emerald-600 to-teal-700 text-white rounded-2xl p-6 shadow-sm">
        <div className="space-y-1">
          <h2 className="text-xl font-bold">صف هوشمند پروژه‌های دفتر فنی</h2>
          <p className="text-emerald-50 text-sm">
            حالت فعلی اولویت‌بندی صف:{" "}
            <strong className="font-bold">
              {stats?.queue_mode === "DEADLINE"
                ? "بر اساس سررسید"
                : stats?.queue_mode === "MANUAL"
                ? "مرتب‌سازی دستی"
                : "FIFO (نوبت ثبت)"}
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/projects/new"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-emerald-800 text-sm font-bold hover:bg-emerald-50 transition"
          >
            <Plus className="w-4 h-4" />
            <span>پروژه جدید</span>
          </Link>
          <Link
            href="/admin/pricing"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-sm font-semibold hover:bg-white/25 transition"
          >
            <Calculator className="w-4 h-4" />
            <span>ماشین‌حساب و پیش‌فاکتور</span>
          </Link>
          <Link
            href="/admin/modules"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-sm font-semibold hover:bg-white/25 transition"
          >
            <Puzzle className="w-4 h-4" />
            <span>افزونه‌ها</span>
          </Link>
        </div>
      </section>

      {/* 5-Second Quick Reminder Bar */}
      <form
        onSubmit={handleQuickReminder}
        className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
      >
        <div className="sm:col-span-5">
          <input
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="یادآور سریع (مثلاً: بازدید کارگاه آقای کریمی یا تماس با کارفرما...)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
          />
        </div>
        <div className="sm:col-span-3">
          <PersianDatePicker value={remDate} onChange={setRemDate} />
        </div>
        <div className="sm:col-span-2">
          <input
            type="time"
            value={remTime}
            onChange={(e) => setRemTime(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={savingRem || !remTitle.trim()}
            className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {savingRem ? "در حال ثبت..." : "+ ثبت یادآور"}
          </button>
        </div>
      </form>

      {/* Today's Tasks & Reminders */}
      {stats?.today_events && stats.today_events.length > 0 && (
        <section className="bg-blue-50/60 border border-blue-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-blue-900 text-sm">
              <CalendarCheck className="w-5 h-5 text-blue-600" />
              <h3>برنامه و کارهای امروز ({formatJalaliFull(stats.today_events[0].event_date)})</h3>
            </div>
            <Link href="/admin/calendar" className="text-xs font-semibold text-blue-700 hover:underline">
              تقویم کامل
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {stats.today_events.map((ev) => {
              const meta = EVENT_TYPE_META[ev.event_type] || EVENT_TYPE_META.VISIT;
              return (
                <div key={ev.id} className="bg-white border border-blue-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className={`inline-block font-semibold px-2 py-0.5 rounded-full border text-[10px] mb-1 ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <div className="font-bold text-slate-900 truncate">{ev.title}</div>
                  </div>
                  {ev.start_time && <span className="font-mono text-slate-500 shrink-0">{ev.start_time}</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Color-Coded Notifications Organized as Collapsible Project Folders */}
      {notifs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Bell className="w-5 h-5 text-amber-600" />
              <h3>پوشه‌های اعلانات پروژه‌ها ({notifs.length} اعلان خوانده‌نشده)</h3>
            </div>
            {typeof window !== "undefined" && "Notification" in window && Notification.permission === "default" && (
              <button
                type="button"
                onClick={() => Notification.requestPermission().catch(() => {})}
                className="text-[11px] font-semibold px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 cursor-pointer"
              >
                فعال‌سازی اعلان دسکتاپ
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {Object.entries(
              notifs.reduce<Record<string, DashNotif[]>>((acc, n) => {
                const key = n.project_id || "general";
                acc[key] = acc[key] || [];
                acc[key].push(n);
                return acc;
              }, {})
            ).map(([prjKey, list]) => {
              const isOpen = Boolean(openFolders[prjKey]);
              const folderLabel =
                list[0]?.project_code || list[0]?.project_title
                  ? `${list[0].project_code || ""} ${list[0].project_title ? `— ${list[0].project_title}` : ""}`.trim()
                  : "اعلان‌های عمومی";
              return (
                <div key={prjKey} className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFolders((prev) => ({ ...prev, [prjKey]: !isOpen }))}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-100 transition cursor-pointer text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isOpen ? (
                        <FolderOpen className="w-5 h-5 text-amber-600 shrink-0" />
                      ) : (
                        <Folder className="w-5 h-5 text-amber-500 shrink-0" />
                      )}
                      <span className="text-sm font-bold text-slate-900 truncate">{folderLabel}</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 shrink-0">
                        {list.length} اعلان
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronLeft className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="p-3 pt-1 space-y-2 border-t border-slate-200/70 bg-white">
                      {list.map((n) => {
                        const cardColor =
                          n.type === "CLIENT_REVISION"
                            ? "bg-red-50 border-red-300 text-red-900"
                            : n.type === "CLIENT_DOC_UPLOADED"
                            ? "bg-blue-50 border-blue-300 text-blue-900"
                            : "bg-amber-50 border-amber-300 text-amber-900";
                        return (
                          <Link
                            key={n.id}
                            href={n.href || "/admin/projects"}
                            onClick={() => {
                              api.markNotificationRead(n.id).catch(() => {});
                              setNotifs((prev) => prev.filter((x) => x.id !== n.id));
                            }}
                            className={`block border rounded-xl p-3.5 transition hover:shadow-sm ${cardColor}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">{n.title}</span>
                              <span className="text-[11px] font-mono opacity-75">{n.created_at}</span>
                            </div>
                            <p className="text-xs mt-1 opacity-90">{n.message}</p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Stat Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="پروژه‌های فعال در صف"
          value={stats?.active ?? 0}
          icon={FolderKanban}
          tone="emerald"
        />
        <StatCard
          label="منتظر کارفرما"
          value={stats?.waiting_client ?? 0}
          icon={UserCheck}
          tone="amber"
        />
        <StatCard
          label="منتظر سازمان / شهرداری"
          value={stats?.waiting_org ?? 0}
          icon={Building2}
          tone="blue"
        />
        <StatCard
          label="پروژه‌های VIP فعال"
          value={stats?.vip ?? 0}
          icon={Star}
          tone="purple"
        />
      </section>

      {/* Top 5 Smart Queue */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">۵ پرونده اول صف هوشمند</h3>
          </div>
          <Link
            href="/admin/projects"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <span>مشاهده همه</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!stats || stats.top_queue.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">هنوز هیچ پروژه فعالی در صف ثبت نشده است.</p>
            <Link
              href="/admin/projects/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
            >
              <Plus className="w-4 h-4" />
              <span>ساخت اولین پروژه</span>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.top_queue.map((prj) => {
              const ball = BALL_IN_COURT_META[prj.ball_in_court] || BALL_IN_COURT_META.OFFICE;
              const statusMeta = PROJECT_STATUS_META[prj.status] || PROJECT_STATUS_META.ACTIVE;
              return (
                <div
                  key={prj.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition"
                >
                  <Link href={`/admin/projects/${prj.id}`} className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {prj.code}
                      </span>
                      <span className="font-bold text-slate-900 text-sm">{prj.title}</span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${ball.badgeClass}`}>
                        {ball.label}
                      </span>
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      کارفرما: {prj.client_name} • پیشرفت: {prj.progress_percent}%
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      const raw = window.prompt(`مبلغ قرارداد برای پروژه «${prj.title}» (تومان):`, "100000000");
                      if (!raw) return;
                      const amt = Number(raw.replace(/,/g, ""));
                      if (!amt || amt <= 0) return;
                      await api.upsertProjectContract(prj.id, { total_amount: amt, currency: "تومان", notes: "تایید قیمت از پیشخوان" });
                      window.alert(`مبلغ ${amt.toLocaleString("fa-IR")} تومان برای پروژه «${prj.title}» ثبت و تایید شد.`);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer shrink-0"
                  >
                    تعیین / تایید قیمت
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: "emerald" | "amber" | "blue" | "purple";
}) {
  const toneClass = {
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
  }[tone];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-3">
      <div className="space-y-1">
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900">{value}</p>
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${toneClass}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
