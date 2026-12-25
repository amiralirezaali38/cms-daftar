"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Stamp,
  Upload,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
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

const STEP_META = [
  { id: 1, title: "مشخصات دفتر و مدیر", icon: Building2 },
  { id: 2, title: "قالب‌ها و صف پروژه", icon: Layers },
  { id: 3, title: "حالت کاربری و تیم", icon: Users },
  { id: 4, title: "نقشه‌ها و اصلاحیه‌ها", icon: FileCheck2 },
  { id: 5, title: "مُهر دیجیتال و PDF", icon: Stamp },
  { id: 6, title: "پیامک، مالی و PWA", icon: MessageSquare },
  { id: 7, title: "خلاصه و ثبت نهایی", icon: ShieldCheck },
];

export default function SetupWizardPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [serverLicenseBypass, setServerLicenseBypass] = useState(true);

  // Step 1 account/office state
  const [officeName, setOfficeName] = useState(DEFAULT_SYSTEM_SETTINGS["office.name"]);
  const [ownerName, setOwnerName] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [useDevBypass, setUseDevBypass] = useState(true);

  // Feature flags & settings state
  const [settings, setSettings] = useState<SystemSettings>({ ...DEFAULT_SYSTEM_SETTINGS });

  useEffect(() => {
    let active = true;
    api
      .getSetupStatus()
      .then((res) => {
        if (!active) return;
        setServerLicenseBypass(res.license_bypass);
        setUseDevBypass(res.license_bypass);
        if (res.is_initialized) {
          router.replace("/login");
        } else {
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const updateSetting = <K extends keyof SystemSettings>(key: K, value: SystemSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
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
  };

  const applyDefaults = () => {
    setSettings({ ...DEFAULT_SYSTEM_SETTINGS });
    setError(null);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    folder: "branding" | "stamps",
    targetKey: "office.logo_url" | "stamp.image_url"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (folder === "branding") setUploadingLogo(true);
    else setUploadingStamp(true);

    try {
      const res = await api.uploadFile(file, folder);
      updateSetting(targetKey, res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در آپلود تصویر");
    } finally {
      if (folder === "branding") setUploadingLogo(false);
      else setUploadingStamp(false);
    }
  };

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (step === 1) {
      if (!officeName.trim()) {
        setError("لطفاً نام دفتر فنی یا مهندس را وارد کنید.");
        return false;
      }
      if (!username.trim()) {
        setError("لطفاً نام کاربری مدیر را وارد کنید.");
        return false;
      }
      if (password.length < 6) {
        setError("رمز عبور مدیر باید حداقل ۶ کاراکتر باشد.");
        return false;
      }
      if (!useDevBypass && !serverLicenseBypass && !licenseKey.trim()) {
        setError("لطفاً کلید لایسنس را وارد کنید یا حالت توسعه را فعال نمایید.");
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(7, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const prevStep = () => {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) {
      setStep(1);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.initializeSystem({
        office_name: officeName.trim(),
        owner_name: ownerName.trim() || officeName.trim(),
        license_no: licenseNo.trim(),
        logo_url: settings["office.logo_url"],
        username: username.trim(),
        password,
        phone: phone.trim(),
        license_key: licenseKey.trim(),
        license_dev_bypass: useDevBypass,
        settings: {
          ...settings,
          "office.name": officeName.trim(),
          "office.license_no": licenseNo.trim(),
        },
      });
      router.replace("/login?initialized=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت اطلاعات راه‌اندازی");
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>در حال بررسی وضعیت نصب...</span>
        </div>
      </div>
    );
  }

  const progressPercent = Math.round((step / STEP_META.length) * 100);
  const currentMeta = STEP_META[step - 1];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20 shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                ویزارد راه‌اندازی سامانه دفتر فنی
              </h1>
              <p className="text-sm text-slate-600">
                گام {step} از {STEP_META.length}: {currentMeta.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={applyDefaults}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>استفاده از پیش‌فرض</span>
          </button>
        </header>

        {/* Progress Bar */}
        <nav aria-label="پیشرفت راه‌اندازی" className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
            <span>پیشرفت پیکربندی اولیه</span>
            <span className="font-semibold text-emerald-700">{progressPercent}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-4">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <ol className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {STEP_META.map((item) => {
              const Icon = item.icon;
              const isDone = item.id < step;
              const isCurrent = item.id === step;
              return (
                <li
                  key={item.id}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex flex-col items-center gap-1 p-2 rounded-xl text-center transition ${
                    isCurrent
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : isDone
                      ? "text-emerald-600"
                      : "text-slate-400"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      isCurrent
                        ? "bg-emerald-600 text-white"
                        : isDone
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>
                  <span className="text-[11px] font-medium leading-tight hidden sm:block">
                    {item.title}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {/* Main Card */}
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">مشخصات دفتر فنی و حساب مدیر</h2>
                <p className="text-sm text-slate-500 mt-1">
                  اطلاعات پایه دفتر فنی، حساب کاربری مدیر اصلی (OWNER) و کلید لایسنس را وارد کنید.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="officeName" className="block text-sm font-medium text-slate-700">
                    نام دفتر فنی / مهندس <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="officeName"
                    type="text"
                    required
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                    placeholder="مثال: دفتر فنی مهندسی پارس"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ownerName" className="block text-sm font-medium text-slate-700">
                    نام و نام خانوادگی مدیر
                  </label>
                  <input
                    id="ownerName"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="مثال: مهندس علی رضایی"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="licenseNo" className="block text-sm font-medium text-slate-700">
                    شماره پروانه اشتغال نظام مهندسی
                  </label>
                  <input
                    id="licenseNo"
                    type="text"
                    value={licenseNo}
                    onChange={(e) => setLicenseNo(e.target.value)}
                    placeholder="مثال: ۱۰-۴۲-۱۲۳۴۵"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                    شماره موبایل مدیر
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="username" className="block text-sm font-medium text-slate-700">
                    نام کاربری مدیر <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="username"
                    type="text"
                    dir="ltr"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                    رمز عبور مدیر (حداقل ۶ کاراکتر) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      dir="ltr"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm text-left"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Logo Upload */}
              <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {settings["office.logo_url"] ? (
                    <img
                      src={api.resolveMediaUrl(settings["office.logo_url"])}
                      alt="لوگوی دفتر فنی"
                      className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 p-1"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <Upload className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-800">آپلود لوگوی دفتر فنی (اختیاری)</p>
                    <p className="text-xs text-slate-500">فرمت‌های PNG, JPG, SVG, WEBP تا ۵ مگابایت</p>
                  </div>
                </div>
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span>{uploadingLogo ? "در حال آپلود..." : "انتخاب لوگو"}</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    className="sr-only"
                    onChange={(e) => handleFileUpload(e, "branding", "office.logo_url")}
                  />
                </label>
              </div>

              {/* License Key */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span>کلید لایسنس سامانه</span>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  disabled={useDevBypass}
                  placeholder="DF-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-sm text-left disabled:opacity-60"
                />
                <label className="flex items-center gap-2 text-sm text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDevBypass}
                    onChange={(e) => setUseDevBypass(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>ادامه در حالت توسعه / تست (Dev Bypass — کامل‌سازی اعتبارسنجی در فاز ۶)</span>
                </label>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">قالب‌های پروژه و مدیریت صف</h2>
                <p className="text-sm text-slate-500 mt-1">
                  قالب‌های پیش‌فرض پروژه‌های دفتر و نحوه اولویت‌بندی کارها را مشخص کنید.
                </p>
              </div>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-slate-800">قالب‌های آماده پروژه (چندانتخابی)</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PROJECT_TEMPLATE_OPTIONS.map((tpl) => {
                    const checked = settings["workflow.templates"].includes(tpl.id);
                    return (
                      <label
                        key={tpl.id}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
                          checked
                            ? "border-emerald-500 bg-emerald-50/50"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleArrayItem("workflow.templates", tpl.id)}
                          className="w-4 h-4 mt-1 accent-emerald-600"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{tpl.label}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{tpl.desc}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-slate-800">روش اولویت‌بندی صف پروژه‌ها</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: "FIFO", label: "FIFO (نوبت ثبت)", desc: "اولویت بر اساس زمان ورود" },
                      { value: "DEADLINE", label: "بر اساس سررسید", desc: "پروژه‌های نزدیک‌تر اول" },
                      { value: "MANUAL", label: "مدیریت دستی", desc: "تغییر دستی توسط مهندس" },
                    ] as { value: QueueMode; label: string; desc: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
                        settings["workflow.queue_mode"] === opt.value
                          ? "border-emerald-500 bg-emerald-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="queue_mode"
                        checked={settings["workflow.queue_mode"] === opt.value}
                        onChange={() => updateSetting("workflow.queue_mode", opt.value)}
                        className="w-4 h-4 mt-1 accent-emerald-600"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
                        <div className="text-xs text-slate-500">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToggleCard
                  title="نمایش جایگاه در صف به کارفرما"
                  desc="کارفرما در لابی اختصاصی رتبه پرونده خود را می‌بیند."
                  checked={settings["workflow.show_queue_to_client"]}
                  onChange={(v) => updateSetting("workflow.show_queue_to_client", v)}
                />
                <ToggleCard
                  title="تقویم تشخیص تداخل‌ها"
                  desc="هشدار هنگام هم‌زمانی بازدید یا سررسید چند پروژه."
                  checked={settings["workflow.conflict_calendar"]}
                  onChange={(v) => updateSetting("workflow.conflict_calendar", v)}
                />
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">حالت کاربری و همکاری تیمی</h2>
                <p className="text-sm text-slate-500 mt-1">
                  مشخص کنید سامانه فقط توسط یک مهندس اداره می‌شود یا تیم دفتر و همکاران برون‌سپاری.
                </p>
              </div>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-slate-800">حالت کاربری سامانه</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        value: "SOLO",
                        label: "تک‌کاربره (مهندس مستقل)",
                        desc: "منوی مدیریت تیم مخفی می‌شود و فقط مالک دسترسی دارد.",
                      },
                      {
                        value: "TEAM",
                        label: "تیمی (چندکاربره)",
                        desc: "امکان تعریف منشی، کارآموز و شریک فنی با سطح دسترسی.",
                      },
                    ] as { value: TeamMode; label: string; desc: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
                        settings["team.mode"] === opt.value
                          ? "border-emerald-500 bg-emerald-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="team_mode"
                        checked={settings["team.mode"] === opt.value}
                        onChange={() => {
                          updateSetting("team.mode", opt.value);
                          updateSetting("modules.team", opt.value === "TEAM");
                        }}
                        className="w-4 h-4 mt-1 accent-emerald-600"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
                        <div className="text-xs text-slate-500 mt-1">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </fieldset>

              <ToggleCard
                title="فعال‌سازی بخش مهندسین همکار برون‌سپاری"
                desc="مدیریت همکاران سازه، برق، مکانیک و نقشه‌برداری و ارجاع بخشی از پروژه به آن‌ها."
                checked={settings["modules.partners"]}
                onChange={(v) => updateSetting("modules.partners", v)}
              />
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">تنظیمات نقشه‌ها، اصلاحیه‌ها و امنیت لابی</h2>
                <p className="text-sm text-slate-500 mt-1">
                  قوانین آپلود فایل، تعداد اصلاحیه رایگان، واترمارک و تاییدیه کارفرما را تعیین کنید.
                </p>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-semibold text-slate-800">فرمت‌های مجاز فایل نقشه</legend>
                <div className="flex flex-wrap gap-2">
                  {FILE_FORMAT_OPTIONS.map((fmt) => {
                    const active = settings["revisions.allowed_formats"].includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => toggleArrayItem("revisions.allowed_formats", fmt)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="maxFree" className="block text-sm font-medium text-slate-700">
                    سقف اصلاحیه رایگان برای هر پروژه
                  </label>
                  <input
                    id="maxFree"
                    type="number"
                    min={0}
                    max={20}
                    value={settings["revisions.max_free"]}
                    onChange={(e) => updateSetting("revisions.max_free", Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="guestExpire" className="block text-sm font-medium text-slate-700">
                    زمان انقضای لینک مهمان (ساعت)
                  </label>
                  <input
                    id="guestExpire"
                    type="number"
                    min={1}
                    max={720}
                    value={settings["revisions.guest_link_expire_hours"]}
                    onChange={(e) =>
                      updateSetting("revisions.guest_link_expire_hours", Number(e.target.value) || 24)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToggleCard
                  title="الزام ذکر دلیل هنگام رد نقشه"
                  desc="کارفرما بدون ثبت توضیح نمی‌تواند نقشه را رد کند."
                  checked={settings["revisions.require_reject_reason"]}
                  onChange={(v) => updateSetting("revisions.require_reject_reason", v)}
                />
                <ToggleCard
                  title="پین‌گذاری (Pin Annotation) روی نقشه"
                  desc="ثبت نظر دقیق روی نقطه مشخصی از PDF یا تصویر نقشه."
                  checked={settings["revisions.pin_annotations"]}
                  onChange={(v) => updateSetting("revisions.pin_annotations", v)}
                />
                <ToggleCard
                  title="واترمارک خودکار پیش‌نمایش"
                  desc="درج نام دفتر و «پیش‌نویس غیرقابل اجرا» روی نسخه‌های تاییدنشده."
                  checked={settings["revisions.auto_watermark"]}
                  onChange={(v) => updateSetting("revisions.auto_watermark", v)}
                />
                <ToggleCard
                  title="امکان آپلود مدرک توسط کارفرما"
                  desc="آپلود سند، کپی کارت ملی یا پروانه قبلی از لابی."
                  checked={settings["revisions.client_doc_upload"]}
                  onChange={(v) => updateSetting("revisions.client_doc_upload", v)}
                />
                <ToggleCard
                  title="تایید نهایی با کد یکبارمصرف (OTP)"
                  desc="دریافت کد پیامکی قبل از ثبت تایید حقوقی نقشه."
                  checked={settings["revisions.otp_verification"]}
                  onChange={(v) => updateSetting("revisions.otp_verification", v)}
                />
              </div>
            </div>
          )}

          {/* STEP 5 */}
          {step === 5 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">مُهر دیجیتال و شناسنامه حقوقی PDF</h2>
                <p className="text-sm text-slate-500 mt-1">
                  پیکربندی مُهر دیجیتال خودکار و گزارش رسمی PDF پایان فاز.
                </p>
              </div>

              <ToggleCard
                title="فعال‌سازی مُهر دیجیتال خودکار روی نقشه‌ها"
                desc="درج خودکار تصویر PNG مُهر مهندس پس از تایید نهایی."
                checked={settings["modules.digital_stamp"]}
                onChange={(v) => updateSetting("modules.digital_stamp", v)}
              />

              {settings["modules.digital_stamp"] && (
                <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {settings["stamp.image_url"] ? (
                        <img
                          src={api.resolveMediaUrl(settings["stamp.image_url"])}
                          alt="تصویر مُهر دیجیتال"
                          className="w-16 h-16 rounded-xl object-contain bg-white border border-emerald-200 p-1"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-emerald-600">
                          <Stamp className="w-6 h-6" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-800">تصویر PNG مُهر با پس‌زمینه شفاف</p>
                        <p className="text-xs text-slate-500">روی فضای ابری S3 آروان یا مسیر لوکال ذخیره می‌شود.</p>
                      </div>
                    </div>
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-emerald-300 text-sm font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer">
                      {uploadingStamp ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{uploadingStamp ? "در حال آپلود..." : "آپلود مُهر PNG"}</span>
                      <input
                        type="file"
                        accept=".png"
                        className="sr-only"
                        onChange={(e) => handleFileUpload(e, "stamps", "stamp.image_url")}
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="stampPos" className="block text-sm font-medium text-slate-700">
                      موقعیت پیش‌فرض مُهر روی صفحه
                    </label>
                    <select
                      id="stampPos"
                      value={settings["stamp.default_position"]}
                      onChange={(e) =>
                        updateSetting("stamp.default_position", e.target.value as StampPosition)
                      }
                      className="w-full sm:w-64 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                    >
                      <option value="bottom-left">پایین چپ</option>
                      <option value="bottom-right">پایین راست</option>
                      <option value="top-left">بالا چپ</option>
                      <option value="top-right">بالا راست</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToggleCard
                      title="درج تاریخ و کد پرونده کنار مُهر"
                      desc="افزودن خودکار شماره پرونده و تاریخ تایید شمسی."
                      checked={settings["stamp.include_date_code"]}
                      onChange={(v) => updateSetting("stamp.include_date_code", v)}
                    />
                    <ToggleCard
                      title="قفل و Flatten کردن خروجی PDF"
                      desc="جلوگیری از جدا کردن یا جابه‌جایی لایه مُهر."
                      checked={settings["stamp.flatten_pdf"]}
                      onChange={(v) => updateSetting("stamp.flatten_pdf", v)}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-4">
                <ToggleCard
                  title="صدور PDF شناسنامه حقوقی پروژه"
                  desc="تولید گزارش رسمی قابل پرینت از کل فرآیند و تاییدیه‌های کارفرما."
                  checked={settings["modules.pdf_report"]}
                  onChange={(v) => updateSetting("modules.pdf_report", v)}
                />

                {settings["modules.pdf_report"] && (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-semibold text-slate-800">
                      اجزای قابل نمایش در شناسنامه PDF
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PDF_SECTION_OPTIONS.map((sec) => (
                        <label
                          key={sec.id}
                          className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={settings["pdf.sections"].includes(sec.id)}
                            onChange={() => toggleArrayItem("pdf.sections", sec.id)}
                            className="w-4 h-4 accent-emerald-600"
                          />
                          <span>{sec.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            </div>
          )}

          {/* STEP 6 */}
          {step === 6 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">پیامک، مالی در لابی، رزومه و PWA</h2>
                <p className="text-sm text-slate-500 mt-1">
                  نحوه اطلاع‌رسانی به کارفرما و نمایش ماژول‌های اختیاری را مشخص کنید.
                </p>
              </div>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-slate-800">رفتار ارسال پیامک</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: "AUTO", label: "کاملاً خودکار", desc: "ارسال آنی در تغییر وضعیت" },
                      { value: "MANUAL", label: "دستی", desc: "ارسال فقط با کلیک مهندس" },
                      { value: "HYBRID", label: "ترکیبی (پیشنهادی)", desc: "خودکار برای رویدادهای مهم" },
                    ] as { value: SmsMode; label: string; desc: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                        settings["sms.mode"] === opt.value
                          ? "border-emerald-500 bg-emerald-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="sms_mode"
                        checked={settings["sms.mode"] === opt.value}
                        onChange={() => updateSetting("sms.mode", opt.value)}
                        className="w-4 h-4 mt-1 accent-emerald-600"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
                        <div className="text-xs text-slate-500">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="nudgeDays" className="block text-sm font-medium text-slate-700">
                    یادآور هوشمند تاخیر کارفرما (Auto-Nudge به روز)
                  </label>
                  <input
                    id="nudgeDays"
                    type="number"
                    min={1}
                    max={30}
                    value={settings["sms.nudge_days"]}
                    onChange={(e) => updateSetting("sms.nudge_days", Number(e.target.value) || 3)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="financeVis" className="block text-sm font-medium text-slate-700">
                    وضعیت مالی در لابی کارفرما
                  </label>
                  <select
                    id="financeVis"
                    value={settings["lobby.finance_visibility"]}
                    onChange={(e) => {
                      const v = e.target.value as FinanceVisibility;
                      updateSetting("lobby.finance_visibility", v);
                      updateSetting("modules.finance", v !== "OFF");
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value="FULL">نمایش کامل اقساط و صورت‌حساب</option>
                    <option value="WARNING_ONLY">فقط نمایش هشدار بدهی</option>
                    <option value="OFF">خاموش (مخفی‌سازی ماژول مالی)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToggleCard
                  title="ویترین عمومی رزومه و نمونه‌کارها"
                  desc="صفحه عمومی معرفی پروژه‌های شاخص دفتر فنی."
                  checked={settings["modules.portfolio"]}
                  onChange={(v) => updateSetting("modules.portfolio", v)}
                />
                <ToggleCard
                  title="قابلیت نصب به‌عنوان وب‌اپلیکیشن (PWA)"
                  desc="امکان افزودن پنل به صفحه اصلی موبایل کارفرما و مهندس."
                  checked={settings["modules.pwa"]}
                  onChange={(v) => updateSetting("modules.pwa", v)}
                />
              </div>
            </div>
          )}

          {/* STEP 7: SUMMARY */}
          {step === 7 && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">خلاصه نهایی پیکربندی سامانه</h2>
                <p className="text-sm text-slate-500 mt-1">
                  تمام تنظیمات زیر پس از ثبت در دیتابیس ذخیره می‌شوند و بعداً از بخش تنظیمات قابل ویرایش هستند.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <SummaryRow label="نام دفتر فنی" value={officeName} />
                <SummaryRow label="نام کاربری مدیر (OWNER)" value={username} />
                <SummaryRow label="شماره پروانه" value={licenseNo || "ثبت نشده"} />
                <SummaryRow
                  label="وضعیت لایسنس"
                  value={useDevBypass ? "حالت توسعه (Dev Bypass)" : licenseKey || "ثبت نشده"}
                />
                <SummaryRow
                  label="روش صف پروژه‌ها"
                  value={
                    settings["workflow.queue_mode"] === "FIFO"
                      ? "FIFO (نوبت ثبت)"
                      : settings["workflow.queue_mode"] === "DEADLINE"
                      ? "سررسید"
                      : "دستی"
                  }
                />
                <SummaryRow
                  label="حالت کاربری"
                  value={settings["team.mode"] === "TEAM" ? "تیمی (چندکاربره)" : "تک‌کاربره"}
                />
                <SummaryRow
                  label="مهندسین همکار برون‌سپاری"
                  value={settings["modules.partners"] ? "فعال" : "غیرفعال"}
                />
                <SummaryRow
                  label="سقف اصلاحیه رایگان"
                  value={`${settings["revisions.max_free"]} مرتبه`}
                />
                <SummaryRow
                  label="مُهر دیجیتال خودکار"
                  value={settings["modules.digital_stamp"] ? "فعال" : "غیرفعال"}
                />
                <SummaryRow
                  label="PDF شناسنامه حقوقی"
                  value={settings["modules.pdf_report"] ? "فعال" : "غیرفعال"}
                />
                <SummaryRow
                  label="وضعیت پیامک"
                  value={
                    settings["sms.mode"] === "AUTO"
                      ? "خودکار"
                      : settings["sms.mode"] === "MANUAL"
                      ? "دستی"
                      : "ترکیبی"
                  }
                />
                <SummaryRow
                  label="ماژول مالی در لابی"
                  value={
                    settings["lobby.finance_visibility"] === "FULL"
                      ? "کامل"
                      : settings["lobby.finance_visibility"] === "WARNING_ONLY"
                      ? "فقط هشدار"
                      : "خاموش"
                  }
                />
                <SummaryRow
                  label="ویترین عمومی رزومه"
                  value={settings["modules.portfolio"] ? "فعال" : "غیرفعال"}
                />
                <SummaryRow label="وب‌اپلیکیشن (PWA)" value={settings["modules.pwa"] ? "فعال" : "غیرفعال"} />
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-6 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={prevStep}
              disabled={step === 1 || submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
              <span>قبلی</span>
            </button>

            {step < 7 ? (
              <button
                type="button"
                onClick={nextStep}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-sm shadow-emerald-600/20 cursor-pointer"
              >
                <span>بعدی</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 shadow-sm shadow-emerald-600/20 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{submitting ? "در حال ساخت سامانه..." : "ثبت و ساخت سامانه"}</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function ToggleCard({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
        checked ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200 hover:bg-slate-50"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 mt-1 accent-emerald-600 shrink-0"
      />
      <div>
        <div className="text-sm font-semibold text-slate-900">{title}</div>
        <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{desc}</div>
      </div>
    </label>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-900">{value}</span>
    </div>
  );
}
