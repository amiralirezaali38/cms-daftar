import type { CalendarEventType, OwnerRole, ProjectStatus, StepStatus } from "./api";

export const BALL_IN_COURT_META: Record<OwnerRole, { label: string; badgeClass: string }> = {
  OFFICE: {
    label: "دفتر فنی",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  CLIENT: {
    label: "کارفرما",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  ORG: {
    label: "سازمان / شهرداری",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  PARTNER: {
    label: "مهندس همکار",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
};

export const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; badgeClass: string }> = {
  ACTIVE: {
    label: "فعال در صف",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  WAITING_CLIENT: {
    label: "منتظر کارفرما",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  WAITING_ORG: {
    label: "منتظر سازمان",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  WAITING_PARTNER: {
    label: "منتظر همکار",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
  ON_HOLD: {
    label: "متوقف موقت",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  COMPLETED: {
    label: "تکمیل‌شده",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
  },
  ARCHIVED: {
    label: "آرشیو شده",
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
};

export const STEP_STATUS_META: Record<
  StepStatus,
  { label: string; colorClass: string; cardClass: string; dotClass: string }
> = {
  PENDING: {
    label: "در انتظار شروع",
    colorClass: "bg-slate-100 text-slate-600",
    cardClass: "bg-white border-slate-200",
    dotClass: "bg-slate-400 text-white",
  },
  IN_PROGRESS: {
    label: "در حال انجام",
    colorClass: "bg-blue-100 text-blue-800",
    cardClass: "bg-blue-50/50 border-blue-300",
    dotClass: "bg-blue-600 text-white",
  },
  WAITING_CLIENT: {
    label: "منتظر کارفرما",
    colorClass: "bg-amber-100 text-amber-800",
    cardClass: "bg-amber-50/60 border-amber-300",
    dotClass: "bg-amber-500 text-white",
  },
  WAITING_ORG: {
    label: "منتظر سازمان",
    colorClass: "bg-indigo-100 text-indigo-800",
    cardClass: "bg-indigo-50/50 border-indigo-300",
    dotClass: "bg-indigo-600 text-white",
  },
  WAITING_PARTNER: {
    label: "منتظر همکار",
    colorClass: "bg-purple-100 text-purple-800",
    cardClass: "bg-purple-50/50 border-purple-300",
    dotClass: "bg-purple-600 text-white",
  },
  COMPLETED: {
    label: "تکمیل‌شده",
    colorClass: "bg-emerald-100 text-emerald-800",
    cardClass: "bg-emerald-50/60 border-emerald-300",
    dotClass: "bg-emerald-600 text-white",
  },
  SKIPPED: {
    label: "رد شده (Skip)",
    colorClass: "bg-slate-200 text-slate-600",
    cardClass: "bg-slate-50 border-slate-200 opacity-75",
    dotClass: "bg-slate-500 text-white",
  },
};

export const EVENT_TYPE_META: Record<CalendarEventType, { label: string; badgeClass: string }> = {
  VISIT: { label: "بازدید کارگاه", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  DEADLINE: { label: "ددلاین / سررسید", badgeClass: "bg-red-50 text-red-700 border-red-200" },
  ORG_REVIEW: { label: "بررسی سازمان", badgeClass: "bg-blue-50 text-blue-700 border-blue-200" },
  MEETING: { label: "جلسه با کارفرما", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
};
