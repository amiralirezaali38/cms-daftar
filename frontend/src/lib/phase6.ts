export interface PortfolioProject {
  id: string;
  project_id?: string | null;
  title: string;
  category: "RESIDENTIAL" | "COMMERCIAL" | "VILLA" | "RENOVATION" | "OTHER";
  area_sqm: number;
  floors: number;
  city_district: string;
  year_label: string;
  cover_file_key?: string;
  gallery_json?: { pdf_url?: string; cover_url?: string };
  summary: string;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  created_at?: string;
}

export interface ConsultationLead {
  id: string;
  full_name: string;
  phone: string;
  usage_type: string;
  area_sqm: number;
  city_district: string;
  message: string;
  status: "NEW" | "CONTACTED" | "CONVERTED" | "CLOSED";
  created_at: string;
}

export interface LicenseStatus {
  valid: boolean;
  mode: "DEV_BYPASS" | "ONLINE" | "OFFLINE";
  status: string;
  plan: string;
  license_key: string;
  expires_at?: string | null;
  offline_grace_ok: boolean;
}

export const PORTFOLIO_CATEGORY_LABELS: Record<string, string> = {
  RESIDENTIAL: "مسکونی",
  COMMERCIAL: "تجاری",
  VILLA: "ویلایی",
  RENOVATION: "بازسازی",
  OTHER: "سایر",
};
