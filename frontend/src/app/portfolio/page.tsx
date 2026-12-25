"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, FileDown, Loader2, LogIn, Send, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { PORTFOLIO_CATEGORY_LABELS, type PortfolioProject } from "@/lib/phase6";

export default function PublicPortfolioPage() {
  const [loading, setLoading] = useState(true);
  const [office, setOffice] = useState({ name: "دفتر فنی و مهندسی", license_no: "", logo_url: "" });
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [category, setCategory] = useState("ALL");

  // Consultation lead form
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [usageType, setUsageType] = useState("مسکونی");
  const [areaSqm, setAreaSqm] = useState("");
  const [cityDistrict, setCityDistrict] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getPublicPortfolio({ category: category === "ALL" ? undefined : category })
      .then((res) => {
        setOffice(res.office);
        setProjects(res.projects || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [category]);

  const handleLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSubmittedMsg(null);
    try {
      const res = await api.submitConsultation({
        full_name: fullName.trim(),
        phone: phone.trim(),
        usage_type: usageType,
        area_sqm: Number(areaSqm) || 0,
        city_district: cityDistrict.trim(),
        message: message.trim(),
      });
      setSubmittedMsg(res.message);
      setFullName("");
      setPhone("");
      setAreaSqm("");
      setCityDistrict("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت درخواست");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 text-base">{office.name}</h1>
              {office.license_no && (
                <p className="text-xs text-slate-500">شماره پروانه: {office.license_no}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/lobby"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
            >
              <UserCheck className="w-4 h-4" />
              <span>ورود به لابی کارفرما</span>
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <LogIn className="w-4 h-4" />
              <span>پنل مدیریت</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        {/* Hero */}
        <section className="bg-gradient-to-l from-emerald-700 to-teal-800 text-white rounded-3xl p-8 sm:p-12 shadow-sm space-y-4">
          <h2 className="text-2xl sm:text-4xl font-extrabold leading-snug">
            ویترین پروژه‌ها و نمونه‌کارهای {office.name}
          </h2>
          <p className="text-emerald-50 text-sm sm:text-base max-w-2xl leading-relaxed">
            طراحی معماری، محاسبات سازه و تاسیسات، بازسازی و نظارت تخصصی پروژه‌های ساختمانی با
            شفافیت کامل در لابی اختصاصی کارفرما.
          </p>
        </section>

        {/* Filter & Projects */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xl font-bold text-slate-900">نمونه‌کارهای منتخب</h3>
            <div className="flex flex-wrap gap-2">
              {["ALL", "RESIDENTIAL", "COMMERCIAL", "VILLA", "RENOVATION"].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    category === cat
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-700 border-slate-300"
                  }`}
                >
                  {cat === "ALL" ? "همه" : PORTFOLIO_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            </div>
          ) : projects.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              هنوز نمونه‌کاری در این دسته‌بندی منتشر نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {projects.map((p) => {
                const cover = p.gallery_json?.cover_url || p.cover_file_key || "";
                const pdf = p.gallery_json?.pdf_url || "";
                return (
                  <article
                    key={p.id}
                    className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col"
                  >
                    {cover && (
                      <img
                        src={api.resolveMediaUrl(cover)}
                        alt={p.title}
                        className="w-full h-56 object-cover border-b border-slate-100"
                      />
                    )}
                    <div className="p-6 space-y-3 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {PORTFOLIO_CATEGORY_LABELS[p.category] || p.category}
                        </span>
                        {p.year_label && <span className="text-xs text-slate-400">{p.year_label}</span>}
                      </div>
                      <h4 className="text-lg font-bold text-slate-900">{p.title}</h4>
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line flex-1">
                        {p.summary}
                      </p>
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                          <span>متراژ: {p.area_sqm} متر</span>
                          <span>طبقات: {p.floors}</span>
                          {p.city_district && <span>منطقه: {p.city_district}</span>}
                        </div>
                        {pdf && (
                          <a
                            href={api.resolveMediaUrl(pdf)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>مشاهده / دانلود PDF</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Consultation Lead Form */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900">درخواست مشاوره و برآورد اولیه</h3>
            <p className="text-sm text-slate-500 mt-1">
              مشخصات پروژه خود را ثبت کنید تا مهندسین دفتر در کوتاه‌ترین زمان با شما تماس بگیرند.
            </p>
          </div>

          {submittedMsg && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{submittedMsg}</span>
            </div>
          )}
          {error && (
            <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleLead} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="نام و نام خانوادگی *"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              required
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="شماره تماس (0912...)"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-left"
            />
            <select
              value={usageType}
              onChange={(e) => setUsageType(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="مسکونی">مسکونی</option>
              <option value="تجاری">تجاری</option>
              <option value="ویلایی">ویلایی</option>
              <option value="بازسازی">بازسازی</option>
            </select>
            <input
              type="number"
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              placeholder="متراژ تقریبی (متر مربع)"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              value={cityDistrict}
              onChange={(e) => setCityDistrict(e.target.value)}
              placeholder="شهر / منطقه"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 px-5 py-2.5 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>ثبت درخواست مشاوره</span>
            </button>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="توضیحات بیشتر (اختیاری)..."
              className="sm:col-span-2 lg:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </form>
        </section>
      </main>
    </div>
  );
}
