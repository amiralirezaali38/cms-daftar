"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, MessageSquare, Play } from "lucide-react";
import { api } from "@/lib/api";
import type { SmsLog, SmsTemplate } from "@/lib/phase5";

export default function SmsPage() {
  const [templates, setTemplates] = useState<SmsTemplate[]>([]);
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [nudgeMsg, setNudgeMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, lRes] = await Promise.all([api.getSmsTemplates(), api.getSmsLogs()]);
      setTemplates(tRes.templates || []);
      setLogs(lRes.logs || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunNudge = async () => {
    const res = await api.runAutoNudge();
    setNudgeMsg(
      `بررسی انجام شد: ${res.stale_projects} پروژه منتظر بیش از ${res.checked_days} روز یافت شد و ${res.reminders_sent} یادآور ثبت/ارسال شد.`
    );
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <MessageSquare className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg">پترن‌های پیامک و یادآور هوشمند</h2>
        </div>
        <button
          type="button"
          onClick={handleRunNudge}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>اجرای دستی یادآور هوشمند (Auto-Nudge)</span>
        </button>
      </div>

      {nudgeMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {nudgeMsg}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">قالب‌های پترن پیامک</h3>
            {templates.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 font-mono">{t.event_key}</span>
                  <span className="text-slate-500 font-mono">{t.pattern_code}</span>
                </div>
                <p className="text-slate-600">{t.body_template}</p>
              </div>
            ))}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">تاریخچه ارسال پیامک</h3>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">هنوز پیامکی ثبت نشده است.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {logs.map((l) => (
                  <div key={l.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold font-mono text-slate-800">{l.event_key}</div>
                      <div className="text-slate-500" dir="ltr">{l.recipient_phone}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                      {l.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
