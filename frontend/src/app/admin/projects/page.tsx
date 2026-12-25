"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Search,
  Star,
} from "lucide-react";
import { api, type Project } from "@/lib/api";
import { BALL_IN_COURT_META, PROJECT_STATUS_META } from "@/lib/phase2";

function ProjectsContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [ballFilter, setBallFilter] = useState("ALL");
  const [mode, setMode] = useState("FIFO");
  const [reordering, setReordering] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getProjects({
        q: q.trim() || undefined,
        status: statusFilter,
        ball_in_court: ballFilter,
        mode,
      });
      setProjects(res.projects || []);
      if (res.queue_mode) setMode(res.queue_mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت پروژه‌ها");
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, ballFilter, mode]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const moveRow = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= projects.length) return;
    const copy = [...projects];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setProjects(copy);
    setReordering(true);
    try {
      await api.reorderProjects(copy.map((p) => p.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره ترتیب صف");
    } finally {
      setReordering(false);
    }
  };

  const toggleVip = async (prj: Project) => {
    const next = prj.priority === "VIP" ? "NORMAL" : "VIP";
    try {
      await api.updateProjectPriority(prj.id, next);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر اولویت");
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجو: نام، کد ملی، موبایل، کد پروژه..."
              className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            aria-label="فیلتر وضعیت"
          >
            <option value="ALL">همه وضعیت‌ها</option>
            <option value="ACTIVE">فعال در صف</option>
            <option value="WAITING_CLIENT">منتظر کارفرما</option>
            <option value="WAITING_ORG">منتظر سازمان</option>
            <option value="WAITING_PARTNER">منتظر همکار</option>
            <option value="COMPLETED">تکمیل‌شده</option>
          </select>

          <select
            value={ballFilter}
            onChange={(e) => setBallFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            aria-label="فیلتر توپ در زمین"
          >
            <option value="ALL">همه مسئولین</option>
            <option value="OFFICE">دفتر فنی</option>
            <option value="CLIENT">کارفرما</option>
            <option value="ORG">سازمان / شهرداری</option>
            <option value="PARTNER">مهندس همکار</option>
          </select>

          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 font-medium px-3 py-2 text-sm"
            aria-label="حالت اولویت‌بندی صف"
          >
            <option value="FIFO">صف FIFO (نوبت ثبت)</option>
            <option value="DEADLINE">مرتب‌سازی سررسید</option>
            <option value="MANUAL">مرتب‌سازی دستی</option>
          </select>
        </div>

        <Link
          href="/admin/projects/new"
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shrink-0 transition"
        >
          <Plus className="w-4 h-4" />
          <span>پروژه جدید</span>
        </Link>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Table / Queue List */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-x-auto">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500 text-sm gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>در حال بارگذاری پروژه‌ها...</span>
          </div>
        ) : projects.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-slate-500">هیچ پروژه‌ای با فیلتر انتخاب‌شده یافت نشد.</p>
            <Link
              href="/admin/projects/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت پروژه جدید</span>
            </Link>
          </div>
        ) : (
          <table className="w-full text-sm text-right min-w-[820px]">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-xs">
              <tr>
                <th className="py-3.5 px-4 font-semibold">صف</th>
                <th className="py-3.5 px-4 font-semibold">کد / عنوان پروژه</th>
                <th className="py-3.5 px-4 font-semibold">کارفرما</th>
                <th className="py-3.5 px-4 font-semibold">توپ در زمین</th>
                <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                <th className="py-3.5 px-4 font-semibold">پیشرفت</th>
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((prj, idx) => {
                const ball = BALL_IN_COURT_META[prj.ball_in_court] || BALL_IN_COURT_META.OFFICE;
                const statusMeta = PROJECT_STATUS_META[prj.status] || PROJECT_STATUS_META.ACTIVE;
                return (
                  <tr key={prj.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {prj.queue_rank ? (
                          <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-900 text-white">
                            #{prj.queue_rank}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                        {mode === "MANUAL" && (
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={idx === 0 || reordering}
                              onClick={() => moveRow(idx, -1)}
                              className="text-slate-500 hover:text-emerald-600 disabled:opacity-30 cursor-pointer"
                              aria-label="انتقال به بالا"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === projects.length - 1 || reordering}
                              onClick={() => moveRow(idx, 1)}
                              className="text-slate-500 hover:text-emerald-600 disabled:opacity-30 cursor-pointer"
                              aria-label="انتقال به پایین"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Link
                        href={`/admin/projects/${prj.id}`}
                        className="font-bold text-slate-900 hover:text-emerald-700 block"
                      >
                        {prj.title}
                      </Link>
                      <span className="text-xs font-mono text-slate-500">{prj.code}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-800">{prj.client_name}</div>
                      <div className="text-xs text-slate-500" dir="ltr">
                        {prj.client_phone || prj.client_national_id || "—"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ball.badgeClass}`}
                      >
                        {ball.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 w-36">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-emerald-700">{prj.progress_percent}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${prj.progress_percent}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleVip(prj)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            prj.priority === "VIP"
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                          }`}
                          title="تغییر اولویت VIP"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              prj.priority === "VIP" ? "fill-amber-500 text-amber-600" : ""
                            }`}
                          />
                          <span>VIP</span>
                        </button>
                        <Link
                          href={`/admin/projects/${prj.id}`}
                          className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          مدیریت
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
