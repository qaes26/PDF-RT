export type Locale = "ar" | "en";
export type ThemeMode = "light" | "dark";

export type ToolCategoryId =
  | "to-pdf"
  | "from-pdf"
  | "pdf-edit"
  | "image-tools";

export type EditorMode =
  | "none"
  | "page-grid"
  | "signature"
  | "pdf-edit"
  | "image-edit"
  | "compare";

export type ToolOptionType =
  | "select"
  | "number"
  | "range"
  | "text"
  | "password"
  | "boolean"
  | "color";

export interface BilingualText {
  ar: string;
  en: string;
}

export interface ToolOptionChoice {
  value: string;
  label: BilingualText;
}

export interface ToolOptionDef {
  key: string;
  type: ToolOptionType;
  label: BilingualText;
  description?: BilingualText;
  defaultValue: string | number | boolean;
  choices?: ToolOptionChoice[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: BilingualText;
  required?: boolean;
  showWhen?: { key: string; equals: string | boolean | number };
}

export interface ToolStep {
  title: BilingualText;
  description: BilingualText;
}

export interface ToolDefinition {
  id: string;
  slug: string;
  category: ToolCategoryId;
  secondaryCategories?: ToolCategoryId[];
  title: BilingualText;
  shortDesc: BilingualText;
  longDesc: BilingualText;
  icon: string;
  accentGradient: string;
  badgeBg: string;
  popular?: boolean;
  acceptedExtensions: string[];
  acceptMime: string;
  multiple: boolean;
  minFiles?: number;
  maxFiles?: number;
  allowTextCompose?: "html" | "txt";
  editorMode: EditorMode;
  pageSelectionMode?:
    | "reorder"
    | "select-delete"
    | "select-extract"
    | "select-rotate";
  capabilityHint?: string;
  steps: [ToolStep, ToolStep, ToolStep];
  options: ToolOptionDef[];
  defaultOptions: Record<string, unknown>;
}

export interface ToolCategoryMeta {
  id: ToolCategoryId;
  title: BilingualText;
  description: BilingualText;
  accent: string;
  icon: string;
}

/* ---------------- Backend API Payloads (matching backend/app/models/schemas.py) ---------------- */

export interface PdfPageInfo {
  page_number: number;
  width: number;
  height: number;
  rotation: number;
  thumbnail_data_url?: string | null;
  thumbnail_url?: string;
  thumbnail_base64?: string;
}

export interface PdfInspectResponse {
  filename: string;
  size_bytes: number;
  page_count: number;
  encrypted: boolean;
  needs_password: boolean;
  metadata: Record<string, unknown>;
  pages: PdfPageInfo[];
  thumbnails_rendered?: number;
}

export interface ImageInspectResponse {
  filename: string;
  size_bytes: number;
  width: number;
  height: number;
  format: string;
  mode: string;
  has_alpha: boolean;
  preview_data_url: string;
  preview_url?: string;
  preview_base64?: string;
}

export type JobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export interface OutputArtifact {
  filename: string;
  size_bytes: number;
  mime_type: string;
  download_url: string;
  page_count?: number | null;
}

export interface JobStatusResponse {
  job_id: string;
  tool_id: string;
  status: JobStatus;
  progress: number;
  message: string;
  message_ar: string;
  outputs: OutputArtifact[];
  zip_url?: string | null;
  zip_filename?: string | null;
  stats: Record<string, unknown>;
  text_preview?: string | null;
  diff_summary?: Record<string, unknown> | null;
  warnings?: string[];
  error?: string | null;
  error_ar?: string | null;
  created_at?: string;
  completed_at?: string | null;
  expires_at?: string;
}

export interface CapabilityItem {
  available: boolean;
  path?: string | null;
  version?: string | null;
  note?: string | null;
}

export interface CapabilitiesResponse {
  platform: string;
  python_version: string;
  libreoffice: CapabilityItem;
  tesseract: CapabilityItem;
  rapidocr: CapabilityItem;
  edge_headless: CapabilityItem;
  rembg: CapabilityItem;
  arabic_fonts: string[];
  tools_status: Record<string, string>;
}

export interface ToolUsageStat {
  tool_id: string;
  total_runs: number;
  completed: number;
  failed: number;
  cancelled: number;
  avg_duration_ms: number;
}

export interface RecentErrorItem {
  job_id: string;
  tool_id: string;
  error_message: string;
  created_at: string;
}

export interface AdminStatsResponse {
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  success_rate: number;
  avg_duration_ms: number;
  active_jobs_in_memory: number;
  temp_dirs_count: number;
  temp_storage_bytes: number;
  contact_messages_count: number;
  tool_usage: ToolUsageStat[];
  recent_errors: RecentErrorItem[];
}

export interface AdminCleanupResponse {
  deleted_jobs: number;
  freed_bytes: number;
  remaining_dirs: number;
  message: string;
}

export interface ContactPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export interface ContactResponse {
  status: string;
  id: number;
  message: string;
  message_ar: string;
}

export interface PdfAnnotationItem {
  id: string;
  type: "text" | "image";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  color?: string;
  imageDataUrl?: string;
}

export interface PdfCropMargins {
  left: number; // margin 0..0.4
  top: number;
  right: number;
  bottom: number;
}
