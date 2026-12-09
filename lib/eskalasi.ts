export type Format = {
  code: string;
  label: string;
  content_kind: string;
  request_type: string;
  channel: string | null;
  unit_mode: string;
  strategy: string;
};
export type Program = {
  id: string;
  name: string;
  department_id: string;
  kind: string;
  period: string | null;
  event_date: string | null;
  recurrence?: string | null;
  is_active: boolean;
};
export type Operation = {
  id: string;
  member_id: string;
  responsibility: "content_coordinator" | "social_publisher";
  ended_at: string | null;
};
export type Publication = {
  state: string;
  planned_at: string | null;
  actual_published_at: string | null;
  posting_url: string | null;
  accepted_version_id: string | null;
};
export type PolicyIssue = { rule: string; mode: string; message: string };
export type PolicyRule = {
  mode: "off" | "warn" | "enforce";
  days?: number;
  max?: number;
  basis?: "calendar" | "working";
  anchor?: string;
  scope?: string;
  weekStartsOn?: number;
};
export type PolicyConfig = {
  timezone: string;
  workingDays: number[];
  holidays: string[];
  serviceHours: { weekday: string[]; saturday: string[] };
  rules: Record<string, PolicyRule>;
};
export const policyLabels: Record<string, string> = {
  standardLead: "Jarak pengajuan",
  liveReportLead: "Pemberitahuan Live Report",
  productionTarget: "Target hari kerja produksi",
  feedsSlideCap: "Jumlah slide termasuk cover",
  designRevisionCap: "Batas revisi desain",
  copyRevisionCap: "Batas revisi copywriting",
  revisionCutoff: "Batas waktu revisi",
  triageResponse: "Respons triage",
  weeklyContentCap: "Kuota Content per departemen/minggu",
};
export const publicationLabels: Record<string, string> = {
  not_applicable: "Tidak berlaku",
  unscheduled: "Belum dijadwalkan",
  scheduled: "Terjadwal",
  published: "Dipublikasikan · catatan manual",
  skipped: "Dilewati",
};
