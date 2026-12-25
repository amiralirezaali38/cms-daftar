export type StampPositionType = "BOTTOM_RIGHT" | "BOTTOM_LEFT" | "BOTTOM_CENTER" | "MANUAL";
export type InspectionStatusType = "APPROVED_CONTINUE" | "REJECTED_FIX_REQUIRED";

export interface StampProfile {
  id: string;
  user_id: string;
  title: string;
  stamp_file_key: string;
  signature_file_key?: string;
  default_position: StampPositionType;
  include_date: boolean;
  include_code: boolean;
  flatten_pdf: boolean;
  is_active: boolean;
  created_at: string;
}

export interface FieldInspectionPhoto {
  id: string;
  inspection_id: string;
  file_key: string;
  caption: string;
  order_index: number;
  created_at: string;
}

export interface FieldInspection {
  id: string;
  project_id: string;
  step_id?: string | null;
  inspector_user_id: string;
  status: InspectionStatusType;
  summary: string;
  voice_file_key?: string;
  photos: FieldInspectionPhoto[];
  created_at: string;
}

export const STAMP_POS_LABELS: Record<StampPositionType, string> = {
  BOTTOM_RIGHT: "پایین راست",
  BOTTOM_LEFT: "پایین چپ",
  BOTTOM_CENTER: "پایین وسط",
  MANUAL: "انتخاب دستی",
};

/**
 * Compresses an image file on the client before upload (ideal for mobile site inspections).
 */
export async function compressImage(file: File, maxWidth = 1280, quality = 0.72): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = String(reader.result);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}
