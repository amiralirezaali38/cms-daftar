"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, PhoneCall } from "lucide-react";
import { api } from "@/lib/api";
import type { ConsultationLead } from "@/lib/phase6";

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<ConsultationLead[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetLeads();
      setLeads(res.leads || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (id: string, status: string) => {
    await api.adminUpdateLeadStatus(id, status);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 font-bold text-slate-900">
        <PhoneCall className="w-5 h-5 text-emerald-600" />
        <h2 className="text-lg">درخواست‌های مشاوره ثبت‌شده از ویترین عمومی</h2>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          هنوز درخواست مشاوره‌ای ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {leads.map((l) => (
            <div key={l.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-bold text-sm text-slate-900">{l.full_name}</div>
                <div className="text-xs text-slate-500" dir="ltr">
                  {l.phone} • {l.usage_type} • {l.area_sqm} m² • {l.city_district}
                </div>
                {l.message && <p className="text-xs text-slate-600">{l.message}</p>}
              </div>
              <select
                value={l.status}
                onChange={(e) => changeStatus(l.id, e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="NEW">جدید</option>
                <option value="CONTACTED">تماس گرفته شد</option>
                <option value="CONVERTED">تبدیل به پروژه</option>
                <option value="CLOSED">بسته‌شده</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
