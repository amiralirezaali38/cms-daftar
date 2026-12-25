"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { api, type CalendarEvent, type CalendarEventType, type Project } from "@/lib/api";
import { EVENT_TYPE_META } from "@/lib/phase2";
import {
  buildPersianMonthGrid,
  formatJalaliFull,
  PERSIAN_WEEKDAYS,
  toISODate,
} from "@/lib/jalali";

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [conflictDays, setConflictDays] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>("VISIT");
  const [eventDate, setEventDate] = useState(toISODate(new Date()));
  const [startTime, setStartTime] = useState("10:00");
  const [projectId, setProjectId] = useState("");
  const [notes, setNotes] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, prjRes] = await Promise.all([api.getCalendarEvents(), api.getProjects()]);
      setEvents(calRes.events || []);
      setConflictDays(calRes.conflict_days || []);
      setProjects(prjRes.projects || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت تقویم");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWarning(null);
    try {
      const res = await api.createCalendarEvent({
        project_id: projectId || undefined,
        title: title.trim(),
        event_type: eventType,
        event_date: eventDate,
        start_time: startTime,
        notes: notes.trim(),
      });
      if (res.conflict_warning) {
        setWarning(
          `هشدار تداخل: در تاریخ ${formatJalaliFull(eventDate)} بیش از ۲ بازدید/ددلاین (${res.same_day_count} مورد) ثبت شده است.`
        );
      }
      setTitle("");
      setNotes("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت رویداد");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteCalendarEvent(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف رویداد");
    }
  };

  const shiftMonth = (delta: number) => {
    setAnchorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 15, 12, 0, 0));
  };

  const grid = buildPersianMonthGrid(anchorDate);

  const grouped = events.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    acc[ev.event_date] = acc[ev.event_date] || [];
    acc[ev.event_date].push(ev);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort();

  return (
    <div className="space-y-6">
      {/* Interactive Persian (Jalali / شمسی) Month Grid */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <CalendarDays className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base sm:text-lg">تقویم شمسی — {grid.title}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="ماه قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setAnchorDate(now);
                setEventDate(toISODate(now));
              }}
              className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500">
          {PERSIAN_WEEKDAYS.map((wd) => (
            <div key={wd} className="py-1.5">
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: grid.startOffset }).map((_, i) => (
            <div key={`empty-${i}`} className="h-14 sm:h-16 rounded-xl bg-slate-50/40" />
          ))}

          {grid.days.map((d) => {
            const dayEvents = grouped[d.iso] || [];
            const isConflict = conflictDays.includes(d.iso);
            const isSelected = eventDate === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setEventDate(d.iso)}
                className={`h-14 sm:h-16 rounded-xl border p-1.5 flex flex-col items-center justify-between transition cursor-pointer ${
                  isSelected
                    ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200"
                    : isConflict
                    ? "border-red-300 bg-red-50/60"
                    : d.isToday
                    ? "border-emerald-400 bg-emerald-50/30"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    d.isToday ? "text-emerald-700" : isConflict ? "text-red-700" : "text-slate-800"
                  }`}
                >
                  {d.dayLabel}
                </span>
                {dayEvents.length > 0 && (
                  <span
                    className={`text-[10px] font-bold px-1.5 rounded-full ${
                      isConflict ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
                    }`}
                  >
                    {dayEvents.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add Event Form */}
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Plus className="w-5 h-5 text-emerald-600" />
            <h3>ثبت رویداد یا بازدید جدید</h3>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            تاریخ انتخاب‌شده (شمسی): {formatJalaliFull(eventDate)}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">عنوان رویداد</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: بازدید آرماتوربندی فونداسیون"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">نوع رویداد</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value as CalendarEventType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="VISIT">بازدید کارگاه</option>
              <option value="DEADLINE">ددلاین / سررسید</option>
              <option value="ORG_REVIEW">بررسی سازمان</option>
              <option value="MEETING">جلسه با کارفرما</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">ساعت</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">پروژه مرتبط (اختیاری)</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">بدون پروژه مشخص</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">یادداشت</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            ثبت در تقویم شمسی
          </button>
        </form>

        {/* Events & Conflicts List */}
        <section className="lg:col-span-2 space-y-4">
          {warning && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm font-medium">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>{warning}</span>
            </div>
          )}
          {error && (
            <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">لیست رویدادها و تشخیص تداخل</h3>
              {conflictDays.length > 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
                  {conflictDays.length} روز دارای تداخل
                </span>
              )}
            </div>

            {loading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              </div>
            ) : sortedDates.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                هنوز هیچ رویدادی در تقویم ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-4">
                {sortedDates.map((day) => {
                  const isConflict = conflictDays.includes(day);
                  return (
                    <div
                      key={day}
                      className={`rounded-xl border p-4 space-y-2.5 ${
                        isConflict ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {formatJalaliFull(day)}
                        </span>
                        {isConflict && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-100 px-2.5 py-0.5 rounded-full">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            تداخل کاری (بیش از ۲ مورد)
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        {grouped[day].map((ev) => {
                          const meta = EVENT_TYPE_META[ev.event_type] || EVENT_TYPE_META.VISIT;
                          return (
                            <div
                              key={ev.id}
                              className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="text-sm font-semibold text-slate-900">
                                    {ev.title}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500">
                                  {ev.start_time ? `ساعت ${ev.start_time}` : ""}
                                  {ev.project ? ` • پروژه: ${ev.project.title}` : ""}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDelete(ev.id)}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                                aria-label="حذف رویداد"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
