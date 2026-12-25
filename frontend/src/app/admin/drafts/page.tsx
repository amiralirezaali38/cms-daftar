"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Inbox, Loader2, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { DraftApprovalItem } from "@/lib/phase5";

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<DraftApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDrafts();
      setDrafts(res.drafts || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت پیش‌نویس‌ها");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleApprove = async (id: string) => {
    await api.approveDraft(id);
    await load();
  };

  const handleReject = async (id: string) => {
    const note = window.prompt("دلیل رد / اصلاح پیش‌نویس:") || "";
    await api.rejectDraft(id, note);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 font-bold text-slate-900">
        <Inbox className="w-5 h-5 text-emerald-600" />
        <h2 className="text-lg">کارتابل تایید پیش‌نویس‌ها و خروجی همکاران</h2>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : drafts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          هیچ آیتمی در صف تایید مدیر وجود ندارد.
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((d) => (
            <div key={d.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {d.item_type}
                  </span>
                  <span className="font-bold text-sm text-slate-900">
                    {d.project?.title || "پروژه"}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      d.status === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : d.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {d.status}
                  </span>
                </div>
                {d.reviewer_note && (
                  <p className="text-xs text-slate-500">یادداشت مدیر: {d.reviewer_note}</p>
                )}
              </div>

              {d.status === "PENDING" && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApprove(d.id)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تایید و انتشار</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(d.id)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>برگشت</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
