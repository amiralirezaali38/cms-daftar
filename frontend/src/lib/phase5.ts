export type PartnerSpecialty =
  | "STRUCTURAL"
  | "MECHANICAL"
  | "ELECTRICAL"
  | "SURVEY"
  | "SOIL"
  | "FACADE"
  | "OTHER";

export type AssignmentStatus =
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "REVISION_REQUESTED"
  | "APPROVED";

export interface PartnerEngineer {
  id: string;
  name: string;
  phone: string;
  specialty: PartnerSpecialty;
  license_no: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface PartnerAssignment {
  id: string;
  project_id: string;
  step_id?: string | null;
  partner_id: string;
  access_token: string;
  status: AssignmentStatus;
  due_date?: string | null;
  output_file_name?: string;
  partner_note?: string;
  manager_note?: string;
  submitted_at?: string | null;
  approved_at?: string | null;
  partner?: PartnerEngineer;
  created_at: string;
}

export interface DraftApprovalItem {
  id: string;
  project_id: string;
  assignment_id?: string | null;
  item_type: "DOCUMENT_VERSION" | "STEP_UPDATE" | "PARTNER_OUTPUT";
  payload_json: Record<string, unknown>;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewer_note?: string;
  project?: { code: string; title: string };
  created_at: string;
}

export interface VoiceNote {
  id: string;
  project_id: string;
  file_key: string;
  duration_sec: number;
  transcript_hint?: string;
  created_at: string;
}

export interface SmsTemplate {
  id: string;
  event_key: string;
  pattern_code: string;
  body_template: string;
  is_active: boolean;
}

export interface SmsLog {
  id: string;
  recipient_phone: string;
  recipient_type: string;
  event_key: string;
  status: string;
  provider_ref?: string;
  error_msg?: string;
  created_at: string;
}

export const SPECIALTY_LABELS: Record<PartnerSpecialty, string> = {
  STRUCTURAL: "سازه",
  MECHANICAL: "تاسیسات مکانیک",
  ELECTRICAL: "تاسیسات برق",
  SURVEY: "نقشه‌برداری",
  SOIL: "مکانیک خاک",
  FACADE: "طراحی نما",
  OTHER: "سایر",
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, { label: string; cls: string }> = {
  ASSIGNED: { label: "ارجاع‌شده", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  IN_PROGRESS: { label: "در حال انجام", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  SUBMITTED: { label: "تحویل‌شده (منتظر تایید)", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  REVISION_REQUESTED: { label: "نیازمند اصلاح", cls: "bg-red-50 text-red-700 border-red-200" },
  APPROVED: { label: "تایید نهایی", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};
