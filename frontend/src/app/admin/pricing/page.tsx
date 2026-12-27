"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Calculator,
  CheckCircle2,
  FolderPlus,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  calculateNezamFee,
  DEFAULT_NEZAM_TARIFF,
  getTierSumRial,
  mergeNezamTariff,
  NEZAM_DISCIPLINES_META,
  NEZAM_TIERS_META,
  type NezamDisciplineKey,
  type NezamServiceType,
  type NezamTariffTable,
  type NezamTierKey,
  type NezamTierRates,
} from "@/lib/nezam-tariff";

const SERVICE_OPTIONS: { value: NezamServiceType; label: string }[] = [
  { value: "DESIGN", label: "طراحی" },
  { value: "SUPERVISION", label: "نظارت" },
  { value: "BOTH", label: "طراحی + نظارت" },
];

export default function AdminPricingPage() {
  const router = useRouter();
  const [tariff, setTariff] = useState<NezamTariffTable>(DEFAULT_NEZAM_TARIFF);
  const [userRole, setUserRole] = useState<string>("OWNER");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showTable, setShowTable] = useState(true);
  const [tableTab, setTableTab] = useState<"design" | "supervision">("design");
  const [notice, setNotice] = useState<string | null>(null);

  // Calculator inputs
  const [serviceType, setServiceType] = useState<NezamServiceType>("DESIGN");
  const [areaSqm, setAreaSqm] = useState("250");
  const [floors, setFloors] = useState("5");
  const [selectedDisciplines, setSelectedDisciplines] = useState<NezamDisciplineKey[]>([
    "arch",
    "civil",
    "elec",
    "mech",
  ]);
  const [includeCoordinator, setIncludeCoordinator] = useState(false);
  const [includeVAT, setIncludeVAT] = useState(false);

  useEffect(() => {
    Promise.all([api.getSettings(), api.me()])
      .then(([res, meRes]) => {
        const saved = res.settings?.["pricing.nezam_tariff"] as Partial<NezamTariffTable> | undefined;
        if (saved) setTariff(mergeNezamTariff(saved));
        if (meRes.user?.role) setUserRole(meRes.user.role);
      })
      .finally(() => setLoading(false));
  }, []);

  const canEditTariff = userRole === "OWNER";

  const calc = useMemo(
    () =>
      calculateNezamFee({
        serviceType,
        areaSqm: Number(areaSqm) || 0,
        floors: Number(floors) || 1,
        disciplines: selectedDisciplines,
        includeCoordinator,
        includeVAT,
        tariff,
      }),
    [serviceType, areaSqm, floors, selectedDisciplines, includeCoordinator, includeVAT, tariff]
  );

  const toggleDiscipline = (k: NezamDisciplineKey) => {
    setSelectedDisciplines((prev) => {
      if (prev.includes(k)) {
        if (prev.length === 1) return prev; // at least one discipline
        return prev.filter((x) => x !== k);
      }
      return [...prev, k];
    });
  };

  const updateRate = (
    section: "design" | "supervision",
    tierKey: NezamTierKey,
    field: keyof NezamTierRates,
    val: number
  ) => {
    setTariff((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [tierKey]: {
          ...prev[section][tierKey],
          [field]: Math.max(0, val),
        },
      },
    }));
  };

  const handleSaveTariff = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await api.updateSettings({ "pricing.nezam_tariff": tariff });
      setNotice("جدول تعرفه‌های ویرایش‌شده با موفقیت ذخیره شد.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetOfficial = () => {
    setTariff(DEFAULT_NEZAM_TARIFF);
    setNotice("جدول به تعرفه رسمی نظام مهندسی استان اصفهان (ملاک عمل ۱۴۰۵/۰۵/۲۴) بازگردانی شد. برای ثبت نهایی، دکمه ذخیره را بزنید.");
  };

  const handleCreateProject = () => {
    const qs = new URLSearchParams({
      area: String(calc.areaSqm),
      floors: String(calc.floors),
      service: serviceType,
      price: String(calc.totalToman),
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

  const activeTable = tariff[tableTab];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              ماشین‌حساب تعرفه رسمی نظام مهندسی (۱۴۰۵/۰۵/۲۴)
            </h2>
            <p className="text-xs text-slate-500">
              سازمان نظام مهندسی ساختمان استان اصفهان — حق‌الزحمه طراحی و نظارت ۴ رشته + هماهنگ‌کننده
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
          <span>{showTable ? "بستن جدول تعرفه رسمی" : "مشاهده و ویرایش جدول تعرفه"}</span>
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
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">۱. مشخصات ساختمان و نوع خدمات</h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
              <Building2 className="w-3.5 h-3.5" />
              {calc.tier.label}
            </span>
          </div>

          {/* Service Type Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">نوع خدمات مهندسی</label>
            <div className="grid grid-cols-3 gap-2">
              {SERVICE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setServiceType(opt.value)}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    serviceType === opt.value
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Area & Floors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">زیربنای کل (متر مربع)</label>
              <input
                type="number"
                min={1}
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">تعداد سقف (طبقات)</label>
              <input
                type="number"
                min={1}
                value={floors}
                onChange={(e) => setFloors(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>
          </div>

          {/* Disciplines */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-purple-600" />
              <span>رشته‌های مورد محاسبه:</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {NEZAM_DISCIPLINES_META.map((d) => {
                const active = selectedDisciplines.includes(d.key);
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => toggleDiscipline(d.key)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Coordinator & VAT toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={includeCoordinator}
                onChange={(e) => setIncludeCoordinator(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>احتساب سهم هماهنگ‌کننده</span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={includeVAT}
                onChange={(e) => setIncludeVAT(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>ارزش افزوده ۱۰٪ (شرکت حقوقی)</span>
            </label>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed bg-slate-50 rounded-xl p-3 border border-slate-100">
            گروه‌بندی خودکار: از نظر زیربنا (۱ تا ۶۰۰ الف، ۶۰۱ تا ۲۰۰۰ ب، ۲۰۰۱ تا ۵۰۰۰ ج، بالای ۵۰۰۰ د) و از نظر طبقات (۱–۲ الف، ۳–۵ ب، ۶–۱۰ ج، ۱۱ به بالا د)؛ گروه بالاتر ملاک عمل است.
          </p>
        </section>

        {/* Results */}
        <section className="lg:col-span-6 space-y-4">
          {/* Card 1: Total */}
          <div className="bg-gradient-to-l from-emerald-600 to-teal-700 text-white rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-100">
                جمع کل حق‌الزحمه ({SERVICE_OPTIONS.find((s) => s.value === serviceType)?.label})
              </span>
              <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full">
                ملاک عمل {tariff.effective_date}
              </span>
            </div>

            <div>
              <div className="text-3xl font-extrabold tracking-tight">
                {calc.totalToman.toLocaleString("fa-IR")}{" "}
                <span className="text-base font-medium text-emerald-100">تومان</span>
              </div>
              <div className="text-xs text-emerald-100/90 mt-1">
                معادل {calc.totalRial.toLocaleString("fa-IR")} ریال (نرخ هر متر:{" "}
                {calc.effectiveRateRialPerSqm.toLocaleString("fa-IR")} ریال)
              </div>
            </div>

            <div className="text-xs text-emerald-50 space-y-1 border-t border-white/15 pt-3">
              <div className="flex justify-between">
                <span>گروه ساختمانی تشخیص‌داده‌شده:</span>
                <strong>{calc.tier.label}</strong>
              </div>
              {calc.coordinatorToman > 0 && (
                <div className="flex justify-between">
                  <span>سهم هماهنگ‌کننده:</span>
                  <strong>{calc.coordinatorToman.toLocaleString("fa-IR")} تومان</strong>
                </div>
              )}
              {calc.vatToman > 0 && (
                <div className="flex justify-between">
                  <span>مالیات بر ارزش افزوده (۱۰٪):</span>
                  <strong>{calc.vatToman.toLocaleString("fa-IR")} تومان</strong>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleCreateProject}
              className="w-full py-2.5 rounded-xl bg-white text-emerald-800 text-sm font-extrabold hover:bg-emerald-50 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <FolderPlus className="w-4 h-4" />
              <span>ثبت مستقیم پروژه با این تعرفه</span>
            </button>
          </div>

          {/* Card 2: Per-Discipline Payout Breakdown */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              ۲. تفکیک دقیق حق‌الزحمه هر رشته مهندسی
            </h3>
            <div className="space-y-2 text-xs">
              {calc.disciplines.map((d) => (
                <div
                  key={d.key}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div>
                    <span className="font-bold text-slate-800">{d.label}</span>
                    <span className="text-[11px] text-slate-500 mr-2">
                      ({d.rateRial.toLocaleString("fa-IR")} ریال/متر)
                    </span>
                  </div>
                  <strong className="text-purple-700">
                    {d.amountToman.toLocaleString("fa-IR")} تومان
                  </strong>
                </div>
              ))}
              {calc.coordinatorToman > 0 && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
                  <span className="font-bold text-amber-900">سهم هماهنگ‌کننده</span>
                  <strong className="text-amber-800">
                    {calc.coordinatorToman.toLocaleString("fa-IR")} تومان
                  </strong>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Editable Official Tariff Table */}
      {showTable && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                جدول رسمی تعرفه (ریال به ازای هر متر مربع)
              </h3>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTableTab("design")}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    tableTab === "design" ? "bg-emerald-600 text-white" : "text-slate-600"
                  }`}
                >
                  حق‌الزحمه طراحی
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab("supervision")}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    tableTab === "supervision" ? "bg-emerald-600 text-white" : "text-slate-600"
                  }`}
                >
                  حق‌الزحمه نظارت
                </button>
              </div>
            </div>

            {canEditTariff ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetOfficial}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازگردانی به تعرفه رسمی ۱۴۰۵/۰۵/۲۴</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveTariff}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? "در حال ذخیره..." : "ذخیره تعرفه‌های ویرایش‌شده"}</span>
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-semibold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600">
                فقط‌خواندنی (ویرایش تعرفه فقط برای مدیر)
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <th className="p-2.5 text-right font-bold">گروه ساختمانی</th>
                  <th className="p-2.5 text-center font-bold">معماری</th>
                  <th className="p-2.5 text-center font-bold">عمران</th>
                  <th className="p-2.5 text-center font-bold">تاسیسات الکتریکی</th>
                  <th className="p-2.5 text-center font-bold">تاسیسات مکانیکی</th>
                  <th className="p-2.5 text-center font-bold text-emerald-700">جمع ۴ رشته</th>
                  <th className="p-2.5 text-center font-bold text-amber-700">هماهنگ‌کننده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {NEZAM_TIERS_META.map((meta) => {
                  const row = activeTable[meta.key];
                  const isCurrent = calc.tier.key === meta.key;
                  return (
                    <tr
                      key={meta.key}
                      className={isCurrent ? "bg-emerald-50/60" : "hover:bg-slate-50/50"}
                    >
                      <td className="p-2.5 font-bold text-slate-800 whitespace-nowrap">
                        <div>{meta.label}</div>
                        <div className="text-[10px] font-normal text-slate-500">{meta.areaHint}</div>
                      </td>
                      {(["arch", "civil", "elec", "mech"] as const).map((field) => (
                        <td key={field} className="p-1.5 text-center">
                          {canEditTariff ? (
                            <input
                              type="number"
                              dir="ltr"
                              value={row[field]}
                              onChange={(e) =>
                                updateRate(tableTab, meta.key, field, Number(e.target.value) || 0)
                              }
                              className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-center font-bold text-slate-800 bg-white"
                            />
                          ) : (
                            <span className="font-bold text-slate-700">{row[field].toLocaleString("fa-IR")}</span>
                          )}
                        </td>
                      ))}
                      <td className="p-2.5 text-center font-extrabold text-emerald-700 whitespace-nowrap">
                        {getTierSumRial(row).toLocaleString("fa-IR")}
                      </td>
                      <td className="p-1.5 text-center">
                        {canEditTariff ? (
                          <input
                            type="number"
                            dir="ltr"
                            value={row.coord}
                            onChange={(e) =>
                              updateRate(tableTab, meta.key, "coord", Number(e.target.value) || 0)
                            }
                            className="w-24 rounded-lg border border-amber-200 px-2 py-1.5 text-center font-bold text-amber-800 bg-white"
                          />
                        ) : (
                          <span className="font-bold text-amber-800">{row.coord.toLocaleString("fa-IR")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
