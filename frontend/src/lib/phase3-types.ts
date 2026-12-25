export type DocumentCategory =
  | "PLAN"
  | "PLAN_P1"
  | "PLAN_P2"
  | "FACADE"
  | "INTERIOR"
  | "DETAIL"
  | "STRUCTURAL"
  | "MECHANICAL"
  | "ELECTRICAL"
  | "RENDER"
  | "PERMIT"
  | "CLIENT_DOC"
  | "OTHER";

export type DocumentVisibility = "CLIENT" | "CONTRACTOR" | "INTERNAL";
export type DocumentStatus = "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REVISION_REQUESTED";
export type VersionStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface DrawingPin {
  id: string;
  version_id: string;
  pin_number: number;
  page_number: number;
  x_percent: number;
  y_percent: number;
  comment: string;
  issue_type?: "RFI" | "CLASH" | "REVISION" | "NOTE";
  priority?: "LOW" | "MEDIUM" | "HIGH";
  discipline?: string;
  assigned_to?: string;
  due_date?: string | null;
  author_type: "CLIENT" | "STAFF";
  author_name: string;
  is_resolved: boolean;
  created_at: string;
}

export interface DrawingVersion {
  id: string;
  document_id: string;
  version_number: number;
  label: string;
  changelog?: string;
  change_type?: "MINOR" | "REDESIGN";
  standard_file_name?: string;
  carried_open_pins?: number;
  file_key: string;
  file_name: string;
  file_ext: string;
  mime_type: string;
  file_size: number;
  is_watermarked: boolean;
  status: VersionStatus;
  review_note: string;
  reviewed_at?: string | null;
  pins?: DrawingPin[];
  open_pins_count: number;
  created_at: string;
}

export interface DrawingDocument {
  id: string;
  project_id: string;
  step_id?: string | null;
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  revision_count: number;
  current_version_id?: string | null;
  status: DocumentStatus;
  versions: DrawingVersion[];
  open_pins_count: number;
  created_at: string;
  updated_at: string;
}

export interface GuestShareLink {
  id: string;
  project_id: string;
  document_id?: string | null;
  token: string;
  label: string;
  expires_at?: string | null;
  is_revoked: boolean;
  created_at: string;
}

export interface LobbyRules {
  show_queue: boolean;
  max_free_revisions: number;
  require_reject_reason: boolean;
  pin_annotations: boolean;
  client_doc_upload: boolean;
  otp_verification: boolean;
  auto_watermark?: boolean;
}
