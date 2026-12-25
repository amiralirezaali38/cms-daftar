"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, Download, FileText, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { DOC_CATEGORY_META, formatBytes } from "@/lib/phase3";
import type { DrawingDocument } from "@/lib/phase3-types";

export default function GuestSharePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    label: string;
    expires_at?: string | null;
    project: { code: string; title: string; usage_type: string };
    documents: DrawingDocument[];
  } | null>(null);

  useEffect(() => {
    api
      .getGuestShare(token)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "این لینک منقضی یا ابطال شده است."
        );
        setLoading(false);
      });
  }, [token]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-md w-full text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">عدم امکان دسترسی</h1>
          <p className="text-sm text-slate-600">
            {error || "این لینک منقضی یا ابطال شده است."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-1.5">
          <div className="text-xs text-slate-500">{data.label}</div>
          <h1 className="text-xl font-bold text-slate-900">{data.project.title}</h1>
          <p className="text-xs text-slate-500 font-mono">
            {data.project.code} • {data.project.usage_type}
          </p>
        </header>

        <section className="space-y-3">
          {data.documents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              هیچ نقشه اجرایی برای این لینک اشتراک منتشر نشده است.
            </div>
          ) : (
            data.documents.map((doc) => {
              const latest = doc.versions?.[0];
              if (!latest) return null;
              const downloadUrl = api.getVersionFileUrl(latest.id, {
                download: true,
                guestToken: token,
              });
              return (
                <div
                  key={doc.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{doc.title}</div>
                      <div className="text-xs text-slate-500">
                        {DOC_CATEGORY_META[doc.category] || doc.category} • نسخه{" "}
                        {latest.version_number} • {formatBytes(latest.file_size)}
                      </div>
                    </div>
                  </div>
                  <a
                    href={downloadUrl}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>دانلود</span>
                  </a>
                </div>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}
