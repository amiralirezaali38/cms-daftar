import type { DocumentCategory, DocumentStatus, DocumentVisibility } from "./phase3-types";

export const DOC_CATEGORY_META: Record<DocumentCategory, string> = {
  PLAN: "پلان معماری",
  PLAN_P1: "معماری فاز ۱",
  PLAN_P2: "معماری فاز ۲",
  FACADE: "طراحی نما (Facade)",
  INTERIOR: "طراحی داخلی (Interior)",
  DETAIL: "جزئیات اجرایی",
  STRUCTURAL: "نقشه سازه",
  MECHANICAL: "تاسیسات مکانیک",
  ELECTRICAL: "تاسیسات برق",
  RENDER: "رندر سه‌بعدی",
  PERMIT: "پروانه / دستور نقشه",
  CLIENT_DOC: "مدرک کارفرما",
  OTHER: "سایر مدارک",
};

export const DOC_VISIBILITY_META: Record<DocumentVisibility, { label: string; badgeClass: string }> = {
  CLIENT: { label: "قابل نمایش برای کارفرما", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CONTRACTOR: { label: "اجرایی (مهمان/پیمانکار)", badgeClass: "bg-blue-50 text-blue-700 border-blue-200" },
  INTERNAL: { label: "محرمانه داخلی دفتر", badgeClass: "bg-slate-100 text-slate-600 border-slate-300" },
};

export const DOC_STATUS_META: Record<DocumentStatus, { label: string; badgeClass: string }> = {
  DRAFT: { label: "پیش‌نویس", badgeClass: "bg-slate-100 text-slate-600 border-slate-200" },
  PENDING_REVIEW: { label: "منتظر بررسی کارفرما", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
  APPROVED: { label: "تایید نهایی شده", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REVISION_REQUESTED: { label: "نیازمند اصلاحیه", badgeClass: "bg-red-50 text-red-700 border-red-200" },
};

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
