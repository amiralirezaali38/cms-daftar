"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, CalendarDays, FolderKanban, Plus, Puzzle, Search, Settings, X } from "lucide-react";
import { api, type Project } from "@/lib/api";

const QUICK_LINKS = [
  { href: "/admin/projects/new", label: "ثبت پروژه جدید", icon: Plus },
  { href: "/admin/pricing", label: "ماشین‌حساب و تعرفه‌ها", icon: Calculator },
  { href: "/admin/calendar", label: "تقویم و یادآورها", icon: CalendarDays },
  { href: "/admin/modules", label: "افزونه‌ها و قابلیت‌ها", icon: Puzzle },
  { href: "/admin/settings", label: "تنظیمات سامانه", icon: Settings },
];

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("daftar-open-command-palette", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("daftar-open-command-palette", onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    api
      .getProjects()
      .then((res) => setProjects(res.projects || []))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedProjects = projects
    .filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.client_name.toLowerCase().includes(q) ||
        (p.client_phone || "").includes(q) ||
        (p.client_national_id || "").includes(q)
      );
    })
    .slice(0, 6);

  const navigate = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] p-4"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="جستجوی سریع"
    >
      <div
        className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-emerald-600 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سریع پروژه، نام کارفرما، کد ملی یا موبایل..."
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-3 space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-slate-400 px-2">پروژه‌ها</div>
            {matchedProjects.length === 0 ? (
              <div className="text-xs text-slate-500 px-2 py-3 text-center">پرونده‌ای یافت نشد.</div>
            ) : (
              matchedProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/admin/projects/${p.id}`)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FolderKanban className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{p.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.code} • {p.client_name}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 shrink-0">{p.progress_percent}%</span>
                </button>
              ))
            )}
          </div>

          <div className="space-y-1 border-t border-slate-100 pt-2">
            <div className="text-[11px] font-bold text-slate-400 px-2">دسترسی سریع</div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => navigate(item.href)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
