"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Check,
  Copy,
  Link2,
  Loader2,
  Plus,
  QrCode,
} from "lucide-react";
import { api } from "@/lib/api";
import type { GuestShareLink } from "@/lib/phase3-types";

export default function ProjectShareTab({ projectId }: { projectId: string }) {
  const [qrData, setQrData] = useState<{ lobby_url: string; project_code: string } | null>(null);
  const [links, setLinks] = useState<GuestShareLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [expireHours, setExpireHours] = useState("168"); // 7 days default

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [qr, lnks] = await Promise.all([
        api.getProjectQRCode(projectId),
        api.getShareLinks(projectId),
      ]);
      setQrData(qr);
      setLinks(lnks.links || []);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createShareLink(projectId, {
      label: label.trim() || "لینک مهمان پیمانکار",
      expire_hours: Number(expireHours),
    });
    setLabel("");
    await loadData();
  };

  const handleRevoke = async (linkId: string) => {
    await api.revokeShareLink(linkId);
    await loadData();
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Client Lobby QR Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-center">
        <div className="flex items-center justify-center gap-2 font-bold text-slate-900">
          <QrCode className="w-5 h-5 text-emerald-600" />
          <h3>لینک و QR لابی کارفرما</h3>
        </div>

        {qrData && (
          <>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 inline-block">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                  qrData.lobby_url
                )}`}
                alt={`QR Code لابی ${qrData.project_code}`}
                width={180}
                height={180}
                className="rounded-lg mx-auto"
              />
            </div>
            <p className="text-xs text-slate-500 break-all font-mono" dir="ltr">
              {qrData.lobby_url}
            </p>
            <button
              type="button"
              onClick={() => copyText(qrData.lobby_url, "lobby")}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              {copiedId === "lobby" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedId === "lobby" ? "کپی شد!" : "کپی لینک لابی کارفرما"}</span>
            </button>
          </>
        )}
      </section>

      {/* Guest Share Links */}
      <section className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <Link2 className="w-5 h-5 text-blue-600" />
          <h3>لینک‌های مهمان پیمانکار / مجری</h3>
        </div>

        <form onSubmit={handleCreateLink} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="عنوان (مثلاً مجری فونداسیون)"
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={expireHours}
            onChange={(e) => setExpireHours(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="24">۲۴ ساعت</option>
            <option value="168">۷ روز</option>
            <option value="0">بدون انقضا</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ساخت لینک</span>
          </button>
        </form>

        <div className="space-y-2.5">
          {links.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              هنوز هیچ لینک مهمانی ساخته نشده است.
            </p>
          ) : (
            links.map((lnk) => {
              const guestUrl = `${origin}/guest/${lnk.token}`;
              return (
                <div
                  key={lnk.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    lnk.is_revoked ? "bg-slate-50 border-slate-200 opacity-60" : "border-slate-200"
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{lnk.label}</span>
                      {lnk.is_revoked && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">
                          ابطال‌شده
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono truncate" dir="ltr">
                      {guestUrl}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!lnk.is_revoked && (
                      <>
                        <button
                          type="button"
                          onClick={() => copyText(guestUrl, lnk.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          {copiedId === lnk.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>کپی</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevoke(lnk.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>ابطال</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
