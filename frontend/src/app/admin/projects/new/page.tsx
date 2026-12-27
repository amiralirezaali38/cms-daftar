"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Layers, Loader2 } from "lucide-react";
import { api, type ProjectPriority, type WorkflowTemplate } from "@/lib/api";
import { BALL_IN_COURT_META } from "@/lib/phase2";
import PersianDatePicker from "@/components/PersianDatePicker";

export default function NewProjectPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<WorkflowTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientNationalId, setClientNationalId] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [address, setAddress] = useState("");
  const [areaSqm, setAreaSqm] = useState("250");
  const [floors, setFloors] = useState("5");
  const [usageType, setUsageType] = useState("مسکونی");
  const [priority, setPriority] = useState<ProjectPriority>("NORMAL");
  const [dueDate, setDueDate] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [contractAmount, setContractAmount] = useState("37500000");
  const [priceFromQuery, setPriceFromQuery] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Prefill from Pricing Calculator query params if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const qUsage = sp.get("usage");
    const qArea = sp.get("area");
    const qFloors = sp.get("floors");
    const qDue = sp.get("due");
    const qPrice = sp.get("price");
    if (qUsage) setUsageType(qUsage);
    if (qArea) setAreaSqm(qArea);
    if (qFloors) setFloors(qFloors);
    if (qDue) setDueDate(qDue);
    if (qPrice) {
      setContractAmount(qPrice);
      setPriceFromQuery(true);
    }
  }, []);

  // Auto-suggest contract price by usage_type × area_sqm
  const USAGE_RATE_PER_SQM: Record<string, number> = {
    مسکونی: 150000,
    تجاری: 250000,
    "تجاری-مسکونی": 220000,
    ویلایی: 220000,
    بازسازی: 180000,
    اداری: 200000,
    سوله: 90000,
    سازه: 120000,
    تاسیسات: 100000,
  };
  useEffect(() => {
    if (priceFromQuery) {
      setPriceFromQuery(false);
      return;
    }
    const rate = USAGE_RATE_PER_SQM[usageType] || 150000;
    const area = Number(areaSqm) || 0;
    if (area > 0) {
      setContractAmount(String(Math.round(area * rate)));
    }
  }, [usageType, areaSqm]);

  useEffect(() => {
    api
      .getTemplates()
      .then((res) => {
        const list = res.templates || [];
        setTemplates(list);
        const firstActive = list.find((t) => t.is_active);
        if (firstActive) setTemplateId(firstActive.id);
        setLoadingTemplates(false);
      })
      .catch(() => setLoadingTemplates(false));
  }, []);

  const selectedTemplate = templates.find((t) => t.id === templateId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !clientName.trim()) {
      setError("عنوان پروژه و نام کارفرما الزامی است.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createProject({
        title: title.trim(),
        client_name: clientName.trim(),
        client_national_id: clientNationalId.trim(),
        client_phone: clientPhone.trim(),
        address: address.trim(),
        area_sqm: Number(areaSqm) || 0,
        floors: Number(floors) || 1,
        usage_type: usageType,
        priority,
        due_date: dueDate || undefined,
        template_id: templateId || undefined,
        contract_amount: Number(contractAmount) || 0,
      } as Parameters<typeof api.createProject>[0]);
      router.replace(`/admin/projects/${res.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت پروژه جدید");
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <Link
          href="/admin/projects"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به لیست پروژه‌ها</span>
        </Link>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Inputs */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">ثبت سریع پروژه جدید</h2>
              <p className="text-xs text-slate-500 mt-0.5">فقط اطلاعات ضروری را وارد کنید؛ بقیه موارد اختیاری است.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {showAdvanced ? "بستن مشخصات تکمیلی" : "مشخصات تکمیلی (اختیاری)"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="p-title" className="block text-sm font-medium text-slate-700">
                عنوان پروژه <span className="text-red-500">*</span>
              </label>
              <input
                id="p-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: طراحی معماری ساختمان ۵ طبقه خیابان ولیعصر"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-client" className="block text-sm font-medium text-slate-700">
                نام و نام خانوادگی کارفرما <span className="text-red-500">*</span>
              </label>
              <input
                id="p-client"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-nid" className="block text-sm font-medium text-slate-700">
                کد ملی کارفرما
              </label>
              <input
                id="p-nid"
                dir="ltr"
                inputMode="numeric"
                value={clientNationalId}
                onChange={(e) => setClientNationalId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-phone" className="block text-sm font-medium text-slate-700">
                شماره تماس کارفرما
              </label>
              <input
                id="p-phone"
                dir="ltr"
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-usage" className="block text-sm font-medium text-slate-700">
                کاربری
              </label>
              <select
                id="p-usage"
                value={usageType}
                onChange={(e) => setUsageType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="مسکونی">مسکونی</option>
                <option value="تجاری">تجاری</option>
                <option value="تجاری-مسکونی">تجاری - مسکونی</option>
                <option value="سوله">سوله و صنعتی</option>
                <option value="ویلایی">ویلایی</option>
                <option value="بازسازی">بازسازی</option>
                <option value="اداری">اداری</option>
                <option value="سازه">سازه (طراحی/محاسبات)</option>
                <option value="تاسیسات">تاسیسات (مکانیک و برق)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-area" className="block text-sm font-medium text-slate-700">
                متراژ (متر مربع)
              </label>
              <input
                id="p-area"
                type="number"
                min={0}
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="p-floors" className="block text-sm font-medium text-slate-700">
                تعداد طبقات
              </label>
              <input
                id="p-floors"
                type="number"
                min={1}
                value={floors}
                onChange={(e) => setFloors(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            {showAdvanced && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="p-priority" className="block text-sm font-medium text-slate-700">
                    اولویت
                  </label>
                  <select
                    id="p-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value="NORMAL">عادی (بر اساس صف)</option>
                    <option value="VIP">VIP (اولویت فوری)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="p-due" className="block text-sm font-medium text-slate-700">
                    سررسید کل (تقویم شمسی — اختیاری)
                  </label>
                  <PersianDatePicker
                    id="p-due"
                    value={dueDate}
                    onChange={setDueDate}
                    placeholder="انتخاب تاریخ سررسید شمسی..."
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="p-price" className="block text-sm font-medium text-slate-700">
                مبلغ قرارداد / تعرفه پیشنهادی بر اساس نوع و متراژ (تومان)
              </label>
              <input
                id="p-price"
                type="number"
                min={0}
                value={contractAmount}
                onChange={(e) => setContractAmount(e.target.value)}
                className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3.5 py-2.5 text-sm font-bold text-emerald-900"
              />
              <p className="text-[11px] text-slate-500">
                معادل: <strong>{(Number(contractAmount) || 0).toLocaleString("fa-IR")} تومان</strong> (با تغییر نوع پروژه یا متراژ خودکار محاسبه می‌شود و قابل ویرایش است)
              </p>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="p-address" className="block text-sm font-medium text-slate-700">
                آدرس ملک
              </label>
              <textarea
                id="p-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{submitting ? "در حال ثبت پروژه..." : "ثبت و ایجاد پرونده"}</span>
            </button>
          </div>
        </section>

        {/* Template Selector + Live Preview */}
        <aside className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 h-fit">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
            <Layers className="w-5 h-5 text-emerald-600" />
            <h3>انتخاب قالب مراحل</h3>
          </div>

          {loadingTemplates ? (
            <div className="py-6 flex items-center justify-center text-slate-500 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>در حال دریافت قالب‌ها...</span>
            </div>
          ) : (
            <>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                aria-label="قالب پروژه"
              >
                <option value="">شروع بدون قالب (دستی)</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.steps?.length || 0} مرحله)
                  </option>
                ))}
              </select>

              {selectedTemplate ? (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs text-slate-500">{selectedTemplate.description}</p>
                  <div className="space-y-2 max-h-96 overflow-y-auto pl-1">
                    {selectedTemplate.steps.map((s, idx) => {
                      const role = BALL_IN_COURT_META[s.default_owner_role] || BALL_IN_COURT_META.OFFICE;
                      return (
                        <div
                          key={s.id || idx}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800">
                              {idx + 1}. {s.title}
                            </span>
                            <span className="font-bold text-emerald-700">{s.weight_percent}%</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className={`px-2 py-0.5 rounded-full border ${role.badgeClass}`}>
                              {role.label}
                            </span>
                            <span>{s.estimated_days} روز کاری</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed">
                  می‌توانید پروژه را بدون قالب بسازید و مراحل دلخواه خود را داخل صفحه جزئیات پروژه
                  اضافه کنید.
                </p>
              )}
            </>
          )}
        </aside>
      </form>
    </div>
  );
}
