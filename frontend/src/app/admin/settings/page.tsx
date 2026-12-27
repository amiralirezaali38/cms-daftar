"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Database, FileSpreadsheet, Loader2, Save } from "lucide-react";
import { api } from "@/lib/api";
import StampSettingsSection from "@/components/StampSettingsSection";
import {
  DEFAULT_SYSTEM_SETTINGS,
  FILE_FORMAT_OPTIONS,
  PDF_SECTION_OPTIONS,
  PROJECT_TEMPLATE_OPTIONS,
  type FinanceVisibility,
  type QueueMode,
  type SmsMode,
  type StampPosition,
  type SystemSettings,
  type TeamMode,
} from "@/lib/settings";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        setSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...res.settings });
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "خطا در دریافت تنظیمات");
        setLoading(false);
      });
  }, []);

  const updateSetting = <K extends keyof SystemSettings>(key: K, value: SystemSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setMessage(null);
  };

  const toggleArrayItem = (
    key: "workflow.templates" | "revisions.allowed_formats" | "pdf.sections",
    item: string
  ) => {
    setSettings((prev) => {
      const current = prev[key];
      const next = current.includes(item)
        ? current.filter((x) => x !== item)
        : [...current, item];
      return { ...prev, [key]: next };
    });
    setMessage(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...res.settings });
      setMessage("تنظیمات با موفقیت ذخیره شد. تغییرات منو پس از بازخوانی اعمال می‌شوند.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-600 text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>در حال بارگذاری تنظیمات...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
    <form onSubmit={handleSave} className="space-y-6">
      {message && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Office Info */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">مشخصات دفتر فنی</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="s-office-name" className="block text-sm font-medium text-slate-700">
              نام دفتر فنی
            </label>
            <input
              id="s-office-name"
              type="text"
              value={settings["office.name"]}
              onChange={(e) => updateSetting("office.name", e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="s-license-no" className="block text-sm font-medium text-slate-700">
              شماره پروانه
            </label>
            <input
              id="s-license-no"
              type="text"
              value={settings["office.license_no"]}
              onChange={(e) => updateSetting("office.license_no", e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Feature Flags */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">ماژول‌های فعال (Feature Flags)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <FlagCheckbox
            label="ماژول مالی و اقساط"
            checked={settings["modules.finance"]}
            onChange={(v) => updateSetting("modules.finance", v)}
          />
          <FlagCheckbox
            label="ویترین عمومی رزومه"
            checked={settings["modules.portfolio"]}
            onChange={(v) => updateSetting("modules.portfolio", v)}
          />
          <FlagCheckbox
            label="همکاران برون‌سپاری"
            checked={settings["modules.partners"]}
            onChange={(v) => updateSetting("modules.partners", v)}
          />
          <FlagCheckbox
            label="مدیریت تیم (چندکاربره)"
            checked={settings["modules.team"]}
            onChange={(v) => updateSetting("modules.team", v)}
          />
          <FlagCheckbox
            label="مُهر دیجیتال خودکار"
            checked={settings["modules.digital_stamp"]}
            onChange={(v) => updateSetting("modules.digital_stamp", v)}
          />
          <FlagCheckbox
            label="صدور PDF شناسنامه حقوقی"
            checked={settings["modules.pdf_report"]}
            onChange={(v) => updateSetting("modules.pdf_report", v)}
          />
          <FlagCheckbox
            label="وب‌اپلیکیشن (PWA)"
            checked={settings["modules.pwa"]}
            onChange={(v) => updateSetting("modules.pwa", v)}
          />
        </div>
      </section>

      {/* Workflow & Team */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">صف پروژه و حالت کاربری</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="s-queue" className="block text-sm font-medium text-slate-700">
              روش اولویت‌بندی صف
            </label>
            <select
              id="s-queue"
              value={settings["workflow.queue_mode"]}
              onChange={(e) => updateSetting("workflow.queue_mode", e.target.value as QueueMode)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="FIFO">FIFO (نوبت ثبت)</option>
              <option value="DEADLINE">سررسید</option>
              <option value="MANUAL">دستی</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="s-team" className="block text-sm font-medium text-slate-700">
              حالت کاربری
            </label>
            <select
              id="s-team"
              value={settings["team.mode"]}
              onChange={(e) => {
                const v = e.target.value as TeamMode;
                updateSetting("team.mode", v);
                updateSetting("modules.team", v === "TEAM");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="SOLO">تک‌کاربره</option>
              <option value="TEAM">تیمی</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="s-stamp-pos" className="block text-sm font-medium text-slate-700">
              موقعیت پیش‌فرض مُهر
            </label>
            <select
              id="s-stamp-pos"
              value={settings["stamp.default_position"]}
              onChange={(e) =>
                updateSetting("stamp.default_position", e.target.value as StampPosition)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="bottom-left">پایین چپ</option>
              <option value="bottom-right">پایین راست</option>
              <option value="top-left">بالا چپ</option>
              <option value="top-right">بالا راست</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PROJECT_TEMPLATE_OPTIONS.map((t) => (
            <FlagCheckbox
              key={t.id}
              label={t.label}
              checked={settings["workflow.templates"].includes(t.id)}
              onChange={() => toggleArrayItem("workflow.templates", t.id)}
            />
          ))}
        </div>
      </section>

      {/* Revisions & SMS */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">نقشه‌ها، پیامک و لابی کارفرما</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="s-max-free" className="block text-sm font-medium text-slate-700">
              سقف اصلاحیه رایگان
            </label>
            <input
              id="s-max-free"
              type="number"
              min={0}
              value={settings["revisions.max_free"]}
              onChange={(e) => updateSetting("revisions.max_free", Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="s-sms" className="block text-sm font-medium text-slate-700">
              رفتار پیامک
            </label>
            <select
              id="s-sms"
              value={settings["sms.mode"]}
              onChange={(e) => updateSetting("sms.mode", e.target.value as SmsMode)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="AUTO">خودکار</option>
              <option value="MANUAL">دستی</option>
              <option value="HYBRID">ترکیبی</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="s-nudge" className="block text-sm font-medium text-slate-700">
              یادآور هوشمند (روز)
            </label>
            <input
              id="s-nudge"
              type="number"
              min={1}
              value={settings["sms.nudge_days"]}
              onChange={(e) => updateSetting("sms.nudge_days", Number(e.target.value) || 3)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="s-fin-vis" className="block text-sm font-medium text-slate-700">
              نمایش مالی در لابی
            </label>
            <select
              id="s-fin-vis"
              value={settings["lobby.finance_visibility"]}
              onChange={(e) => {
                const v = e.target.value as FinanceVisibility;
                updateSetting("lobby.finance_visibility", v);
                updateSetting("modules.finance", v !== "OFF");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="FULL">کامل</option>
              <option value="WARNING_ONLY">فقط هشدار</option>
              <option value="OFF">خاموش</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-sm font-medium text-slate-700">فرمت‌های مجاز فایل</span>
          <div className="flex flex-wrap gap-2">
            {FILE_FORMAT_OPTIONS.map((fmt) => {
              const active = settings["revisions.allowed_formats"].includes(fmt);
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => toggleArrayItem("revisions.allowed_formats", fmt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    active
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  {fmt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-sm font-medium text-slate-700">اجزای شناسنامه PDF</span>
          <div className="flex flex-wrap gap-2">
            {PDF_SECTION_OPTIONS.map((sec) => (
              <FlagCheckbox
                key={sec.id}
                label={sec.label}
                checked={settings["pdf.sections"].includes(sec.id)}
                onChange={() => toggleArrayItem("pdf.sections", sec.id)}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 shadow-sm cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</span>
        </button>
      </div>
    </form>

    {/* One-Click Backup & Excel CSV Export */}
    <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900">پشتیبان‌گیری و خروجی اکسل (Excel / JSON)</h3>
        <p className="text-xs text-slate-500 mt-1">
          در هر زمان می‌توانید یک نسخه کامل پشتیبان از کل اطلاعات سامانه یا فایل اکسل پروژه‌ها و امور مالی دانلود کنید.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={async () => {
            const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081";
            const resp = await fetch(`${apiBase}/api/v1/admin/backup/full.zip`, { credentials: "include" });
            if (!resp.ok) return;
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `daftar-fani-full-backup-${new Date().toISOString().slice(0, 10)}.zip`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer shadow-sm"
        >
          <Database className="w-4 h-4" />
          <span>دانلود بکاپ کامل کل پروژه (دیتابیس + همه نقشه‌ها و فایل‌ها ZIP)</span>
        </button>

        <button
          type="button"
          onClick={async () => {
            const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081";
            const resp = await fetch(`${apiBase}/api/v1/admin/backup/export`, { credentials: "include" });
            const json = await resp.json();
            const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `daftar-fani-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
        >
          <Database className="w-4 h-4" />
          <span>دانلود بکاپ کامل سامانه (JSON)</span>
        </button>

        <button
          type="button"
          onClick={async () => {
            const pRes = await api.getProjects();
            const projects = pRes.projects || [];
            const header = ["کد پروژه", "عنوان", "کارفرما", "موبایل", "کاربری", "متراژ", "طبقات", "پیشرفت (%)", "وضعیت"];
            const lines = [header.join(",")];
            projects.forEach((p) => {
              const row = [
                p.code,
                `"${(p.title || "").replace(/"/g, '""')}"`,
                `"${(p.client_name || "").replace(/"/g, '""')}"`,
                p.client_phone || "",
                p.usage_type || "",
                String(p.area_sqm || 0),
                String(p.floors || 1),
                String(p.progress_percent || 0),
                p.status,
              ];
              lines.push(row.join(","));
            });
            const csv = "\uFEFF" + lines.join("\n");
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `daftar-fani-projects-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>خروجی اکسل پروژه‌ها (CSV)</span>
        </button>
      </div>
    </section>

    <StampSettingsSection />
    </div>
  );
}

function FlagCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer ${
        checked ? "border-emerald-400 bg-emerald-50/50 text-emerald-900" : "border-slate-200"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-emerald-600"
      />
      <span>{label}</span>
    </label>
  );
}
