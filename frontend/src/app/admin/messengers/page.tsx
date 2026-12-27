"use client";

import React, { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, HelpCircle, Loader2, MessageCircle, MessageSquare, Save, Send, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettings } from "@/lib/settings";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081";

export default function AdminMessengersPage() {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        const merged = { ...DEFAULT_SYSTEM_SETTINGS, ...res.settings };
        if (!merged["telegram.webhook_secret"]) merged["telegram.webhook_secret"] = "tg-daftar-secret-2026";
        if (!merged["eitaa.webhook_secret"]) merged["eitaa.webhook_secret"] = "eitaa-daftar-secret-2026";
        if (!merged["whatsapp.webhook_secret"]) merged["whatsapp.webhook_secret"] = "wa-daftar-secret-2026";
        setSettings(merged);
      })
      .finally(() => setLoading(false));
  }, []);

  const setField = (key: keyof SystemSettings, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (keys: Array<keyof SystemSettings>, label: string) => {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const patch: Partial<SystemSettings> = {};
      keys.forEach((k) => {
        (patch as Record<string, unknown>)[k] = settings[k] ?? "";
      });
      await api.updateSettings(patch);
      setNotice(`تنظیمات ${label} با موفقیت ذخیره شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (channel: "TELEGRAM" | "EITAA" | "WHATSAPP") => {
    setTesting(channel);
    setNotice(null);
    setError(null);
    try {
      const res = await api.testMessenger(channel);
      if (res.ok) setNotice(res.message);
      else setError(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تست اتصال");
    } finally {
      setTesting(null);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const tgWebhookUrl = `${API_BASE}/api/v1/webhooks/telegram/${settings["telegram.webhook_secret"] || "secret"}`;
  const eitaaWebhookUrl = `${API_BASE}/api/v1/webhooks/eitaa/${settings["eitaa.webhook_secret"] || "secret"}`;
  const waWebhookUrl = `${API_BASE}/api/v1/webhooks/whatsapp/${settings["whatsapp.webhook_secret"] || "secret"}`;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h2 className="text-xl font-bold text-slate-900">تنظیمات و راهنمای اتصال پیام‌رسان‌ها</h2>
        <p className="text-xs text-slate-500 mt-1">
          هر پیام‌رسانی که در بخش «افزونه‌ها» فعال کرده‌اید، توکن آن را اینجا وارد کنید تا ارسال نقشه و دریافت مدارک کارفرما خودکار انجام شود.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* 1. TELEGRAM */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">۱. ربات تلگرام (دوطرفه: ارسال + دریافت فایل)</h3>
              <span className={`text-[11px] font-bold ${settings["modules.telegram"] ? "text-emerald-600" : "text-slate-400"}`}>
                {settings["modules.telegram"] ? "افزونه فعال است ✓" : "در بخش افزونه‌ها خاموش است"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing === "TELEGRAM"}
              onClick={() => handleTest("TELEGRAM")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{testing === "TELEGRAM" ? "در حال تست..." : "تست اتصال"}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(["telegram.bot_token", "telegram.webhook_secret"], "تلگرام")}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>ذخیره</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">توکن ربات تلگرام (Bot Token)</label>
            <input
              dir="ltr"
              value={settings["telegram.bot_token"] || ""}
              onChange={(e) => setField("telegram.bot_token", e.target.value)}
              placeholder="123456789:AAHxxxxxxxxxxxxxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">کلید امنیتی Webhook</label>
            <input
              dir="ltr"
              value={settings["telegram.webhook_secret"] || ""}
              onChange={(e) => setField("telegram.webhook_secret", e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
          <span className="font-mono text-slate-600 truncate" dir="ltr">Webhook: {tgWebhookUrl}</span>
          <button
            type="button"
            onClick={() => copyText("tg", tgWebhookUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold cursor-pointer shrink-0"
          >
            {copiedKey === "tg" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>کپی آدرس</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-200 text-xs text-sky-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-sky-900">
            <HelpCircle className="w-4 h-4" />
            <span>راهنمای گام‌به‌گام دریافت توکن تلگرام:</span>
          </div>
          <ol className="list-decimal list-inside space-y-1">
            <li>در تلگرام وارد ربات رسمی <strong className="font-mono" dir="ltr">@BotFather</strong> شوید و دستور <code className="font-mono bg-white px-1 rounded">/newbot</code> را بفرستید.</li>
            <li>یک نام فارسی (مثل «دفتر فنی پارس») و یک یوزرنیم انگلیسی که به <code className="font-mono">bot</code> ختم شود انتخاب کنید.</li>
            <li>توکن داده‌شده (`HTTP API Token`) را کپی کرده و در کادر بالا وارد و ذخیره کنید.</li>
            <li>برای دریافت خودکار فایل‌های کارفرما، آدرس Webhook بالا را روی دامنه سرور خود با <code className="font-mono" dir="ltr">setWebhook</code> ثبت کنید؛ وقتی کارفرما در ربات شماره خود را بفرستد، پرونده‌اش خودکار متصل می‌شود.</li>
          </ol>
        </div>
      </section>

      {/* 2. EITAA */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">۲. ایتا (از طریق سرویس رسمی ایتایار — بدون فیلتر)</h3>
              <span className={`text-[11px] font-bold ${settings["modules.eitaa"] ? "text-emerald-600" : "text-slate-400"}`}>
                {settings["modules.eitaa"] ? "افزونه فعال است ✓" : "در بخش افزونه‌ها خاموش است"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing === "EITAA"}
              onClick={() => handleTest("EITAA")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-orange-300 bg-orange-50 text-orange-800 text-xs font-bold hover:bg-orange-100 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>تست اتصال</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(["eitaa.api_token", "eitaa.default_chat_id", "eitaa.webhook_secret"], "ایتا")}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>ذخیره</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">توکن ایتایار (Eitaayar API Token)</label>
            <input
              dir="ltr"
              value={settings["eitaa.api_token"] || ""}
              onChange={(e) => setField("eitaa.api_token", e.target.value)}
              placeholder="bot123456:xxxxxxxx-xxxx-xxxx"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">شناسه کانال یا گروه پیش‌فرض (chat_id)</label>
            <input
              dir="ltr"
              value={settings["eitaa.default_chat_id"] || ""}
              onChange={(e) => setField("eitaa.default_chat_id", e.target.value)}
              placeholder="مثال: 12345678"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-medium text-slate-700">کلید امنیتی وب‌هوک دریافت خودکار ایتا (Webhook Secret)</label>
            <input
              dir="ltr"
              value={settings["eitaa.webhook_secret"] || ""}
              onChange={(e) => setField("eitaa.webhook_secret", e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
          <span className="font-mono text-slate-600 truncate" dir="ltr">Webhook: {eitaaWebhookUrl}</span>
          <button
            type="button"
            onClick={() => copyText("eitaa", eitaaWebhookUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold cursor-pointer shrink-0"
          >
            {copiedKey === "eitaa" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>کپی آدرس</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-200 text-xs text-orange-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-orange-900">
            <HelpCircle className="w-4 h-4" />
            <span>راهنمای گام‌به‌گام دریافت توکن ایتا:</span>
          </div>
          <ol className="list-decimal list-inside space-y-1">
            <li>وارد سایت رسمی <strong className="font-mono">eitaayar.ir</strong> شوید و با شماره ایتای خود لاگین کنید.</li>
            <li>از منوی «توکن من»، کلید API را کپی کرده و در فیلد بالا قرار دهید.</li>
            <li>ربات ایتایار را به‌عنوان <strong>ادمین</strong> به کانال یا گروه کارفرما اضافه کنید و عدد <code className="font-mono">chat_id</code> را از پنل ایتایار برداشته و در کادر بالا ذخیره کنید.</li>
          </ol>
        </div>
      </section>

      {/* 3. WHATSAPP */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">۳. واتساپ (دوطرفه: ارسال نقشه + دریافت خودکار مدارک)</h3>
              <span className={`text-[11px] font-bold ${settings["modules.whatsapp"] ? "text-emerald-600" : "text-slate-400"}`}>
                {settings["modules.whatsapp"] ? "افزونه فعال است ✓" : "در بخش افزونه‌ها خاموش است"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing === "WHATSAPP"}
              onClick={() => handleTest("WHATSAPP")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-green-300 bg-green-50 text-green-800 text-xs font-bold hover:bg-green-100 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>تست اتصال</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(["whatsapp.api_url", "whatsapp.api_key", "whatsapp.webhook_secret"], "واتساپ")}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>ذخیره</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">آدرس سرویس API (WAHA / Evolution)</label>
            <input
              dir="ltr"
              value={settings["whatsapp.api_url"] || ""}
              onChange={(e) => setField("whatsapp.api_url", e.target.value)}
              placeholder="http://localhost:3000/api/sendFile"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">کلید API (اختیاری)</label>
            <input
              dir="ltr"
              value={settings["whatsapp.api_key"] || ""}
              onChange={(e) => setField("whatsapp.api_key", e.target.value)}
              placeholder="X-Api-Key"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">کلید امنیتی Webhook</label>
            <input
              dir="ltr"
              value={settings["whatsapp.webhook_secret"] || ""}
              onChange={(e) => setField("whatsapp.webhook_secret", e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-left"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
          <span className="font-mono text-slate-600 truncate" dir="ltr">Webhook: {waWebhookUrl}</span>
          <button
            type="button"
            onClick={() => copyText("wa", waWebhookUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold cursor-pointer shrink-0"
          >
            {copiedKey === "wa" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>کپی آدرس</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-green-50/60 border border-green-200 text-xs text-green-950 space-y-1.5 leading-relaxed">
          <div className="font-bold flex items-center gap-1.5 text-green-900">
            <HelpCircle className="w-4 h-4" />
            <span>راهنمای گام‌به‌گام اتصال واتساپ دوطرفه:</span>
          </div>
          <ol className="list-decimal list-inside space-y-1">
            <li>سرویس رایگان <strong className="font-mono">WAHA</strong> یا <strong className="font-mono">Evolution API</strong> را روی سرور Docker خود اجرا کنید و QR Code را با واتساپ گوشی دفتر اسکن کنید.</li>
            <li>آدرس ارسال پیام/فایل آن را در فیلد بالا وارد کنید تا نقشه‌ها مستقیم از سامانه به شماره کارفرما ارسال شوند.</li>
            <li>آدرس <strong>Webhook</strong> بالا را در تنظیمات WAHA قرار دهید؛ از آن به بعد هر عکسی که کارفرما در واتساپ بفرستد، خودکار بر اساس شماره موبایلش داخل پرونده او در سامانه ثبت می‌شود!</li>
          </ol>
        </div>
      </section>
    </div>
  );
}
