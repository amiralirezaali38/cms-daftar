"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Handshake, Loader2, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { SPECIALTY_LABELS, type PartnerEngineer, type PartnerSpecialty } from "@/lib/phase5";

export default function PartnersPage() {
  const [partners, setPartners] = useState<PartnerEngineer[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState<PartnerSpecialty>("STRUCTURAL");
  const [licenseNo, setLicenseNo] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPartners();
      setPartners(res.partners || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPartner({ name, phone, specialty, license_no: licenseNo });
    setName("");
    setPhone("");
    setLicenseNo("");
    await load();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("حذف این مهندس همکار؟")) return;
    await api.deletePartner(id);
    await load();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">نام مهندس</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">شماره موبایل</label>
          <input required dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">تخصص</label>
          <select value={specialty} onChange={(e) => setSpecialty(e.target.value as PartnerSpecialty)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            {Object.entries(SPECIALTY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">شماره پروانه</label>
          <input value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer">
          <Plus className="w-4 h-4" />
          <span>ثبت همکار</span>
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2 font-bold text-slate-900">
          <Handshake className="w-5 h-5 text-purple-600" />
          <h2>دفترچه مهندسین همکار برون‌سپاری</h2>
        </div>
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : partners.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">هنوز همکاری ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {partners.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {p.name}{" "}
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 mr-1">
                      {SPECIALTY_LABELS[p.specialty]}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono" dir="ltr">
                    {p.phone} {p.license_no ? `• ${p.license_no}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="حذف"
                >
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
