"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, Check, CheckCircle2, Copy, FolderPlus, Loader2, Printer, Save, SlidersHorizontal, Users } from "lucide-react";
import { api } from "@/lib/api";
import { DEFAULT_PRICING_TARIFFS, type PricingTariffs } from "@/lib/settings";
import PersianDatePicker from "@/components/PersianDatePicker";

const DISCIPLINES = ["معماری", "سازه", "مکانیک", "برق", "نما"] as const;

export default function AdminPricingPage() {
  const router = useRouter();
  const [tariffs, setTariffs] = useState<PricingTariffs>(DEFAULT_PRICING_TARIFFS);
  const [officeName, setOfficeName] = useState("دفتر فنی مهندسی");
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingTariffs, setSavingTariffs] = useState(false);
  const [showTariffEditor, setShowTariffEditor] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Calculator inputs
  const [usageType, setUsageType] = useState("مسکونی");
  const [areaSqm, setAreaSqm] = useState("250");
  const [floors, setFloors] = useState("5");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>(["معماری", "سازه", "مکانیک", "برق"]);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        if (res.settings?.["office.name"]) {
          setOfficeName(String(res.settings["office.name"]));
        }
        const saved = res.settings?.["pricing.tariffs"] as PricingTariffs | undefined;
        if (saved && saved.usage_rates) {
          setTariffs({
            ...DEFAULT_PRICING_TARIFFS,
            ...saved,
            usage_rates: { ...DEFAULT_PRICING_TARIFFS.usage_rates, ...saved.usage_rates },
            discipline_shares: { ...DEFAULT_PRICING_TARIFFS.discipline_shares, ...saved.discipline_shares },
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const calc = useMemo(() => {
    const area = Math.max(0, Number(areaSqm) || 0);
    const fl = Math.max(1, Number(floors) || 1);
    const baseRate = tariffs.usage_rates[usageType] || 150000;
    const basePrice = area * baseRate;

    // Floor multiplier
    let floorPct = 0;
    if (fl >= 8) floorPct = tariffs.floor_8_plus_pct;
    else if (fl >= 5) floorPct = tariffs.floor_5_plus_pct;

    // Duration & urgency multiplier
    let durationDays = 30;
    if (startDate && dueDate) {
      const diff = Math.round((new Date(dueDate).getTime() - new Date(startDate).getTime()) / 86400000);
      if (!Number.isNaN(diff) && diff > 0) durationDays = diff;
    }
    let urgencyPct = 0;
    if (durationDays <= 15) urgencyPct = tariffs.urgent_15d_pct;
    else if (durationDays <= 30) urgencyPct = tariffs.urgent_30d_pct;

    const totalClientPrice = Math.round(basePrice * (1 + floorPct / 100) * (1 + urgencyPct / 100));

    // Team / Partner discipline shares
    const shares = selectedDisciplines.map((disc) => {
      const pct = tariffs.discipline_shares[disc] ?? 15;
      const amount = Math.round((totalClientPrice * pct) / 100);
      return { discipline: disc, pct, amount };
    });
    const totalPartnerPayout = shares.reduce((s, x) => s + x.amount, 0);
    const officeNet = Math.max(0, totalClientPrice - totalPartnerPayout);

    return {
      area,
      fl,
      baseRate,
      basePrice,
      floorPct,
      durationDays,
      urgencyPct,
      totalClientPrice,
      shares,
      totalPartnerPayout,
      officeNet,
    };
  }, [areaSqm, floors, usageType, startDate, dueDate, selectedDisciplines, tariffs]);

  const toggleDiscipline = (d: string) => {
    setSelectedDisciplines((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    );
  };

  const handleSaveTariffs = async () => {
    setSavingTariffs(true);
    setNotice(null);
    try {
      await api.updateSettings({ "pricing.tariffs": tariffs });
      setNotice("جدول تعرفه‌ها و درصد سهم همکاران با موفقیت ذخیره شد.");
    } finally {
      setSavingTariffs(false);
    }
  };

  const handleCopyQuote = () => {
    const quote = [
      `📋 پیش‌فاکتور برآورد خدمات مهندسی — ${officeName}`,
      `• نوع پروژه: ${usageType}`,
      `• متراژ: ${calc.area} متر مربع | تعداد طبقات: ${calc.fl}`,
      `• مدت اجرای تخمینی: ${calc.durationDays} روز`,
      `• رشته‌های شامل‌شده: ${selectedDisciplines.join("، ") || "معماری"}`,
      `💰 مبلغ کل برآورد: ${calc.totalClientPrice.toLocaleString("fa-IR")} تومان`,
      `با احترام — ${officeName}`,
    ].join("\n");
    navigator.clipboard.writeText(quote).catch(() => {});
    setCopiedQuote(true);
    setTimeout(() => setCopiedQuote(false), 2000);
  };

  const handleCreateProjectWithEstimate = () => {
    const qs = new URLSearchParams({
      usage: usageType,
      area: String(calc.area),
      floors: String(calc.fl),
      due: dueDate,
      price: String(calc.totalClientPrice),
    });
    router.push(`/admin/projects/new?${qs.toString()}`);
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">ماشین‌حساب آنلاین تعرفه و سهم همکاران</h2>
            <p className="text-xs text-slate-500">
              محاسبه سریع قیمت قرارداد کارفرما و تفکیک حق‌الزحمه هر رشته مهندسی
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowTariffEditor((s) => !s)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
          <span>{showTariffEditor ? "بستن جدول تعرفه‌ها" : "ویرایش جدول تعرفه‌ها"}</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Main Calculator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inputs */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            ۱. مشخصات پروژه برای برآورد قیمت
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-slate-700">نوع کاربری پروژه</label>
              <select
                value={usageType}
                onChange={(e) => setUsageType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium"
              >
                {Object.keys(tariffs.usage_rates).map((k) => (
                  <option key={k} value={k}>
                    {k} ({tariffs.usage_rates[k].toLocaleString("fa-IR")} تومان/متر)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">متراژ کل (متر مربع)</label>
              <input
                type="number"
                min={1}
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">تعداد طبقات</label>
              <input
                type="number"
                min={1}
                value={floors}
                onChange={(e) => setFloors(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">تاریخ شروع (شمسی)</label>
              <PersianDatePicker value={startDate} onChange={setStartDate} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">تاریخ تحویل (شمسی)</label>
              <PersianDatePicker value={dueDate} onChange={setDueDate} />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-purple-600" />
              <span>رشته‌های درگیر در پروژه (برای محاسبه سهم همکاران):</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {DISCIPLINES.map((d) => {
                const active = selectedDisciplines.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDiscipline(d)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {d} ({tariffs.discipline_shares[d] ?? 15}%)
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Results */}
        <section className="lg:col-span-6 space-y-4">
          {/* Card 1: Client <-> Office Price */}
          <div className="bg-gradient-to-l from-emerald-600 to-teal-700 text-white rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-100">برآورد قیمت قرارداد (کارفرما ← دفتر)</span>
              <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full">
                مدت اجرا: {calc.durationDays} روز
              </span>
            </div>
            <div className="text-3xl font-extrabold tracking-tight">
              {calc.totalClientPrice.toLocaleString("fa-IR")}{" "}
              <span className="text-base font-medium text-emerald-100">تومان</span>
            </div>
            <div className="text-xs text-emerald-50 space-y-1 border-t border-white/15 pt-3">
              <div className="flex justify-between">
                <span>پایه ({calc.area} متر × {calc.baseRate.toLocaleString("fa-IR")}):</span>
                <strong>{calc.basePrice.toLocaleString("fa-IR")} تومان</strong>
              </div>
              {calc.floorPct > 0 && (
                <div className="flex justify-between">
                  <span>ضریب طبقات ({calc.fl} طبقه):</span>
                  <strong>+{calc.floorPct}%</strong>
                </div>
              )}
              {calc.urgencyPct > 0 && (
                <div className="flex justify-between">
                  <span>ضریب فوریت تحویل ({calc.durationDays} روزه):</span>
                  <strong>+{calc.urgencyPct}%</strong>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleCreateProjectWithEstimate}
              className="w-full py-2.5 rounded-xl bg-white text-emerald-800 text-sm font-extrabold hover:bg-emerald-50 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <FolderPlus className="w-4 h-4" />
              <span>ثبت مستقیم پروژه با این قیمت</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyQuote}
                className="py-2 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold hover:bg-white/25 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedQuote ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedQuote ? "کپی شد!" : "کپی برای واتساپ / پیامک"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold hover:bg-white/25 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ پیش‌فاکتور</span>
              </button>
            </div>
          </div>

          {/* Card 2: Office <-> Team/Partner Split */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              ۲. تفکیک سهم اعضای تیم و مهندسین همکار
            </h3>
            <div className="space-y-2 text-xs">
              {calc.shares.map((s) => (
                <div key={s.discipline} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-bold text-slate-800">
                    سهم مهندس {s.discipline} ({s.pct}%)
                  </span>
                  <strong className="text-purple-700">{s.amount.toLocaleString("fa-IR")} تومان</strong>
                </div>
              ))}
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-900">
                <span>سهم خالص دفتر فنی (پس از کسر همکاران)</span>
                <span>{calc.officeNet.toLocaleString("fa-IR")} تومان</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Editable Tariff Table */}
      {showTariffEditor && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">جدول تعرفه‌های پایه (قابل ویرایش و ذخیره)</h3>
            <button
              type="button"
              disabled={savingTariffs}
              onClick={handleSaveTariffs}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingTariffs ? "در حال ذخیره..." : "ذخیره تعرفه‌ها"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Object.entries(tariffs.usage_rates).map(([k, v]) => (
              <div key={k} className="space-y-1">
                <label className="text-xs font-medium text-slate-700">نرخ {k} (تومان/متر)</label>
                <input
                  type="number"
                  value={v}
                  onChange={(e) =>
                    setTariffs((prev) => ({
                      ...prev,
                      usage_rates: { ...prev.usage_rates, [k]: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {DISCIPLINES.map((d) => (
              <div key={d} className="space-y-1">
                <label className="text-xs font-medium text-slate-700">سهم {d} (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tariffs.discipline_shares[d] ?? 0}
                  onChange={(e) =>
                    setTariffs((prev) => ({
                      ...prev,
                      discipline_shares: { ...prev.discipline_shares, [d]: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
