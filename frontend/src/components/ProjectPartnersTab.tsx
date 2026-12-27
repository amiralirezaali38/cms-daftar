"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Handshake, Loader2, Plus, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { buildWhatsAppUrl } from "@/lib/persian-utils";
import {
  ASSIGNMENT_STATUS_LABELS,
  SPECIALTY_LABELS,
  type PartnerAssignment,
  type PartnerEngineer,
} from "@/lib/phase5";
import PersianDatePicker from "./PersianDatePicker";

export default function ProjectPartnersTab({
  projectId,
  onStatusChanged,
}: {
  projectId: string;
  onStatusChanged?: () => void;
}) {
  const [partners, setPartners] = useState<PartnerEngineer[]>([]);
  const [assignments, setAssignments] = useState<PartnerAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [partnerId, setPartnerId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [managerNote, setManagerNote] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        api.getPartners(),
        api.getProjectAssignments(projectId),
      ]);
      setPartners(pRes.partners || []);
      setAssignments(aRes.assignments || []);
      if ((pRes.partners || []).length > 0) {
        setPartnerId((prev) => prev || pRes.partners[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت ارجاعات");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId) return;
    setError(null);
    try {
      await api.createAssignment(projectId, {
        partner_id: partnerId,
        due_date: dueDate || undefined,
        manager_note: managerNote.trim(),
      });
      setManagerNote("");
      await loadData();
      onStatusChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت ارجاع");
    }
  };

  const handleReview = async (id: string, action: "APPROVED" | "REVISION_REQUESTED") => {
    setError(null);
    try {
      if (action === "APPROVED") {
        const ok = window.confirm(
          "آیا فایل خروجی بررسی شد و کنترل کیفیت (تطابق با آخرین نقشه معماری و ضوابط نظام مهندسی) تایید می‌شود؟"
        );
        if (!ok) return;
        await api.reviewAssignment(id, "APPROVED", "", true);
      } else {
        const note = window.prompt("دلیل برگشت برای اصلاح:") || "";
        await api.reviewAssignment(id, "REVISION_REQUESTED", note, false);
      }
      await loadData();
      onStatusChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت بررسی ارجاع");
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAssign}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">مهندس همکار</label>
          <select
            value={partnerId}
            onChange={(e) => setPartnerId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {partners.length === 0 ? (
              <option value="">ابتدا همکار تعریف کنید</option>
            ) : (
              partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({SPECIALTY_LABELS[p.specialty]})
                </option>
              ))
            )}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">مهلت تحویل (شمسی)</label>
          <PersianDatePicker
            value={dueDate}
            onChange={setDueDate}
            placeholder="انتخاب تاریخ شمسی..."
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">توضیحات مدیر</label>
          <input
            value={managerNote}
            onChange={(e) => setManagerNote(e.target.value)}
            placeholder="مثلاً طراحی سازه ۵ طبقه"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={!partnerId}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>ارجاع کار</span>
        </button>
      </form>

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          هنوز هیچ ارجاعی به مهندسین همکار ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => {
            const meta = ASSIGNMENT_STATUS_LABELS[a.status] || ASSIGNMENT_STATUS_LABELS.ASSIGNED;
            const url = `${origin}/partner/${a.access_token}`;
            return (
              <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Handshake className="w-4 h-4 text-purple-600" />
                    <span className="font-bold text-sm text-slate-900">{a.partner?.name || "مهندس همکار"}</span>
                    <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.cls}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(url).catch(() => {});
                        setCopiedId(a.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedId === a.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>کپی لینک لابی همکار</span>
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        a.partner?.phone,
                        `سلام مهندس ${a.partner?.name || ""} عزیز،\nلینک اختصاصی دریافت نقشه پایه و بارگذاری خروجی:\n${url}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700"
                    >
                      <span>ارسال در واتساپ</span>
                    </a>
                    {a.status === "APPROVED" && (
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt("دلیل بازگشایی مجدد ارجاع (مثلاً تغییر نقشه معماری):", "تغییر نقشه معماری مبنا");
                          if (reason === null) return;
                          await api.reopenAssignment(a.id, reason);
                          await loadData();
                          onStatusChanged?.();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-300 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                      >
                        <span>بازگشایی مجدد (Re-open)</span>
                      </button>
                    )}
                    {a.status === "SUBMITTED" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReview(a.id, "APPROVED")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>تایید</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(a.id, "REVISION_REQUESTED")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>برگشت</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {a.output_file_name && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <span>فایل تحویلی: <strong>{a.output_file_name}</strong></span>
                    <a
                      href={api.getPartnerOutputUrl(a.id, true)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-semibold hover:underline"
                    >
                      دانلود جهت بازبینی
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
