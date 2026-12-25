"use client";

import React, { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  buildPersianMonthGrid,
  formatJalaliFull,
  formatJalaliShort,
  PERSIAN_WEEKDAYS,
  toISODate,
} from "@/lib/jalali";

interface PersianDatePickerProps {
  id?: string;
  value: string; // ISO YYYY-MM-DD or ""
  onChange: (isoDate: string) => void;
  placeholder?: string;
  className?: string;
}

export default function PersianDatePicker({
  id,
  value,
  onChange,
  placeholder = "انتخاب تاریخ شمسی...",
  className = "",
}: PersianDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Date>(() =>
    value ? new Date(`${value}T12:00:00`) : new Date()
  );
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const grid = buildPersianMonthGrid(anchor);

  const shiftMonth = (delta: number) => {
    setAnchor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 15, 12, 0, 0));
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 text-right hover:border-emerald-400 transition cursor-pointer"
      >
        <span className={value ? "text-slate-900 font-medium" : "text-slate-500"}>
          {value ? formatJalaliShort(value) : placeholder}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {value && (
            <span
              role="button"
              tabIndex={0}
              aria-label="پاک کردن تاریخ"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="p-0.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <CalendarDays className="w-4 h-4 text-emerald-600" />
        </span>
      </button>

      {open && (
        <div
          className="absolute z-50 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] right-0 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-3"
          role="dialog"
          aria-label="انتخابگر تاریخ شمسی"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="ماه قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-900">{grid.title}</span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500">
            {PERSIAN_WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: grid.startOffset }).map((_, i) => (
              <div key={`e-${i}`} className="h-9" />
            ))}
            {grid.days.map((d) => {
              const selected = value === d.iso;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => {
                    onChange(d.iso);
                    setOpen(false);
                  }}
                  title={formatJalaliFull(d.iso)}
                  className={`h-9 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? "bg-emerald-600 text-white shadow-sm"
                      : d.isToday
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {d.dayLabel}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setAnchor(now);
                onChange(toISODate(now));
                setOpen(false);
              }}
              className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 cursor-pointer"
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="px-3 py-1 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              پاک کردن
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
