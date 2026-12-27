"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  CheckCircle2,
  FileText,
  Handshake,
  Layers,
  Loader2,
  MessageCircle,
  MessageSquare,
  Puzzle,
  Send,
  Sparkles,
  Stamp,
  Users,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettings } from "@/lib/settings";

interface ModuleCardItem {
  key: keyof SystemSettings;
  extraKeys?: Array<keyof SystemSettings>;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}

const MODULES: ModuleCardItem[] = [
  {
    key: "modules.partners",
    title: "همکاران برون‌سپاری (سازه، مکانیک، برق...)",
    description: "ارسال نقشه پایه به مهندسین همکار، لابی اختصاصی با کد پیامکی و دریافت خروجی.",
    icon: Handshake,
    tone: "text-purple-600 bg-purple-50",
  },
  {
    key: "modules.finance",
    title: "امور مالی، قراردادها و اقساط",
    description: "مدیریت قراردادها، ثبت اقساط، وضعیت پرداخت و نمایش مانده حساب در لابی کارفرما.",
    icon: Wallet,
    tone: "text-emerald-600 bg-emerald-50",
  },
  {
    key: "modules.team",
    extraKeys: ["modules.drafts"],
    title: "تیم داخلی، سطح دسترسی و کارتابل پیش‌نویس",
    description: "تعریف منشی، کارآموز و همکار فنی با تایید دو مرحله‌ای پیش از ارسال به کارفرما.",
    icon: Users,
    tone: "text-blue-600 bg-blue-50",
  },
  {
    key: "modules.templates",
    title: "قالب‌ساز مراحل پروژه",
    description: "ساخت و ویرایش قالب‌های اختصاصی مراحل با وزن درصدی و زمان‌بندی خودکار.",
    icon: Layers,
    tone: "text-indigo-600 bg-indigo-50",
  },
  {
    key: "modules.sms_panel",
    title: "پنل پیشرفته الگوها و گزارش پیامک",
    description: "ویرایش متن الگوهای پیامک خدماتی، مشاهده گزارش ارسال و اجرای یادآور هوشمند.",
    icon: MessageSquare,
    tone: "text-teal-600 bg-teal-50",
  },
  {
    key: "modules.digital_stamp",
    title: "مُهر دیجیتال رسمی روی PDF",
    description: "آپلود مُهر شفاف دفتر و اعمال خودکار روی نقشه‌ها پس از تایید پروانه.",
    icon: Stamp,
    tone: "text-amber-600 bg-amber-50",
  },
  {
    key: "modules.pdf_report",
    title: "صدور شناسنامه حقوقی PDF",
    description: "خروجی رسمی تاریخچه پروژه، مراحل، تاییدیه‌ها و کد QR رهگیری.",
    icon: FileText,
    tone: "text-slate-700 bg-slate-100",
  },
  {
    key: "modules.portfolio",
    title: "ویترین عمومی رزومه و فرم مشاوره",
    description: "صفحه معرفی نمونه‌کارها با انتشار خودکار پروژه‌های تکمیل‌شده و دریافت سرنخ مشتری.",
    icon: Briefcase,
    tone: "text-rose-600 bg-rose-50",
  },
  {
    key: "modules.telegram",
    title: "افزونه تلگرام (دوطرفه: ارسال نقشه + دریافت مدارک)",
    description: "ارسال نقشه با دکمه تایید/رد در تلگرام کارفرما و ذخیره خودکار فایل‌های ارسالی کارفرما در سامانه.",
    icon: Send,
    tone: "text-sky-600 bg-sky-50",
  },
  {
    key: "modules.eitaa",
    title: "افزونه ایتا (ایتایار — داخل ایران و بدون فیلتر)",
    description: "ارسال مستقیم فایل نقشه و پیام به کانال یا گروه کارفرما در ایتا از طریق توکن ایتایار.",
    icon: MessageSquare,
    tone: "text-orange-600 bg-orange-50",
  },
  {
    key: "modules.whatsapp",
    title: "افزونه واتساپ (ارسال و دریافت خودکار فایل)",
    description: "اتصال به WAHA / Evolution API برای ارسال نقشه به واتساپ کارفرما و ثبت خودکار مدارک ارسالی او.",
    icon: MessageCircle,
    tone: "text-green-600 bg-green-50",
  },
];

export default function AdminModulesPage() {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        setSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...res.settings });
      })
      .finally(() => setLoading(false));
  }, []);

  const persist = async (patch: Partial<SystemSettings>, label: string) => {
    setSavingKey(label);
    setNotice(null);
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      await api.updateSettings(patch);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("daftar-settings-updated", { detail: next }));
      }
      setNotice(`تغییرات «${label}» با موفقیت اعمال شد و منو بلافاصله بروزرسانی گردید.`);
    } finally {
      setSavingKey(null);
    }
  };

  const applyPreset = async (mode: "SIMPLE" | "PRO") => {
    const val = mode === "PRO";
    const patch: Partial<SystemSettings> = {
      "modules.partners": val,
      "modules.finance": val,
      "modules.team": val,
      "modules.drafts": val,
      "modules.templates": val,
      "modules.sms_panel": val,
      "modules.digital_stamp": val,
      "modules.pdf_report": val,
      "modules.portfolio": val,
      "modules.telegram": val,
      "modules.eitaa": val,
      "modules.whatsapp": val,
      "team.mode": val ? "TEAM" : "SOLO",
    };
    await persist(patch, mode === "SIMPLE" ? "حالت پایه فوق‌ساده" : "حالت کامل حرفه‌ای");
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <section className="bg-gradient-to-l from-slate-900 to-slate-800 text-white rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Puzzle className="w-6 h-6 text-emerald-400" />
            <h2 className="text-xl font-bold">افزونه‌ها و قابلیت‌های سامانه</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-300">
            پنل شما در حالت پایه فوق‌ساده است. هر قابلیتی را که نیاز دارید با یک کلیک روشن یا خاموش کنید.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() => applyPreset("SIMPLE")}
            className="px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-bold hover:bg-white/20 cursor-pointer"
          >
            حالت پایه ساده (خلوت)
          </button>
          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() => applyPreset("PRO")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>فعال‌سازی همه امکانات</span>
          </button>
        </div>
      </section>

      {notice && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          const enabled = Boolean(settings[mod.key]);
          const isSaving = savingKey === mod.title;
          return (
            <div
              key={mod.key}
              className={`bg-white rounded-2xl p-5 border transition shadow-sm flex items-start justify-between gap-4 ${
                enabled ? "border-emerald-300 ring-1 ring-emerald-100" : "border-slate-200"
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${mod.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{mod.title}</h3>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {enabled ? "فعال" : "خاموش"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">{mod.description}</p>
                  {enabled && (mod.key === "modules.telegram" || mod.key === "modules.eitaa" || mod.key === "modules.whatsapp") && (
                    <Link
                      href="/admin/messengers"
                      className="inline-block mt-1.5 text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      تنظیم توکن و مشاهده راهنمای گام‌به‌گام ←
                    </Link>
                  )}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                disabled={isSaving}
                onClick={() => {
                  const nextVal = !enabled;
                  const patch: Partial<SystemSettings> = { [mod.key]: nextVal };
                  if (mod.extraKeys) {
                    mod.extraKeys.forEach((ek) => {
                      (patch as Record<string, unknown>)[ek] = nextVal;
                    });
                  }
                  if (mod.key === "modules.team") {
                    patch["team.mode"] = nextVal ? "TEAM" : "SOLO";
                  }
                  persist(patch, mod.title);
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition cursor-pointer ${
                  enabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    enabled ? "-translate-x-6" : "-translate-x-1"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
