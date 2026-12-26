// Domain vocabulary shared by the browser app and the Pages Functions API.
// Keep this file free of DOM and Workers APIs.

export const APP_NAME = "DCM Workspace";

export type Tone = "slate" | "amber" | "cobalt" | "teal" | "mint" | "coral" | "gray";

export const STATUSES = [
  "submitted",
  "needs_brief",
  "in_progress",
  "in_review",
  "ready",
  "done",
  "rejected",
  "cancelled",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_INFO: Record<
  Status,
  { label: string; short: string; tone: Tone; final: boolean; hint: string }
> = {
  submitted: {
    label: "Menunggu cek brief",
    short: "Baru",
    tone: "slate",
    final: false,
    hint: "PIC konten DCM sedang membaca brief kamu.",
  },
  needs_brief: {
    label: "Brief perlu dilengkapi",
    short: "Perbaiki brief",
    tone: "amber",
    final: false,
    hint: "Lengkapi brief sesuai catatan PIC, lalu kirim ulang.",
  },
  in_progress: {
    label: "Sedang didesain",
    short: "Didesain",
    tone: "cobalt",
    final: false,
    hint: "Desainer DCM sedang mengerjakan request ini.",
  },
  in_review: {
    label: "Menunggu review",
    short: "Review",
    tone: "teal",
    final: false,
    hint: "Desain sudah jadi. Setujui atau minta revisi.",
  },
  ready: {
    label: "Siap tayang",
    short: "Siap tayang",
    tone: "mint",
    final: false,
    hint: "Desain disetujui. Tim sosmed mengunggah sesuai jadwal.",
  },
  done: {
    label: "Selesai",
    short: "Selesai",
    tone: "mint",
    final: true,
    hint: "Request ini sudah selesai.",
  },
  rejected: {
    label: "Ditolak",
    short: "Ditolak",
    tone: "coral",
    final: true,
    hint: "Request ini ditolak. Baca catatan PIC di riwayat.",
  },
  cancelled: {
    label: "Dibatalkan",
    short: "Batal",
    tone: "gray",
    final: true,
    hint: "Request ini dibatalkan.",
  },
};

export const OPEN_STATUSES: Status[] = ["submitted", "needs_brief", "in_progress", "in_review", "ready"];

export type Kind = "content" | "non_content";
export const KIND_LABEL: Record<Kind, string> = {
  content: "Konten media sosial",
  non_content: "Non-konten",
};

export type Service = "design" | "upload_only";
export const SERVICE_LABEL: Record<Service, string> = {
  design: "Desain dan unggah",
  upload_only: "Unggah saja",
};

export type UnitName = "slide" | "frame" | "scene" | "item";
export const UNIT_LABEL: Record<UnitName, string> = {
  slide: "Slide",
  frame: "Frame",
  scene: "Scene",
  item: "Bagian",
};

export interface FormatInfo {
  code: string;
  label: string;
  kind: Kind;
  unit: UnitName;
  /** Maximum number of slides/frames the brief editor allows. */
  maxUnits: number;
  /** Labels used in the Content Matrix spreadsheet (for import). */
  legacy: string[];
  liveReport?: boolean;
}

export const FORMATS: FormatInfo[] = [
  { code: "ig_feed", label: "Feed carousel", kind: "content", unit: "slide", maxUnits: 20, legacy: ["[IG] Feed - Carousel", "Carousel Feed", "Feeds", "Feed"] },
  { code: "ig_single", label: "Single feed", kind: "content", unit: "slide", maxUnits: 1, legacy: ["[IG] Single Feed", "Single Feed"] },
  { code: "ig_story", label: "Story", kind: "content", unit: "frame", maxUnits: 15, legacy: ["[IG] Story", "Story"] },
  { code: "ig_reels", label: "Reels", kind: "content", unit: "scene", maxUnits: 15, legacy: ["[IG] Reels", "Reels"] },
  { code: "tiktok", label: "TikTok", kind: "content", unit: "scene", maxUnits: 15, legacy: ["Tiktok", "TikTok"] },
  { code: "live_report", label: "Live report", kind: "content", unit: "frame", maxUnits: 15, legacy: ["Live Report"], liveReport: true },
  { code: "poster", label: "Poster", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["Poster", "Cue Card/Poster"] },
  { code: "banner", label: "Banner", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["Banner"] },
  { code: "certificate", label: "Sertifikat", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["Sertifikat"] },
  { code: "vbg", label: "Virtual background", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["VBG"] },
  { code: "live_template", label: "Template live report", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["Template Live Report"] },
  { code: "vertical_video", label: "Video vertikal", kind: "non_content", unit: "scene", maxUnits: 15, legacy: ["Video Vertikal", "Video Vertical"] },
  { code: "logo", label: "Logo", kind: "non_content", unit: "item", maxUnits: 5, legacy: ["Logo"] },
  { code: "other", label: "Lainnya", kind: "non_content", unit: "item", maxUnits: 10, legacy: ["Etc (Detailin di Content Brief)", "Others", "Etc"] },
];

export const FORMAT_BY_CODE: Record<string, FormatInfo> = Object.fromEntries(FORMATS.map((f) => [f.code, f]));

/** Only a guard against typos, such as a phone number typed as the count. */
export const MAX_COUNT = 10_000;

/**
 * How many slides, scenes or items a request is for. Slides and scenes are the parts written in
 * the brief. Items are copies to make (104 ID cards), which one written part can describe.
 */
export function unitCount(format: string, written: number, given: number | null): number | null {
  if (format === "ig_single") return 1;
  if (FORMAT_BY_CODE[format]?.unit === "item") return Math.max(written, given ?? 0) || null;
  return written || given || null;
}

/** "7 slide", "104 item". */
export function countLabel(format: string, count: number): string {
  const unit = FORMAT_BY_CODE[format]?.unit ?? "slide";
  return `${count.toLocaleString("id-ID")} ${unit === "item" ? "item" : UNIT_LABEL[unit].toLowerCase()}`;
}

export function formatLabel(code: string): string {
  return FORMAT_BY_CODE[code]?.label ?? (code || "Format belum dipilih");
}

export type TeamRole = "pic" | "design" | "social";
export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  pic: "PIC konten",
  design: "Desainer",
  social: "Sosmed",
};

export type Role = "admin" | "requester";
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin DCM",
  requester: "PJ",
};

export interface DepartmentSeed {
  id: string;
  name: string;
  aliases: string[];
}

// Departments listed in the Content Matrix validations. Admins can rename or add more in Settings.
export const DEFAULT_DEPARTMENTS: DepartmentSeed[] = [
  { id: "inti", name: "Inti", aliases: [] },
  { id: "dewas", name: "Dewan Pengawas", aliases: ["Dewas"] },
  { id: "exconn", name: "Exconn", aliases: ["External", "Humas"] },
  { id: "risdik", name: "Risdik", aliases: [] },
  { id: "ekraf", name: "Ekraf", aliases: ["Entrepreneur", "Ekonomi Kreatif"] },
  { id: "internal", name: "Internal", aliases: [] },
  { id: "dcm", name: "DCM", aliases: ["Medkre", "Media Kreatif"] },
];

export const DEFAULT_ORG = {
  name: "GenBI Telkom University",
  cabinet: "Eskalasi",
  waGroupUrl: "",
  sheetUrl: "",
  briefTemplateUrl: "",
};
export type OrgSettings = typeof DEFAULT_ORG;
