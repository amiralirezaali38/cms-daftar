"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileDown, FileText, Loader2 } from "lucide-react";
import { api, type Project } from "@/lib/api";

export default function AdminReportsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getProjects()
      .then((res) => setProjects(res.projects || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <FileText className="w-6 h-6 text-emerald-600" />
        <h2 className="text-xl font-bold text-slate-900">صدور شناسنامه حقوقی PDF پروژه‌ها</h2>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm divide-y divide-slate-100">
        {projects.map((p) => (
          <div key={p.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">{p.code}</span>
                <Link href={`/admin/projects/${p.id}`} className="font-bold text-slate-900 text-sm hover:text-emerald-700">
                  {p.title}
                </Link>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                کارفرما: {p.client_name} • پیشرفت: {p.progress_percent}%
              </div>
            </div>
            <a
              href={api.getProjectReportPdfUrl(p.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>دانلود شناسنامه PDF</span>
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
