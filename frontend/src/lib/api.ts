import type { SystemSettings } from "./settings";
import type {
  DrawingDocument,
  DrawingPin,
  DrawingVersion,
  GuestShareLink,
  LobbyRules,
} from "./phase3-types";
import type { FieldInspection, FieldInspectionPhoto, StampProfile } from "./phase4";
import type {
  DraftApprovalItem,
  PartnerAssignment,
  PartnerEngineer,
  PartnerSpecialty,
  SmsLog,
  SmsTemplate,
  VoiceNote,
} from "./phase5";
import type { ConsultationLead, LicenseStatus, PortfolioProject } from "./phase6";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/$/, "");

export type OwnerRole = "OFFICE" | "CLIENT" | "ORG" | "PARTNER";
export type ProjectStatus =
  | "ACTIVE"
  | "WAITING_CLIENT"
  | "WAITING_ORG"
  | "WAITING_PARTNER"
  | "ON_HOLD"
  | "COMPLETED"
  | "ARCHIVED";
export type ProjectPriority = "NORMAL" | "VIP";
export type StepStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "WAITING_CLIENT"
  | "WAITING_ORG"
  | "WAITING_PARTNER"
  | "COMPLETED"
  | "SKIPPED";
export type CalendarEventType = "VISIT" | "DEADLINE" | "ORG_REVIEW" | "MEETING";

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  phone?: string;
  role: "OWNER" | "TECH_PARTNER" | "SECRETARY" | "INTERN";
  license_no?: string;
  created_at?: string;
}

export interface SetupStatusResponse {
  is_initialized: boolean;
  license_bypass: boolean;
}

export interface UploadResponse {
  key: string;
  url: string;
  driver: string;
}

export interface WorkflowTemplateStep {
  id?: string;
  template_id?: string;
  title: string;
  description?: string;
  order_index: number;
  weight_percent: number;
  estimated_days: number;
  is_parallel: boolean;
  default_owner_role: OwnerRole;
  requires_client_approval: boolean;
  requires_file: boolean;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  slug: string;
  description: string;
  is_system: boolean;
  is_active: boolean;
  steps: WorkflowTemplateStep[];
  created_at: string;
  updated_at: string;
}

export interface ProjectStep {
  id: string;
  project_id: string;
  title: string;
  description: string;
  order_index: number;
  weight_percent: number;
  estimated_days: number;
  is_parallel: boolean;
  status: StepStatus;
  ball_in_court: OwnerRole;
  requires_client_approval: boolean;
  requires_file: boolean;
  due_date?: string | null;
  completed_at?: string | null;
  note: string;
  internal_note: string;
}

export interface Project {
  id: string;
  code: string;
  title: string;
  client_name: string;
  client_national_id: string;
  client_phone: string;
  address: string;
  area_sqm: number;
  floors: number;
  usage_type: string;
  template_id?: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  manual_order: number;
  progress_percent: number;
  ball_in_court: OwnerRole;
  due_date?: string | null;
  access_token: string;
  queue_rank?: number;
  steps?: ProjectStep[];
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_projects: number;
  active: number;
  waiting_client: number;
  waiting_org: number;
  waiting_partner: number;
  vip: number;
  queue_mode: string;
  top_queue: Project[];
  today_events?: CalendarEvent[];
}

export interface CalendarEvent {
  id: string;
  project_id?: string | null;
  title: string;
  event_type: CalendarEventType;
  event_date: string;
  start_time: string;
  end_time: string;
  notes: string;
  project?: Project;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.error || "خطا در ارتباط با سرور", res.status);
  }
  return data as T;
}

export const api = {
  // Phase 1
  getSetupStatus: () => request<SetupStatusResponse>("/api/v1/setup/status"),

  initializeSystem: (payload: {
    office_name: string;
    owner_name: string;
    license_no: string;
    logo_url: string;
    username: string;
    password: string;
    phone: string;
    license_key: string;
    license_dev_bypass: boolean;
    settings: Partial<SystemSettings>;
  }) =>
    request<{ message: string; is_initialized: boolean; owner: UserProfile }>(
      "/api/v1/setup/initialize",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  uploadFile: async (file: File, folder: "branding" | "stamps"): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    return request<UploadResponse>("/api/v1/storage/upload", {
      method: "POST",
      body: formData,
    });
  },

  login: (username: string, password: string) =>
    request<{ token: string; user: UserProfile }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  forgotPassword: (identifier: string) =>
    request<{ ok: boolean; message: string; dev_code?: string }>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ identifier }),
    }),

  resetPassword: (payload: { identifier: string; code: string; new_password: string }) =>
    request<{ ok: boolean; message: string }>("/api/v1/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
    }),

  me: () => request<{ user: UserProfile }>("/api/v1/auth/me"),

  getSettings: () => request<{ settings: SystemSettings }>("/api/v1/settings"),

  updateSettings: (settings: Partial<SystemSettings>) =>
    request<{ settings: SystemSettings }>("/api/v1/settings", {
      method: "PUT",
      body: JSON.stringify({ settings }),
    }),

  resolveMediaUrl: (url: string) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    return `${API_BASE}${url}`;
  },

  // Phase 2: Templates
  getTemplates: () => request<{ templates: WorkflowTemplate[] }>("/api/v1/templates"),
  getTemplate: (id: string) => request<{ template: WorkflowTemplate }>(`/api/v1/templates/${id}`),
  createTemplate: (payload: {
    name: string;
    description: string;
    is_active: boolean;
    steps: WorkflowTemplateStep[];
  }) =>
    request<{ template: WorkflowTemplate }>("/api/v1/templates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTemplate: (
    id: string,
    payload: {
      name: string;
      description: string;
      is_active: boolean;
      steps: WorkflowTemplateStep[];
    }
  ) =>
    request<{ template: WorkflowTemplate }>(`/api/v1/templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTemplate: (id: string) =>
    request<{ message: string }>(`/api/v1/templates/${id}`, { method: "DELETE" }),
  saveProjectAsTemplate: (projectId: string, name: string, description = "") =>
    request<{ template: WorkflowTemplate }>(`/api/v1/projects/${projectId}/save-as-template`, {
      method: "POST",
      body: JSON.stringify({ name, description }),
    }),

  // Phase 2: Projects & Queue
  getProjects: (params?: {
    status?: string;
    priority?: string;
    ball_in_court?: string;
    q?: string;
    mode?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.priority) sp.set("priority", params.priority);
    if (params?.ball_in_court) sp.set("ball_in_court", params.ball_in_court);
    if (params?.q) sp.set("q", params.q);
    if (params?.mode) sp.set("mode", params.mode);
    const qs = sp.toString();
    return request<{ projects: Project[]; queue_mode: string }>(
      `/api/v1/projects${qs ? `?${qs}` : ""}`
    );
  },
  getProject: (id: string) => request<{ project: Project }>(`/api/v1/projects/${id}`),
  createProject: (payload: {
    title: string;
    client_name: string;
    client_national_id: string;
    client_phone: string;
    address: string;
    area_sqm: number;
    floors: number;
    usage_type: string;
    template_id?: string;
    priority: ProjectPriority;
    due_date?: string;
  }) =>
    request<{ project: Project }>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, payload: Partial<Project>) =>
    request<{ project: Project }>(`/api/v1/projects/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateProjectPriority: (id: string, priority: ProjectPriority) =>
    request<{ message: string; priority: ProjectPriority }>(`/api/v1/projects/${id}/priority`, {
      method: "PATCH",
      body: JSON.stringify({ priority }),
    }),
  reorderProjects: (ordered_ids: string[]) =>
    request<{ message: string }>("/api/v1/projects/reorder", {
      method: "PATCH",
      body: JSON.stringify({ ordered_ids }),
    }),
  updateProjectStep: (
    projectId: string,
    stepId: string,
    payload: {
      status?: StepStatus;
      ball_in_court?: OwnerRole;
      note?: string;
      internal_note?: string;
    }
  ) =>
    request<{ project: Project; step: ProjectStep }>(
      `/api/v1/projects/${projectId}/steps/${stepId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),
  addProjectStep: (
    projectId: string,
    payload: {
      title: string;
      description?: string;
      weight_percent: number;
      estimated_days: number;
      is_parallel?: boolean;
      ball_in_court: OwnerRole;
    }
  ) =>
    request<{ project: Project; step: ProjectStep }>(`/api/v1/projects/${projectId}/steps`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Phase 2: Dashboard & Calendar
  getDashboardStats: () => request<DashboardStats>("/api/v1/dashboard/stats"),
  getNotifications: () =>
    request<{
      notifications: Array<{
        id: string;
        type: "PARTNER_SUBMITTED" | "CLIENT_APPROVED" | "CLIENT_REVISION" | "DRAFT_PENDING";
        title: string;
        message: string;
        project_id: string;
        href: string;
        created_at: string;
      }>;
    }>("/api/v1/notifications"),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
      method: "POST",
    }),
  getCalendarEvents: (from?: string, to?: string) => {
    const sp = new URLSearchParams();
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    const qs = sp.toString();
    return request<{
      events: CalendarEvent[];
      conflict_days: string[];
      day_counts: Record<string, number>;
    }>(`/api/v1/calendar/events${qs ? `?${qs}` : ""}`);
  },
  createCalendarEvent: (payload: {
    project_id?: string;
    title: string;
    event_type: CalendarEventType;
    event_date: string;
    start_time?: string;
    end_time?: string;
    notes?: string;
  }) =>
    request<{ event: CalendarEvent; conflict_warning: boolean; same_day_count: number }>(
      "/api/v1/calendar/events",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  deleteCalendarEvent: (id: string) =>
    request<{ message: string }>(`/api/v1/calendar/events/${id}`, { method: "DELETE" }),

  // Phase 3: Documents, Versions, Pins, Share Links, QR
  getVersionFileUrl: (
    versionId: string,
    opts?: { download?: boolean; guestToken?: string; partnerToken?: string }
  ) => {
    const sp = new URLSearchParams();
    if (opts?.download) sp.set("download", "1");
    if (opts?.guestToken) sp.set("guest_token", opts.guestToken);
    if (opts?.partnerToken) sp.set("partner_token", opts.partnerToken);
    const qs = sp.toString();
    return `${API_BASE}/api/v1/versions/${versionId}/file${qs ? `?${qs}` : ""}`;
  },
  getProjectDocuments: (projectId: string) =>
    request<{ documents: DrawingDocument[]; max_free_revisions: number }>(
      `/api/v1/projects/${projectId}/documents`
    ),
  uploadDocument: (projectId: string, formData: FormData) =>
    request<{ document: DrawingDocument }>(`/api/v1/projects/${projectId}/documents`, {
      method: "POST",
      body: formData,
    }),
  uploadDocumentVersion: (docId: string, formData: FormData) =>
    request<{ version: DrawingVersion; document: DrawingDocument }>(
      `/api/v1/documents/${docId}/versions`,
      {
        method: "POST",
        body: formData,
      }
    ),
  reviewClientKYC: (docId: string, action: "APPROVE" | "REJECT") =>
    request<{ message: string; status?: string; deleted?: boolean }>(
      `/api/v1/documents/${docId}/review-kyc`,
      {
        method: "POST",
        body: JSON.stringify({ action }),
      }
    ),
  unlockProjectSteps: (projectId: string, code: string) =>
    request<{ unlocked: boolean; until: string; seconds_remain: number; message: string }>(
      `/api/v1/projects/${projectId}/unlock-steps`,
      {
        method: "POST",
        body: JSON.stringify({ code }),
      }
    ),
  getVersionPins: (versionId: string) =>
    request<{ pins: DrawingPin[] }>(`/api/v1/versions/${versionId}/pins`),
  createVersionPin: (
    versionId: string,
    payload: { x_percent: number; y_percent: number; comment: string; page_number?: number }
  ) =>
    request<{ pin: DrawingPin }>(`/api/v1/versions/${versionId}/pins`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resolvePin: (pinId: string) =>
    request<{ message: string }>(`/api/v1/pins/${pinId}/resolve`, { method: "PATCH" }),
  getShareLinks: (projectId: string) =>
    request<{ links: GuestShareLink[] }>(`/api/v1/projects/${projectId}/share-links`),
  createShareLink: (
    projectId: string,
    payload: { document_id?: string; label: string; expire_hours: number }
  ) =>
    request<{ link: GuestShareLink }>(`/api/v1/projects/${projectId}/share-links`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeShareLink: (linkId: string) =>
    request<{ message: string }>(`/api/v1/share-links/${linkId}/revoke`, { method: "PATCH" }),
  getProjectQRCode: (projectId: string) =>
    request<{ access_token: string; lobby_url: string; project_code: string; project_name: string }>(
      `/api/v1/projects/${projectId}/qrcode`
    ),

  // Phase 3: Client Lobby
  lobbyAuth: (payload: { token?: string; national_id?: string; phone?: string }) =>
    request<{ token: string; project: { id: string; code: string; title: string; client_name: string } }>(
      "/api/v1/lobby/auth",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  lobbyRequestOTP: () =>
    request<{ message: string; expires_at: string; dev_code?: string }>("/api/v1/lobby/otp/request", {
      method: "POST",
    }),
  lobbyVerifyOTP: (code: string) =>
    request<{ verified: boolean; message: string }>("/api/v1/lobby/otp/verify", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  lobbyGetProject: () =>
    request<{
      office_name: string;
      project: Project;
      queue_rank: number;
      documents: DrawingDocument[];
      rules: LobbyRules;
    }>("/api/v1/lobby/project"),
  lobbyReviewDocument: (docId: string, action: "APPROVED" | "REVISION_REQUESTED", reason: string) =>
    request<{ message: string; status: string; exceeded_free: boolean }>(
      `/api/v1/lobby/documents/${docId}/review`,
      { method: "POST", body: JSON.stringify({ action, reason }) }
    ),
  lobbyCreatePin: (
    versionId: string,
    payload: { x_percent: number; y_percent: number; comment: string; page_number?: number }
  ) =>
    request<{ pin: DrawingPin }>(`/api/v1/lobby/versions/${versionId}/pins`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  lobbyUploadClientDoc: (formData: FormData) =>
    request<{ document: DrawingDocument }>("/api/v1/lobby/upload-client-doc", {
      method: "POST",
      body: formData,
    }),

  // Phase 3: Guest Share Link
  getGuestShare: (token: string) =>
    request<{
      label: string;
      expires_at?: string | null;
      project: { code: string; title: string; usage_type: string };
      documents: DrawingDocument[];
    }>(`/api/v1/guest/${token}`),

  // Phase 4: Digital Stamps, Field Inspections & Legal PDF Report
  getStamps: () => request<{ stamps: StampProfile[] }>("/api/v1/stamps"),
  createStamp: (formData: FormData) =>
    request<{ stamp: StampProfile }>("/api/v1/stamps", {
      method: "POST",
      body: formData,
    }),
  applyStampToVersion: (
    versionId: string,
    payload: { stamp_profile_id?: string; position: string; pages: string; flatten?: boolean }
  ) =>
    request<{ message: string; version: DrawingVersion; pdfcpu_applied: boolean }>(
      `/api/v1/versions/${versionId}/stamp`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  getProjectInspections: (projectId: string) =>
    request<{ inspections: FieldInspection[] }>(`/api/v1/projects/${projectId}/inspections`),
  createInspection: (projectId: string, formData: FormData) =>
    request<{ inspection: FieldInspection }>(`/api/v1/projects/${projectId}/inspections`, {
      method: "POST",
      body: formData,
    }),
  uploadInspectionFixPhoto: (inspectionId: string, formData: FormData) =>
    request<{ photo: FieldInspectionPhoto }>(`/api/v1/inspections/${inspectionId}/fix-photo`, {
      method: "POST",
      body: formData,
    }),
  getProjectReportPdfUrl: (projectId: string) => `${API_BASE}/api/v1/projects/${projectId}/report.pdf`,

  // Phase 5: Team, Drafts, Partners, Voice Notes & SMS
  getTeamUsers: () => request<{ users: UserProfile[] }>("/api/v1/team/users"),
  createTeamUser: (payload: {
    name: string;
    username: string;
    phone: string;
    password: string;
    role: "TECH_PARTNER" | "SECRETARY" | "INTERN";
    license_no?: string;
  }) =>
    request<{ user: UserProfile }>("/api/v1/team/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTeamUserRole: (id: string, role: string) =>
    request<{ message: string }>(`/api/v1/team/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  updateTeamUser: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      license_no?: string;
      role?: "TECH_PARTNER" | "SECRETARY" | "INTERN";
      password?: string;
    }
  ) =>
    request<{ user: UserProfile; message: string }>(`/api/v1/team/users/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTeamUser: (id: string) =>
    request<{ message: string }>(`/api/v1/team/users/${id}`, { method: "DELETE" }),

  getDrafts: () => request<{ drafts: DraftApprovalItem[] }>("/api/v1/drafts"),
  approveDraft: (id: string) =>
    request<{ message: string }>(`/api/v1/drafts/${id}/approve`, { method: "POST" }),
  rejectDraft: (id: string, note: string) =>
    request<{ message: string }>(`/api/v1/drafts/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  getPartners: () => request<{ partners: PartnerEngineer[] }>("/api/v1/partners"),
  createPartner: (payload: {
    name: string;
    phone: string;
    specialty: PartnerSpecialty;
    license_no?: string;
    notes?: string;
  }) =>
    request<{ partner: PartnerEngineer }>("/api/v1/partners", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deletePartner: (id: string) =>
    request<{ message: string }>(`/api/v1/partners/${id}`, { method: "DELETE" }),
  getProjectAssignments: (projectId: string) =>
    request<{ assignments: PartnerAssignment[] }>(`/api/v1/projects/${projectId}/assignments`),
  createAssignment: (
    projectId: string,
    payload: { partner_id: string; due_date?: string; manager_note?: string }
  ) =>
    request<{ assignment: PartnerAssignment }>(`/api/v1/projects/${projectId}/assignments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reviewAssignment: (
    id: string,
    action: "APPROVED" | "REVISION_REQUESTED",
    manager_note: string,
    qa_checked = false
  ) =>
    request<{ assignment: PartnerAssignment }>(`/api/v1/assignments/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ action, manager_note, qa_checked }),
    }),
  getPartnerOutputUrl: (assignmentId: string, download = false) =>
    `${API_BASE}/api/v1/assignments/${assignmentId}/output${download ? "?download=1" : ""}`,

  getPartnerLobby: (token: string) =>
    request<{
      assignment: {
        id: string;
        status: string;
        due_date?: string | null;
        manager_note?: string;
        partner_note?: string;
        output_file_name?: string;
      };
      partner_name: string;
      specialty: PartnerSpecialty;
      base_files?: Array<{
        version_id: string;
        title: string;
        file_name: string;
        file_ext: string;
        version_number: number;
      }>;
      project: { code: string; title: string; usage_type: string };
    }>(`/api/v1/partner-lobby/${token}`),
  uploadPartnerOutput: (token: string, formData: FormData) =>
    request<{ message: string; status: string }>(`/api/v1/partner-lobby/${token}/upload`, {
      method: "POST",
      body: formData,
    }),
  requestPartnerOTP: (token: string, phone: string) =>
    request<{ message: string; expires_at: string; dev_code?: string }>(
      `/api/v1/partner-lobby/${token}/otp/request`,
      { method: "POST", body: JSON.stringify({ phone }) }
    ),
  verifyPartnerOTP: (token: string, phone: string, code: string) =>
    request<{ verified: boolean; message: string }>(
      `/api/v1/partner-lobby/${token}/otp/verify`,
      { method: "POST", body: JSON.stringify({ phone, code }) }
    ),

  getVoiceNotes: (projectId: string) =>
    request<{ voice_notes: VoiceNote[] }>(`/api/v1/projects/${projectId}/voice-notes`),
  createVoiceNote: (projectId: string, formData: FormData) =>
    request<{ voice_note: VoiceNote }>(`/api/v1/projects/${projectId}/voice-notes`, {
      method: "POST",
      body: formData,
    }),

  getSmsTemplates: () => request<{ templates: SmsTemplate[] }>("/api/v1/sms/templates"),
  updateSmsTemplate: (id: string, payload: Partial<SmsTemplate>) =>
    request<{ template: SmsTemplate }>(`/api/v1/sms/templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getSmsLogs: () => request<{ logs: SmsLog[] }>("/api/v1/sms/logs"),
  runAutoNudge: () =>
    request<{ checked_days: number; stale_projects: number; reminders_sent: number }>(
      "/api/v1/sms/nudge/run",
      { method: "POST" }
    ),

  // Phase 6: Public Portfolio, Leads, License & Tour Onboarding
  getPublicPortfolio: (params?: { category?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.category) sp.set("category", params.category);
    if (params?.q) sp.set("q", params.q);
    const qs = sp.toString();
    return request<{
      enabled: boolean;
      office: { name: string; license_no: string; logo_url: string };
      projects: PortfolioProject[];
    }>(`/api/v1/public/portfolio${qs ? `?${qs}` : ""}`);
  },
  submitConsultation: (payload: {
    full_name: string;
    phone: string;
    usage_type: string;
    area_sqm: number;
    city_district: string;
    message: string;
  }) =>
    request<{ message: string; lead: ConsultationLead }>("/api/v1/public/consultation", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminGetPortfolio: () => request<{ projects: PortfolioProject[] }>("/api/v1/admin/portfolio"),
  adminCreatePortfolio: (payload: Partial<PortfolioProject>) =>
    request<{ project: PortfolioProject }>("/api/v1/admin/portfolio", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUploadPortfolioAsset: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<UploadResponse>("/api/v1/admin/portfolio/upload", {
      method: "POST",
      body: fd,
    });
  },
  adminDeletePortfolio: (id: string) =>
    request<{ message: string }>(`/api/v1/admin/portfolio/${id}`, { method: "DELETE" }),
  adminGetLeads: () => request<{ leads: ConsultationLead[] }>("/api/v1/admin/leads"),
  adminUpdateLeadStatus: (id: string, status: string) =>
    request<{ message: string; status: string }>(`/api/v1/admin/leads/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  getLicenseStatus: () => request<LicenseStatus>("/api/v1/license/status"),
  activateLicense: (license_key: string, domain: string) =>
    request<{ message: string; status: LicenseStatus }>("/api/v1/license/activate", {
      method: "POST",
      body: JSON.stringify({ license_key, domain }),
    }),
  saveTourStatus: (completed: boolean, tour_version = "1.0") =>
    request<{ ok: boolean }>("/api/v1/onboarding/tour", {
      method: "PATCH",
      body: JSON.stringify({ completed, tour_version }),
    }),

  // Partner Reopen & Finance (Contracts / Installments)
  reopenAssignment: (assignmentId: string, manager_note: string) =>
    request<{ message: string }>(`/api/v1/assignments/${assignmentId}/reopen`, {
      method: "POST",
      body: JSON.stringify({ manager_note }),
    }),
  getProjectFinance: (projectId: string) =>
    request<FinanceSummary>(`/api/v1/projects/${projectId}/finance`),
  upsertProjectContract: (
    projectId: string,
    payload: { total_amount: number; currency?: string; signed_at?: string; notes?: string }
  ) =>
    request<FinanceSummary>(`/api/v1/projects/${projectId}/finance/contract`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  createProjectPayment: (
    projectId: string,
    payload: { title: string; amount: number; entry_type?: "INCOME" | "EXPENSE"; due_date?: string; status?: string; receipt_note?: string }
  ) =>
    request<FinanceSummary>(`/api/v1/projects/${projectId}/finance/payments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProjectPayment: (paymentId: string, payload: { status?: string; receipt_note?: string }) =>
    request<FinanceSummary>(`/api/v1/finance/payments/${paymentId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProjectPayment: (paymentId: string) =>
    request<FinanceSummary>(`/api/v1/finance/payments/${paymentId}`, {
      method: "DELETE",
    }),

  // Independent Messenger Add-ons (Telegram, Eitaa, WhatsApp)
  sendToMessenger: (payload: {
    project_id: string;
    version_id?: string;
    channel: "TELEGRAM" | "EITAA" | "WHATSAPP";
    chat_id?: string;
    message?: string;
  }) =>
    request<{ ok: boolean; message: string }>("/api/v1/messengers/send", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  testMessenger: (channel: "TELEGRAM" | "EITAA" | "WHATSAPP") =>
    request<{ ok: boolean; message: string }>("/api/v1/messengers/test", {
      method: "POST",
      body: JSON.stringify({ channel }),
    }),
  getProjectMessengers: (projectId: string) =>
    request<ProjectMessengerPrefs>(`/api/v1/projects/${projectId}/messengers`),
  updateProjectMessengers: (projectId: string, prefs: ProjectMessengerPrefs) =>
    request<ProjectMessengerPrefs>(`/api/v1/projects/${projectId}/messengers`, {
      method: "PUT",
      body: JSON.stringify(prefs),
    }),
  getAllProjectMessengers: () =>
    request<{ defaults: ProjectMessengerPrefs; projects: Record<string, ProjectMessengerPrefs> }>(
      "/api/v1/projects/messengers/all"
    ),
};

export interface ProjectMessengerPrefs {
  telegram: boolean;
  eitaa: boolean;
  whatsapp: boolean;
}

export interface ProjectContract {
  id: string;
  project_id: string;
  total_amount: number;
  currency: string;
  signed_at?: string | null;
  notes: string;
}

export interface ProjectPayment {
  id: string;
  project_id: string;
  title: string;
  amount: number;
  entry_type?: "INCOME" | "EXPENSE";
  due_date?: string | null;
  paid_at?: string | null;
  status: "PENDING" | "PAID" | "OVERDUE";
  receipt_note: string;
}

export interface FinanceSummary {
  contract: ProjectContract | null;
  payments: ProjectPayment[];
  total_amount: number;
  total_paid: number;
  total_pending: number;
  total_expenses?: number;
  net_profit?: number;
  remaining: number;
  currency: string;
}
