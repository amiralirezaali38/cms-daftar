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
  const grandRem = rows.reduce((s, r) => s + (r.finance.remaining || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Wallet className="w-6 h-6 text-emerald-600" />
        <h2 className="text-xl font-bold text-slate-900">امور مالی، قراردادها و اقساط پروژه‌ها</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-slate-500">جمع کل قراردادها</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">{grandTotal.toLocaleString("fa-IR")} تومان</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-emerald-700">کل دریافتی‌ها</div>
          <div className="text-xl font-extrabold text-emerald-800 mt-1">{grandPaid.toLocaleString("fa-IR")} تومان</div>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-sm">
          <div className="text-xs text-amber-800">کل مانده مطالبات</div>
          <div className="text-xl font-extrabold text-amber-900 mt-1">{grandRem.toLocaleString("fa-IR")} تومان</div>
        </div>
      </div>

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
