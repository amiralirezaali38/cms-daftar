"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Wallet } from "lucide-react";
import { api, type FinanceSummary, type Project } from "@/lib/api";

export default function AdminFinancePage() {
  const [rows, setRows] = useState<Array<{ project: Project; finance: FinanceSummary }>>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const pRes = await api.getProjects();
      const projects = pRes.projects || [];
      const items = await Promise.all(
        projects.map(async (p) => {
          try {
            const f = await api.getProjectFinance(p.id);
            return { project: p, finance: f };
          } catch {
            return {
              project: p,
              finance: { contract: null, payments: [], total_amount: 0, total_paid: 0, total_pending: 0, remaining: 0, currency: "تومان" },
            };
          }
        })
      );
      setRows(items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const grandTotal = rows.reduce((s, r) => s + (r.finance.total_amount || 0), 0);
  const grandPaid = rows.reduce((s, r) => s + (r.finance.total_paid || 0), 0);
  const grandExp = rows.reduce((s, r) => s + (r.finance.total_expenses || 0), 0);
  const grandProfit = grandPaid - grandExp;
  const maxBarVal = Math.max(
    1,
    ...rows.map((r) => Math.max(r.finance.total_paid || 0, r.finance.total_expenses || 0, r.finance.total_amount || 0))
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Wallet className="w-6 h-6 text-emerald-600" />
        <h2 className="text-xl font-bold text-slate-900">امور مالی، قراردادها و سود خالص پروژه‌ها</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-slate-500">جمع کل قراردادها</div>
          <div className="text-lg font-extrabold text-slate-900 mt-1">{grandTotal.toLocaleString("fa-IR")} تومان</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-emerald-700">کل دریافتی‌ها</div>
          <div className="text-lg font-extrabold text-emerald-800 mt-1">{grandPaid.toLocaleString("fa-IR")} تومان</div>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-rose-700">کل پرداختی به همکاران / هزینه‌ها</div>
          <div className="text-lg font-extrabold text-rose-800 mt-1">{grandExp.toLocaleString("fa-IR")} تومان</div>
        </div>
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-indigo-700">سود خالص کل دفتر</div>
          <div className="text-lg font-extrabold text-indigo-900 mt-1">{grandProfit.toLocaleString("fa-IR")} تومان</div>
        </div>
      </div>

      {/* Visual Financial Bar Chart */}
      {rows.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">نمودار مقایسه دریافتی، هزینه و سود خالص پروژه‌ها</h3>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> دریافتی</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> هزینه/همکار</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> سود خالص</span>
            </div>
          </div>
          <div className="space-y-3">
            {rows.slice(0, 8).map(({ project: p, finance: f }) => {
              const paid = f.total_paid || 0;
              const exp = f.total_expenses || 0;
              const profit = Math.max(0, paid - exp);
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 truncate">{p.code} — {p.title}</span>
                    <span className="text-[11px] text-indigo-700 font-bold shrink-0">
                      سود خالص: {profit.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 h-2.5">
                    <div className="bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, (paid / maxBarVal) * 100)}%` }} />
                    </div>
                    <div className="bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${Math.min(100, (exp / maxBarVal) * 100)}%` }} />
                    </div>
                    <div className="bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, (profit / maxBarVal) * 100)}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm divide-y divide-slate-100">
        {rows.map(({ project: p, finance: f }) => (
          <div key={p.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">{p.code}</span>
                <span className="font-bold text-slate-900 text-sm">{p.title}</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                قرارداد: <strong>{(f.total_amount || 0).toLocaleString("fa-IR")}</strong> • پرداختی:{" "}
                <strong className="text-emerald-700">{(f.total_paid || 0).toLocaleString("fa-IR")}</strong> • مانده:{" "}
                <strong className="text-amber-700">{(f.remaining || 0).toLocaleString("fa-IR")}</strong> تومان
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const raw = window.prompt(`مبلغ کل قرارداد «${p.title}» (تومان):`, String(f.total_amount || 100000000));
                  if (!raw) return;
                  const amt = Number(raw.replace(/,/g, ""));
                  if (!Number.isFinite(amt) || amt <= 0) {
                    window.alert("لطفاً مبلغ معتبر و مثبت وارد کنید.");
                    return;
                  }
                  try {
                    await api.upsertProjectContract(p.id, { total_amount: amt, currency: "تومان" });
                    await loadAll();
                  } catch (err) {
                    window.alert(err instanceof Error ? err.message : "خطا در ذخیره مبلغ قرارداد");
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
              >
                تعیین قیمت
              </button>
              <Link
                href={`/admin/projects/${p.id}?tab=finance`}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                مدیریت اقساط
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
