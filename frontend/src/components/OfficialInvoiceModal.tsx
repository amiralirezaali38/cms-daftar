"use client";

import React from "react";
import { Building2, Printer, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatJalaliFull } from "@/lib/jalali";
import { numberToPersianWords } from "@/lib/persian-utils";

export interface OfficialInvoiceProps {
  officeName: string;
  officeLogo?: string;
  officeLicenseNo?: string;
  officePhone?: string;
  engineerName?: string;
  projectTitle: string;
  clientName: string;
  clientNationalId?: string;
  clientPhone?: string;
  usageType: string;
  areaSqm: number;
  floors: number;
  address?: string;
  baseAmount: number;
  discountType: "PERCENT" | "AMOUNT";
  discountValue: number;
  discountAmount: number;
  finalAmount: number;
  onClose: () => void;
}

export default function OfficialInvoiceModal({
  officeName,
  officeLogo,
  officeLicenseNo,
  officePhone,
  engineerName,
  projectTitle,
  clientName,
  clientNationalId,
  clientPhone,
  usageType,
  areaSqm,
  floors,
  address,
  baseAmount,
  discountType,
  discountValue,
  discountAmount,
  finalAmount,
  onClose,
}: OfficialInvoiceProps) {
  const todayISO = new Date().toISOString().slice(0, 10);
  const jalaliDate = formatJalaliFull(todayISO);
  const invoiceNo = `INV-${todayISO.replace(/-/g, "").slice(2)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="فاکتور رسمی خدمات مهندسی"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Top Action Bar (hidden on print) */}
        <div className="no-print px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="text-sm font-bold">پیش‌نمایش فاکتور رسمی (آماده چاپ A4)</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ / ذخیره PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="بستن فاکتور"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable A4 Invoice Body */}
        <div className="printable-invoice p-6 sm:p-10 space-y-6 text-slate-900 bg-white">
          {/* Formal Office Header */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
            <div className="flex items-center gap-4">
              {officeLogo ? (
                <img
                  src={api.resolveMediaUrl(officeLogo)}
                  alt={officeName}
                  className="w-16 h-16 rounded-2xl object-contain border border-slate-200 p-1.5 bg-white"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-8 h-8" />
                </div>
              )}
              <div className="space-y-1">
                <h1 className="text-xl font-extrabold text-slate-900">{officeName || "دفتر فنی و مهندسی"}</h1>
                {engineerName && (
                  <p className="text-xs font-semibold text-slate-700">مهندس مسئول: {engineerName}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  {officeLicenseNo && <span>شماره پروانه: <strong className="font-mono text-slate-700">{officeLicenseNo}</strong></span>}
                  {officePhone && <span>تلفن دفتر: <strong className="font-mono text-slate-700" dir="ltr">{officePhone}</strong></span>}
                </div>
              </div>
            </div>

            <div className="text-left space-y-1 text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              <div className="font-extrabold text-emerald-800 text-sm">فاکتور رسمی خدمات مهندسی</div>
              <div className="text-slate-600">شماره فاکتور: <strong className="font-mono">{invoiceNo}</strong></div>
              <div className="text-slate-600">تاریخ صدور: <strong>{jalaliDate}</strong></div>
            </div>
          </header>

          {/* Client & Property Details */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-1">مشخصات کارفرما</div>
              <div>نام و نام خانوادگی: <strong className="text-slate-900">{clientName || "—"}</strong></div>
              <div>کد ملی: <strong className="font-mono text-slate-900">{clientNationalId || "—"}</strong></div>
              <div>شماره تماس: <strong className="font-mono text-slate-900" dir="ltr">{clientPhone || "—"}</strong></div>
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-1">مشخصات ملک و پروژه</div>
              <div>عنوان پروژه: <strong className="text-slate-900">{projectTitle || "—"}</strong></div>
              <div>
                کاربری: <strong>{usageType}</strong> • متراژ: <strong>{areaSqm.toLocaleString("fa-IR")} متر مربع</strong> • طبقات: <strong>{floors}</strong>
              </div>
              {address && <div>آدرس ملک: <strong className="text-slate-800">{address}</strong></div>}
            </div>
          </section>

          {/* Financial Table */}
          <section className="overflow-hidden rounded-xl border border-slate-300">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-3 px-4 font-bold">ردیف</th>
                  <th className="py-3 px-4 font-bold">شرح خدمات فنی و مهندسی</th>
                  <th className="py-3 px-4 font-bold text-left">مبلغ (تومان)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-3.5 px-4 font-mono">۱</td>
                  <td className="py-3.5 px-4 font-medium">
                    خدمات طراحی و دفتر فنی — {usageType} ({areaSqm.toLocaleString("fa-IR")} متر مربع، {floors} طبقه)
                  </td>
                  <td className="py-3.5 px-4 font-bold text-left">
                    {baseAmount.toLocaleString("fa-IR")}
                  </td>
                </tr>
                {discountAmount > 0 && (
                  <tr className="bg-amber-50/60 text-amber-900">
                    <td className="py-3 px-4 font-mono">۲</td>
                    <td className="py-3 px-4 font-semibold">
                      تخفیف اعمال‌شده ({discountType === "PERCENT" ? `${discountValue}%` : "مبلغ ثابت"})
                    </td>
                    <td className="py-3 px-4 font-bold text-left">
                      - {discountAmount.toLocaleString("fa-IR")}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-50 border-t-2 border-emerald-600 text-emerald-950">
                  <td colSpan={2} className="py-4 px-4 text-sm font-extrabold">
                    <div>جمع کل قابل پرداخت (پس از کسر تخفیف)</div>
                    <div className="text-xs font-semibold text-emerald-800 mt-1">
                      به حروف: {numberToPersianWords(finalAmount)} تومان
                    </div>
                  </td>
                  <td className="py-4 px-4 text-base font-extrabold text-left">
                    {finalAmount.toLocaleString("fa-IR")} تومان
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* Signature Boxes */}
          <footer className="grid grid-cols-2 gap-6 pt-8 text-xs text-center">
            <div className="border border-dashed border-slate-300 rounded-xl p-4 h-28 flex flex-col justify-between">
              <div className="font-bold text-slate-700">مُهر و امضای مهندس / دفتر فنی</div>
              <div className="text-[11px] text-slate-500">{engineerName || officeName}</div>
            </div>
            <div className="border border-dashed border-slate-300 rounded-xl p-4 h-28 flex flex-col justify-between">
              <div className="font-bold text-slate-700">تایید و امضای کارفرما</div>
              <div className="text-[11px] text-slate-500">{clientName || "—"}</div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
