"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Plus, Trash2, Wallet } from "lucide-react";
import { api, type FinanceSummary } from "@/lib/api";
import PersianDatePicker from "./PersianDatePicker";
import { formatJalaliShort } from "@/lib/jalali";

export default function ProjectFinanceTab({ projectId }: { projectId: string }) {
  const [data, setData] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [totalAmount, setTotalAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [savingContract, setSavingContract] = useState(false);

  const [payTitle, setPayTitle] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payEntryType, setPayEntryType] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [payDue, setPayDue] = useState("");
  const [payStatus, setPayStatus] = useState<"PENDING" | "PAID">("PENDING");
  const [addingPay, setAddingPay] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProjectFinance(projectId);
      setData(res);
      setTotalAmount(res.contract ? String(res.contract.total_amount) : "");
      setNotes(res.contract?.notes || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات مالی");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContract(true);
    setError(null);
    try {
      const res = await api.upsertProjectContract(projectId, {
        total_amount: Number(totalAmount) || 0,
        currency: "تومان",
        notes,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره قرارداد");
    } finally {
      setSavingContract(false);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTitle.trim() || !Number(payAmount)) return;
    setAddingPay(true);
    setError(null);
    try {
      const res = await api.createProjectPayment(projectId, {
        title: payTitle.trim(),
        amount: Number(payAmount),
        entry_type: payEntryType,
        due_date: payDue || undefined,
        status: payEntryType === "EXPENSE" ? "PAID" : payStatus,
      });
      setData(res);
      setPayTitle("");
      setPayAmount("");
      setPayDue("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت قسط");
    } finally {
      setAddingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
      </div>
    );
  }

  const fmt = (n: number) => `${(n || 0).toLocaleString("fa-IR")} تومان`;

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-slate-500">مبلغ کل قرارداد</div>
          <div className="text-lg font-extrabold text-slate-900 mt-1">{fmt(data?.total_amount || 0)}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-emerald-700">دریافتی از کارفرما</div>
          <div className="text-lg font-extrabold text-emerald-800 mt-1">{fmt(data?.total_paid || 0)}</div>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-rose-700">پرداختی همکاران / هزینه‌ها</div>
          <div className="text-lg font-extrabold text-rose-800 mt-1">{fmt(data?.total_expenses || 0)}</div>
        </div>
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs text-indigo-700">سود خالص واقعی پروژه</div>
          <div className="text-lg font-extrabold text-indigo-900 mt-1">
            {fmt((data?.net_profit ?? (data?.total_paid || 0)) || 0)}
          </div>
        </div>
      </div>

      {/* Contract Form */}
      <form onSubmit={handleSaveContract} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">مبلغ کل قرارداد (تومان)</label>
          <input
            type="number"
            min={0}
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
            placeholder="مثلاً 150000000"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label className="text-xs font-medium text-slate-700">شرح قرارداد / شماره سند</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثلاً قرارداد طراحی فاز ۱ و ۲"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={savingContract}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          {savingContract ? "در حال ذخیره..." : "ذخیره قرارداد"}
        </button>
      </form>

      {/* Add Payment / Partner Payout */}
      <form onSubmit={handleAddPayment} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPayEntryType("INCOME")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              payEntryType === "INCOME"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-slate-50 text-slate-600 border-slate-200"
            }`}
          >
            دریافتی از کارفرما (قسط)
          </button>
          <button
            type="button"
            onClick={() => setPayEntryType("EXPENSE")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              payEntryType === "EXPENSE"
                ? "bg-rose-600 text-white border-rose-600"
                : "bg-slate-50 text-slate-600 border-slate-200"
            }`}
          >
            پرداختی به همکار / هزینه پروژه
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <div className="sm:col-span-2 space-y-1">
          <label className="text-xs font-medium text-slate-700">
            {payEntryType === "EXPENSE" ? "شرح پرداختی همکار / هزینه" : "عنوان قسط / صورت‌وضعیت"}
          </label>
          <input
            required
            value={payTitle}
            onChange={(e) => setPayTitle(e.target.value)}
            placeholder={payEntryType === "EXPENSE" ? "مثال: حق‌الزحمه مهندس سازه" : "مثال: پیش‌پرداخت فاز ۱"}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">مبلغ (تومان)</label>
          <input
            required
            type="number"
            min={1}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">تاریخ (شمسی)</label>
          <PersianDatePicker value={payDue} onChange={setPayDue} />
        </div>
        <button
          type="submit"
          disabled={addingPay}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-white text-sm font-semibold cursor-pointer ${
            payEntryType === "EXPENSE" ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>{payEntryType === "EXPENSE" ? "ثبت هزینه" : "ثبت قسط"}</span>
        </button>
        </div>
      </form>

      {/* Payments List */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
          <Wallet className="w-4 h-4 text-emerald-600" />
          <h4>لیست اقساط و پرداخت‌ها ({data?.payments?.length || 0})</h4>
        </div>
        {!data?.payments?.length ? (
          <p className="text-xs text-slate-500 py-4 text-center">هنوز قسطی ثبت نشده است.</p>
        ) : (
          <div className="space-y-2">
            {data.payments.map((p) => (
              <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{p.title}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        p.entry_type === "EXPENSE"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {p.entry_type === "EXPENSE" ? "پرداختی همکار / هزینه" : "قسط کارفرما"}
                    </span>
                  </div>
                  <div className="text-slate-500">
                    مبلغ: <strong>{fmt(p.amount)}</strong>
                    {p.due_date ? ` • تاریخ: ${formatJalaliShort(p.due_date)}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = p.status === "PAID" ? "PENDING" : "PAID";
                      const res = await api.updateProjectPayment(p.id, { status: next });
                      setData(res);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      p.status === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800 hover:bg-emerald-100 hover:text-emerald-800"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{p.status === "PAID" ? "پرداخت‌شده" : "تایید پرداخت"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.deleteProjectPayment(p.id);
                      setData(res);
                    }}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="حذف قسط"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
