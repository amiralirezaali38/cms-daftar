"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Briefcase, FileText, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { PORTFOLIO_CATEGORY_LABELS, type PortfolioProject } from "@/lib/phase6";

export default function AdminPortfolioPage() {
  const [items, setItems] = useState<PortfolioProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PortfolioProject["category"]>("RESIDENTIAL");
  const [areaSqm, setAreaSqm] = useState("250");
  const [floors, setFloors] = useState("5");
  const [cityDistrict, setCityDistrict] = useState("");
  const [yearLabel, setYearLabel] = useState("1404");
  const [summary, setSummary] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminGetPortfolio();
      setItems(res.projects || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (file: File | undefined, type: "cover" | "pdf") => {
    if (!file) return;
    if (type === "cover") setUploadingCover(true);
    else setUploadingPdf(true);
    try {
      const res = await api.adminUploadPortfolioAsset(file);
      if (type === "cover") setCoverUrl(res.url);
      else setPdfUrl(res.url);
    } finally {
      if (type === "cover") setUploadingCover(false);
      else setUploadingPdf(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.adminCreatePortfolio({
      title: title.trim(),
      category,
      area_sqm: Number(areaSqm) || 0,
      floors: Number(floors) || 1,
      city_district: cityDistrict.trim(),
      year_label: yearLabel.trim(),
      cover_file_key: coverUrl,
      gallery_json: { cover_url: coverUrl, pdf_url: pdfUrl },
      summary: summary.trim(),
      is_published: true,
      is_featured: true,
    });
    setTitle("");
    setSummary("");
    setCoverUrl("");
    setPdfUrl("");
    await load();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("حذف این نمونه‌کار؟")) return;
    await api.adminDeletePortfolio(id);
    await load();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">افزودن مقاله / نمونه‌کار جدید به ویترین رزومه</h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="عنوان پروژه / مقاله *" className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <select value={category} onChange={(e) => setCategory(e.target.value as PortfolioProject["category"])} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            {Object.entries(PORTFOLIO_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input value={yearLabel} onChange={(e) => setYearLabel(e.target.value)} placeholder="سال اجرا" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input type="number" value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} placeholder="متراژ" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input type="number" value={floors} onChange={(e) => setFloors(e.target.value)} placeholder="طبقات" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input value={cityDistrict} onChange={(e) => setCityDistrict(e.target.value)} placeholder="شهر / منطقه" className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <textarea
          rows={4}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="متن معرفی، شرح طراحی و توضیحات کامل مقاله پروژه..."
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
            {uploadingCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4 text-emerald-600" />}
            <span>{coverUrl ? "عکس کاور آپلود شد ✓" : "آپلود عکس پروژه"}</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleUpload(e.target.files?.[0], "cover")} />
          </label>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
            {uploadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 text-blue-600" />}
            <span>{pdfUrl ? "فایل PDF آپلود شد ✓" : "آپلود PDF معرفی پروژه"}</span>
            <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => handleUpload(e.target.files?.[0], "pdf")} />
          </label>

          <button type="submit" className="ms-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>انتشار مقاله نمونه‌کار</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2 font-bold text-slate-900">
          <Briefcase className="w-5 h-5 text-emerald-600" />
          <h2>نمونه‌کارهای ویترین عمومی</h2>
        </div>
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">هنوز نمونه‌کاری ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {p.cover_file_key && (
                    <img
                      src={api.resolveMediaUrl(p.cover_file_key)}
                      alt={p.title}
                      className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">{p.title}</div>
                    <div className="text-xs text-slate-500">
                      {PORTFOLIO_CATEGORY_LABELS[p.category]} • {p.area_sqm} متر • {p.city_district}
                      {p.gallery_json?.pdf_url && " • دارای PDF"}
                    </div>
                  </div>
                </div>
                <button type="button" onClick={() => handleDelete(p.id)} className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
