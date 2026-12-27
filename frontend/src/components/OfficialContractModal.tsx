"use client";

import React from "react";
import { Building2, Printer, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatJalaliFull, formatJalaliShort } from "@/lib/jalali";
import { numberToPersianWords } from "@/lib/persian-utils";

export interface OfficialContractProps {
  officeName: string;
  officeLogo?: string;
  officeLicenseNo?: string;
  officePhone?: string;
  engineerName?: string;
  projectCode: string;
  projectTitle: string;
  clientName: string;
  clientNationalId?: string;
  clientPhone?: string;
  usageType: string;
  areaSqm: number;
  floors: number;
  address?: string;
  dueDate?: string | null;
  totalAmount: number;
  onClose: () => void;
}

export default function OfficialContractModal({
  officeName,
  officeLogo,
  officeLicenseNo,
  officePhone,
  engineerName,
  projectCode,
  projectTitle,
  clientName,
  clientNationalId,
  clientPhone,
  usageType,
  areaSqm,
  floors,
  address,
  dueDate,
  totalAmount,
  onClose,
}: OfficialContractProps) {
  const todayISO = new Date().toISOString().slice(0, 10);
  const jalaliToday = formatJalaliFull(todayISO);
  const jalaliDue = dueDate ? formatJalaliShort(dueDate) : "مطابق برنامه زمان‌بندی پیوست";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="قرارداد رسمی خدمات مهندسی"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="no-print px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="text-sm font-bold">پیش‌نمایش قرارداد رسمی خدمات مهندسی (آماده چاپ A4)</div>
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
              aria-label="بستن قرارداد"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="printable-invoice p-6 sm:p-10 space-y-5 text-slate-900 bg-white text-xs leading-relaxed">
          {/* Header */}
          <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div className="flex items-center gap-3">
              {officeLogo ? (
                <img
                  src={api.resolveMediaUrl(officeLogo)}
                  alt={officeName}
                  className="w-14 h-14 rounded-xl object-contain border border-slate-200 p-1"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Building2 className="w-7 h-7" />
                </div>
              )}
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">قرارداد انجام خدمات فنی و مهندسی</h1>
                <div className="text-slate-600 font-semibold">{officeName}</div>
              </div>
            </div>
            <div className="text-left space-y-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <div>شماره پرونده: <strong className="font-mono">{projectCode}</strong></div>
              <div>تاریخ تنظیم: <strong>{jalaliToday}</strong></div>
            </div>
          </header>

          {/* Articles */}
          <section className="space-y-3.5 text-justify">
            <p>
              <strong>ماده ۱ — طرفین قرارداد:</strong> این قرارداد بین <strong>{officeName}</strong> به نمایندگی{" "}
              <strong>{engineerName || "مهندس مسئول"}</strong>{" "}
              {officeLicenseNo ? `(شماره پروانه اشتغال: ${officeLicenseNo})` : ""}{" "}
              {officePhone ? `به شماره تماس ${officePhone}` : ""} که از این پس «مشاور / دفتر فنی» نامیده می‌شود از یک سو،
              و سرکار خانم / جناب آقای <strong>{clientName}</strong>{" "}
              {clientNationalId ? `به کد ملی ${clientNationalId}` : ""}{" "}
              {clientPhone ? `و شماره تماس ${clientPhone}` : ""} که از این پس «کارفرما» نامیده می‌شود از سوی دیگر منعقد می‌گردد.
            </p>

            <p>
              <strong>ماده ۲ — موضوع قرارداد و مشخصات ملک:</strong> انجام خدمات مهندسی پروژه{" "}
              <strong>«{projectTitle}»</strong> با کاربری <strong>{usageType}</strong> به زیربنای تقریبی{" "}
              <strong>{areaSqm.toLocaleString("fa-IR")} متر مربع</strong> در <strong>{floors} طبقه</strong>
              {address ? ` واقع در نشانی: ${address}` : ""} مطابق ضوابط شهرداری و مقررات ملی ساختمان.
            </p>

            <p>
              <strong>ماده ۳ — مدت زمان انجام کار:</strong> تاریخ شروع قرارداد از زمان امضا و تحویل مدارک پایه توسط کارفرما بوده
              و تاریخ تحویل تخمینی <strong>{jalaliDue}</strong> تعیین می‌گردد. زمان بررسی و تایید نقشه‌ها توسط کارفرما، شهرداری و نظام مهندسی به مدت قرارداد اضافه خواهد شد.
            </p>

            <p>
              <strong>ماده ۴ — مبلغ حق‌الزحمه و نحوه پرداخت:</strong> مبلغ کل حق‌الزحمه خدمات موضوع این قرارداد برابر با{" "}
              <strong className="text-emerald-900">{totalAmount.toLocaleString("fa-IR")} تومان</strong>{" "}
              (به حروف: <strong>{numberToPersianWords(totalAmount)} تومان</strong>) می‌باشد که طبق توافق و اقساط ثبت‌شده در سامانه لابی کارفرما پرداخت می‌گردد.
            </p>

            <p>
              <strong>ماده ۵ — تعهدات طرفین:</strong> دفتر فنی متعهد به ارائه نقشه‌های استاندارد و پیگیری اصلاحات فنی در چارچوب ضوابط است.
              کارفرما متعهد به تحویل به‌موقع مدارک هویتی و سند ملک، بررسی و تایید نقشه‌ها در لابی اختصاصی و پرداخت به‌موقع اقساط می‌باشد.
            </p>

            <p>
              <strong>ماده ۶ — نسخ قرارداد:</strong> این قرارداد در ۶ ماده و ۲ نسخه متحدالمتن تنظیم گردیده و پس از امضای طرفین دارای اعتبار قانونی است.
            </p>
          </section>

          {/* Signatures */}
          <footer className="grid grid-cols-2 gap-6 pt-8 text-center">
            <div className="border border-dashed border-slate-300 rounded-xl p-4 h-28 flex flex-col justify-between">
              <div className="font-bold text-slate-700">مُهر و امضای مشاور / دفتر فنی</div>
              <div className="text-[11px] text-slate-500">{engineerName || officeName}</div>
            </div>
            <div className="border border-dashed border-slate-300 rounded-xl p-4 h-28 flex flex-col justify-between">
              <div className="font-bold text-slate-700">امضا و اثر انگشت کارفرما</div>
              <div className="text-[11px] text-slate-500">{clientName}</div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
