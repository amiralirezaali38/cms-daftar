import type { NezamTariffTable } from "./nezam-tariff";

export type QueueMode = "FIFO" | "DEADLINE" | "MANUAL";
export type TeamMode = "SOLO" | "TEAM";
export type StampPosition = "bottom-left" | "bottom-right" | "top-left" | "top-right";
export type SmsMode = "AUTO" | "MANUAL" | "HYBRID";
export type FinanceVisibility = "FULL" | "WARNING_ONLY" | "OFF";

export interface PricingTariffs {
  usage_rates: Record<string, number>;
  discipline_shares: Record<string, number>; // percentage of total contract
  floor_5_plus_pct: number;
  floor_8_plus_pct: number;
  urgent_15d_pct: number;
  urgent_30d_pct: number;
}

export const DEFAULT_PRICING_TARIFFS: PricingTariffs = {
  usage_rates: {
    مسکونی: 150000,
    تجاری: 250000,
    "تجاری-مسکونی": 220000,
    ویلایی: 220000,
    بازسازی: 180000,
    اداری: 200000,
    سوله: 90000,
    سازه: 120000,
    تاسیسات: 100000,
  },
  discipline_shares: {
    معماری: 35,
    سازه: 25,
    مکانیک: 15,
    برق: 12,
    نما: 13,
  },
  floor_5_plus_pct: 10,
  floor_8_plus_pct: 20,
  urgent_15d_pct: 20,
  urgent_30d_pct: 10,
};

export interface SystemSettings {
  "office.name": string;
  "office.license_no": string;
  "office.logo_url": string;

  "modules.pricing"?: boolean;
  "modules.templates"?: boolean;
  "modules.drafts"?: boolean;
  "modules.sms_panel"?: boolean;
  "modules.finance": boolean;
  "modules.portfolio": boolean;
  "modules.partners": boolean;
  "modules.team": boolean;
  "modules.digital_stamp": boolean;
  "modules.pdf_report": boolean;
  "modules.telegram"?: boolean;
  "modules.eitaa"?: boolean;
  "modules.whatsapp"?: boolean;
  "modules.pwa": boolean;

  "telegram.bot_token"?: string;
  "telegram.webhook_secret"?: string;
  "eitaa.api_token"?: string;
  "eitaa.default_chat_id"?: string;
  "eitaa.webhook_secret"?: string;
  "whatsapp.api_url"?: string;
  "whatsapp.api_key"?: string;
  "whatsapp.webhook_secret"?: string;

  "pricing.tariffs"?: PricingTariffs;
  "pricing.nezam_tariff"?: NezamTariffTable;

  "workflow.templates": string[];
  "workflow.queue_mode": QueueMode;
  "workflow.show_queue_to_client": boolean;
  "workflow.conflict_calendar": boolean;

  "team.mode": TeamMode;

  "revisions.allowed_formats": string[];
  "revisions.max_free": number;
  "revisions.require_reject_reason": boolean;
  "revisions.pin_annotations": boolean;
  "revisions.auto_watermark": boolean;
  "revisions.guest_link_expire_hours": number;
  "revisions.client_doc_upload": boolean;
  "revisions.otp_verification": boolean;

  "stamp.image_url": string;
  "stamp.default_position": StampPosition;
  "stamp.include_date_code": boolean;
  "stamp.flatten_pdf": boolean;

  "pdf.sections": string[];

  "sms.mode": SmsMode;
  "sms.nudge_days": number;
  "lobby.finance_visibility": FinanceVisibility;
  "onboarding.tour_completed": boolean;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  "office.name": "دفتر فنی و مهندسی پارس",
  "office.license_no": "",
  "office.logo_url": "",

  "modules.pricing": true,
  "modules.templates": false,
  "modules.drafts": false,
  "modules.sms_panel": false,
  "modules.finance": false,
  "modules.portfolio": false,
  "modules.partners": false,
  "modules.team": false,
  "modules.digital_stamp": false,
  "modules.pdf_report": false,
  "modules.telegram": false,
  "modules.eitaa": false,
  "modules.whatsapp": false,
  "modules.pwa": true,

  "pricing.tariffs": DEFAULT_PRICING_TARIFFS,

  "workflow.templates": ["residential_5", "supervision"],
  "workflow.queue_mode": "FIFO",
  "workflow.show_queue_to_client": true,
  "workflow.conflict_calendar": true,

  "team.mode": "TEAM",

  "revisions.allowed_formats": ["DWG", "DXF", "PDF", "JPG", "PNG"],
  "revisions.max_free": 3,
  "revisions.require_reject_reason": true,
  "revisions.pin_annotations": true,
  "revisions.auto_watermark": true,
  "revisions.guest_link_expire_hours": 72,
  "revisions.client_doc_upload": true,
  "revisions.otp_verification": false,

  "stamp.image_url": "",
  "stamp.default_position": "bottom-left",
  "stamp.include_date_code": true,
  "stamp.flatten_pdf": true,

  "pdf.sections": ["specs", "timeline", "approvals", "qr"],

  "sms.mode": "HYBRID",
  "sms.nudge_days": 3,
  "lobby.finance_visibility": "WARNING_ONLY",
  "onboarding.tour_completed": false,
};

export const PROJECT_TEMPLATE_OPTIONS = [
  { id: "residential_5", label: "مسکونی ۵ طبقه", desc: "طراحی، محاسبات و نقشه‌های اجرایی" },
  { id: "supervision", label: "نظارت کارگاهی", desc: "گزارش‌های مرحله‌ای و صورت‌جلسات" },
  { id: "renovation", label: "بازسازی و تغییر کاربری", desc: "برداشت وضع موجود و طرح جدید" },
  { id: "villa", label: "ویلا و باغ‌ویلا", desc: "معماری، محوطه‌سازی و جزئیات نما" },
];

export const FILE_FORMAT_OPTIONS = ["DWG", "DXF", "PDF", "RVT", "MAX", "3DS", "JPG", "PNG", "ZIP"];

export const PDF_SECTION_OPTIONS = [
  { id: "specs", label: "مشخصات فنی و متراژها" },
  { id: "timeline", label: "تاریخچه تایم‌لاین و اصلاحیه‌ها" },
  { id: "approvals", label: "مُهر و تاییدیه‌های کارفرما و مهندس" },
  { id: "qr", label: "کد QR رهگیری اصالت پرونده" },
];
