// Tracker Proker: DCM's own task list per work programme (proker), for admins only.
// It lives apart from design requests: its own tabs, its own routes, its own Query keys. The
// requests in the queue also show here as tasks (`requestTasks`), worked out on every read and
// never stored, so they follow the queue by themselves. Nothing here changes a request, and the
// Content Matrix sync never sees these tabs.
// Shared by the browser and the Worker, so no DOM and no Node APIs.

import { z } from "zod";
import type { Status, Tone } from "./constants";
import { isDate, wibDateOf } from "./dates";
import { optionalUrl } from "./schemas";
import type { Department, RequestItem } from "./types";
import { designersOf } from "./workflow";

// ---------------------------------------------------------------------------
// Vocabulary

/** The four statuses of the source tracker. Overdue is worked out from the deadline, never stored. */
export const PROKER_STATUSES = ["todo", "in_progress", "revisi", "done"] as const;
export type ProkerStatus = (typeof PROKER_STATUSES)[number];

export const PROKER_STATUS_INFO: Record<ProkerStatus, { label: string; tone: Tone }> = {
  todo: { label: "To Do", tone: "slate" },
  in_progress: { label: "In Progress", tone: "cobalt" },
  revisi: { label: "Revisi", tone: "amber" },
  done: { label: "Done", tone: "mint" },
};

/** DCM's own teams. BPH (chair, vice chair, secretary-treasurer) is not a production team. */
export const DCM_DIVISIONS = ["social_media", "cdm", "creative", "bph"] as const;
export type DcmDivision = (typeof DCM_DIVISIONS)[number];

export const DCM_DIVISION_LABEL: Record<DcmDivision, string> = {
  social_media: "Social Media",
  cdm: "Content & Data Management",
  creative: "Creative Design",
  bph: "BPH",
};

/** The three teams the source summary always lists, in its order. */
export const PRODUCTION_DIVISIONS: DcmDivision[] = ["social_media", "cdm", "creative"];

/** Where a task lands when its PIC 1 has no DCM division yet. */
export const UNMAPPED = "unmapped" as const;
export const UNMAPPED_LABEL = "Belum dipetakan";

/** Programme categories of the source workbook. Written once into an empty tab, never again. */
export const DEFAULT_PROKER_CATEGORIES = ["Inti", "Entre", "Risdik", "Dewas", "Eksternal", "Internal"];

export const DRIVE_GROUPS = ["utama", "umum", "divisi", "proker", "lain"] as const;
export type DriveGroup = (typeof DRIVE_GROUPS)[number];
export const DRIVE_GROUP_LABEL: Record<DriveGroup, string> = {
  utama: "Folder utama",
  umum: "Folder umum tim socmed",
  divisi: "Folder per divisi DCM",
  proker: "Folder per proker",
  lain: "Lainnya",
};

// ---------------------------------------------------------------------------
// Records (one row each in their own tab)

export interface ProkerTask {
  id: string;
  categoryId: string;
  title: string;
  pic1Id: string;
  pic2Id: string;
  pic3Id: string;
  /** YYYY-MM-DD, WIB. Empty when not set. */
  startDate: string;
  deadline: string;
  /** Set only while the status is Done. See `applyCompletion`. */
  completedDate: string;
  status: ProkerStatus;
  evidenceUrl: string;
  notes: string;
  /** Stable key of a row brought in by the workbook import, so a second import skips it. */
  importKey: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  /** Set when archived. Archived tasks leave the list and the summary but stay in the sheet. */
  archivedAt: string;
  version: number;
  /** Set on a task that mirrors a request in the queue. It opens the request, never an editor. */
  requestId?: string;
  requestCode?: string;
  /** Every PIC of a request with more than the three a tracker task holds. */
  allPicIds?: string[];
  /** The PIC names to show when they come from the request (a designer may have no account). */
  picLabel?: string;
  /** The proker name to show when no tracker category matches the request's division. */
  categoryLabel?: string;
}

/** Whether a task mirrors a request from the queue. */
export function fromQueue(task: Pick<ProkerTask, "requestId">): boolean {
  return !!task.requestId;
}

export interface ProkerCategory {
  id: string;
  label: string;
  sort: number;
  active: boolean;
}

/** A DCM admin's team, for the division summary. `id` is the user id. */
export interface ProkerMember {
  id: string;
  division: DcmDivision;
  updatedAt: string;
  updatedBy: string;
}

export interface ProkerDriveEntry {
  id: string;
  group: DriveGroup;
  label: string;
  usage: string;
  url: string;
  manager: string;
  notes: string;
  sort: number;
}

export type ProkerHistoryType = "created" | "edited" | "status" | "archived" | "restored" | "imported";

export interface ProkerHistory {
  id: string;
  taskId: string;
  at: string;
  actorId: string;
  actorName: string;
  type: ProkerHistoryType;
  message: string;
  /** Field name to [before, after], for edits. */
  changes: Record<string, [string, string]>;
}

/** A DCM admin as the tracker shows them: no e-mail, no phone. */
export interface ProkerPerson {
  id: string;
  name: string;
  division: DcmDivision | "";
  /** Active admins can be picked as PIC. Others only appear because an older task names them. */
  assignable: boolean;
}

export interface ProkerCatalog {
  categories: ProkerCategory[];
  people: ProkerPerson[];
}

// ---------------------------------------------------------------------------
// Rules

/** A task is overdue when it is open and its deadline (WIB) is before today (WIB). */
export function isOverdue(task: Pick<ProkerTask, "status" | "deadline" | "archivedAt">, today: string): boolean {
  return !task.archivedAt && task.status !== "done" && !!task.deadline && task.deadline < today;
}

/**
 * The completion date follows the status. Marking a task Done fills it with today (WIB) unless one
 * was given. Reopening a task (Done to anything else) clears it: the earlier date stays in the
 * task's history, so the active field always means "done on this day" and never goes stale.
 */
export function applyCompletion(status: ProkerStatus, completedDate: string, today: string): string {
  if (status !== "done") return "";
  return completedDate || today;
}

export function picIds(task: Pick<ProkerTask, "pic1Id" | "pic2Id" | "pic3Id" | "allPicIds">): string[] {
  return task.allPicIds ?? [task.pic1Id, task.pic2Id, task.pic3Id].filter(Boolean);
}

export interface ProkerCounts {
  todo: number;
  in_progress: number;
  revisi: number;
  done: number;
  total: number;
  overdue: number;
  /** Done / total, 0 to 1. Zero when there are no tasks. */
  progress: number;
}

export interface ProkerSummaryRow extends ProkerCounts {
  key: string;
  label: string;
}

export interface ProkerSummary {
  totals: ProkerCounts;
  byProgram: ProkerSummaryRow[];
  byDivision: ProkerSummaryRow[];
}

function emptyCounts(): ProkerCounts {
  return { todo: 0, in_progress: 0, revisi: 0, done: 0, total: 0, overdue: 0, progress: 0 };
}

function count(into: ProkerCounts, task: ProkerTask, today: string) {
  into[task.status]++;
  into.total++;
  if (isOverdue(task, today)) into.overdue++;
}

function finish(c: ProkerCounts): ProkerCounts {
  c.progress = c.total ? c.done / c.total : 0;
  return c;
}

/**
 * The workbook's Ringkasan, from the tasks themselves. Each live task counts once: under its
 * programme, and under the DCM division of its PIC 1. PIC 2 and PIC 3 add nothing. A PIC 1 with no
 * division counts under "Belum dipetakan" instead of a guessed team.
 */
export function summarize(tasks: ProkerTask[], categories: ProkerCategory[], divisionOf: (userId: string) => DcmDivision | "", today: string): ProkerSummary {
  const live = tasks.filter((t) => !t.archivedAt);
  const totals = emptyCounts();
  const programs = new Map<string, ProkerSummaryRow>();
  const divisions = new Map<string, ProkerSummaryRow>();
  const sorted = [...categories].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label));
  for (const c of sorted) if (c.active) programs.set(c.id, { key: c.id, label: c.label, ...emptyCounts() });
  for (const d of PRODUCTION_DIVISIONS) divisions.set(d, { key: d, label: DCM_DIVISION_LABEL[d], ...emptyCounts() });

  for (const t of live) {
    count(totals, t, today);
    let p = programs.get(t.categoryId);
    if (!p) {
      const cat = categories.find((c) => c.id === t.categoryId);
      p = { key: t.categoryId, label: cat?.label ?? t.categoryLabel ?? "Tanpa proker", ...emptyCounts() };
      programs.set(t.categoryId, p);
    }
    count(p, t, today);
    const div = divisionOf(t.pic1Id) || UNMAPPED;
    let d = divisions.get(div);
    if (!d) {
      d = { key: div, label: div === UNMAPPED ? UNMAPPED_LABEL : DCM_DIVISION_LABEL[div as DcmDivision], ...emptyCounts() };
      divisions.set(div, d);
    }
    count(d, t, today);
  }
  // BPH and "Belum dipetakan" come after the three teams, in that order.
  const order = (k: string) => (k === UNMAPPED ? 2 : k === "bph" ? 1 : 0);
  return {
    totals: finish(totals),
    byProgram: [...programs.values()].map((r) => finish(r) as ProkerSummaryRow),
    byDivision: [...divisions.values()].sort((a, b) => order(a.key) - order(b.key)).map((r) => finish(r) as ProkerSummaryRow),
  };
}

// ---------------------------------------------------------------------------
// Tasks from the queue

/** Divisions whose names differ from the tracker's proker names. Aliases from Pengaturan add more. */
const DIVISION_HINTS: Record<string, string[]> = {
  "dewan pengawas": ["dewas"],
  exconn: ["eksternal", "external"],
  ekraf: ["entre", "entrepreneur"],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The tracker proker a request's division belongs to: same name, an alias, or one that starts the other. */
export function categoryForDivision(division: string, departments: Pick<Department, "name" | "aliases">[], categories: ProkerCategory[]): ProkerCategory | undefined {
  const dept = departments.find((d) => squash(d.name) === squash(division));
  const names = [division, ...(dept?.aliases ?? []), ...(DIVISION_HINTS[squash(division)] ?? [])].map(squash).filter(Boolean);
  const live = categories.filter((c) => c.active);
  const exact = live.find((c) => names.includes(squash(c.label)));
  if (exact) return exact;
  return live.find((c) => {
    const label = squash(c.label);
    return label.length >= 4 && names.some((n) => n.length >= 4 && (n.startsWith(label) || label.startsWith(n)));
  });
}

/**
 * A request's step as a tracker status. Cancelled and rejected requests leave the tracker. A design
 * is done once approved; an upload-only request has nothing done until it is posted.
 */
export function prokerStatusOf(status: Status, revisions: number, service: RequestItem["service"] = "design"): ProkerStatus | null {
  switch (status) {
    case "submitted":
    case "needs_brief":
      return "todo";
    case "in_progress":
      return revisions > 0 ? "revisi" : "in_progress";
    case "in_review":
      return "in_progress";
    case "ready":
      return service === "upload_only" ? "in_progress" : "done";
    case "done":
      return "done";
    default:
      return null;
  }
}

/**
 * The queue's requests as tracker tasks, so the tracker follows the queue without anyone typing
 * them in. The designers are the PICs (sosmed for an upload, the PIC konten while nobody is set),
 * the publish date is the deadline, the result or the post is the evidence. Read-only: the id
 * starts with "req-" and the request's own page is where it changes.
 */
export function requestTasks(requests: RequestItem[], categories: ProkerCategory[], departments: Pick<Department, "name" | "aliases">[]): ProkerTask[] {
  const out: ProkerTask[] = [];
  for (const r of requests) {
    const status = prokerStatusOf(r.status, r.designRevisions, r.service);
    if (!status) continue;
    const designers = designersOf(r);
    const people =
      r.service === "design" && designers.length
        ? designers
        : r.socialId || r.socialName
          ? [{ id: r.socialId, name: r.socialName }]
          : r.picId || r.picName
            ? [{ id: r.picId, name: r.picName }]
            : [];
    const ids = [...new Set(people.map((p) => p.id).filter(Boolean))];
    const category = categoryForDivision(r.department, departments, categories);
    const start = wibDateOf(r.submittedAt || r.createdAt);
    const done = status === "done" ? wibDateOf(r.statusAt || r.updatedAt) : "";
    out.push({
      id: `req-${r.id}`,
      categoryId: category?.id ?? `division:${squash(r.department)}`,
      categoryLabel: category?.label ?? (r.department || "Tanpa divisi"),
      title: r.title,
      pic1Id: ids[0] ?? "",
      pic2Id: ids[1] ?? "",
      pic3Id: ids[2] ?? "",
      allPicIds: ids,
      picLabel: people.map((p) => p.name).filter(Boolean).join(", "),
      startDate: start,
      deadline: r.publishDate,
      completedDate: done && done >= start ? done : "",
      status,
      evidenceUrl: r.postUrl || r.resultUrl,
      notes: "",
      importKey: "",
      createdAt: r.createdAt,
      createdBy: r.requesterId,
      updatedAt: r.updatedAt,
      updatedBy: "",
      archivedAt: "",
      version: r.version,
      requestId: r.id,
      requestCode: r.code,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Validation (forms for quick feedback, the API as the real gate)

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`);
const id = z.string().trim().max(64);
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || isDate(v), { error: "Pilih tanggal yang valid." });

export const PROKER_NOTES_MAX = 2000;

// No defaults here: Zod 4 applies a default even inside .partial(), and an edit that leaves a
// field out must keep it, not blank it.
const taskShape = {
  title: text(200).min(1, "Tulis nama task."),
  categoryId: id.min(1, "Pilih proker."),
  pic1Id: id.min(1, "Pilih PIC 1."),
  pic2Id: id,
  pic3Id: id,
  startDate: optionalDate,
  deadline: optionalDate,
  completedDate: optionalDate,
  status: z.enum(PROKER_STATUSES, { error: "Pilih status." }),
  evidenceUrl: optionalUrl,
  notes: text(PROKER_NOTES_MAX),
};

const taskFields = z.object({
  ...taskShape,
  pic2Id: id.default(""),
  pic3Id: id.default(""),
  startDate: optionalDate.default(""),
  deadline: optionalDate.default(""),
  completedDate: optionalDate.default(""),
  evidenceUrl: optionalUrl.default(""),
  notes: text(PROKER_NOTES_MAX).default(""),
});

type TaskShape = z.infer<typeof taskFields>;

/**
 * Rules across fields: distinct PICs, PIC 2 before PIC 3, start on or before the deadline, done on
 * or after the start. The server runs it again on the merged task after an edit.
 */
export function prokerTaskErrors(t: Partial<Pick<TaskShape, "pic1Id" | "pic2Id" | "pic3Id" | "startDate" | "deadline" | "completedDate">>): Record<string, string> {
  const out: Record<string, string> = {};
  const pics = [t.pic1Id, t.pic2Id, t.pic3Id];
  pics.forEach((p, i) => {
    if (p && pics.indexOf(p) !== i) out[`pic${i + 1}Id`] = "Orang ini sudah jadi PIC di task ini.";
  });
  if (t.pic3Id && !t.pic2Id) out.pic2Id = "Isi PIC 2 dulu sebelum PIC 3.";
  if (t.startDate && t.deadline && t.startDate > t.deadline) out.deadline = "Deadline tidak boleh sebelum tanggal mulai.";
  if (t.completedDate && t.startDate && t.completedDate < t.startDate) out.completedDate = "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  return out;
}

function checkTask(t: Partial<TaskShape>, ctx: z.RefinementCtx) {
  for (const [path, message] of Object.entries(prokerTaskErrors(t))) ctx.addIssue({ code: "custom", path: [path], message });
}

export const prokerTaskInputSchema = taskFields.superRefine(checkTask);
export type ProkerTaskInput = z.infer<typeof prokerTaskInputSchema>;

/**
 * An edit names the version the admin saw, so a change made meanwhile is never lost unseen. Rules
 * across fields wait for the merged task: PIC 3 alone is fine when the stored task has a PIC 2.
 */
export const prokerTaskPatchSchema = z
  .object(taskShape)
  .partial()
  .extend({ version: z.number().int().min(0) });
export type ProkerTaskPatch = z.infer<typeof prokerTaskPatchSchema>;

export const prokerVersionSchema = z.object({ version: z.number().int().min(0) });

export const prokerCategoryListSchema = z
  .array(
    z.object({
      id: id.default(""),
      label: text(60).min(1, "Tulis nama proker."),
      active: z.boolean().default(true),
    }),
  )
  .min(1, "Minimal satu proker.")
  .max(60)
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((c, i) => {
      const key = c.label.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: [i, "label"], message: "Nama proker ini sudah ada." });
      seen.add(key);
    });
  });

export const prokerMemberSchema = z.object({
  division: z.union([z.enum(DCM_DIVISIONS), z.literal("")], { error: "Pilih divisi DCM." }),
});

export const prokerDriveEntrySchema = z.object({
  id: id.default(""),
  group: z.enum(DRIVE_GROUPS),
  label: text(120).min(1, "Tulis nama folder atau file."),
  usage: text(300).default(""),
  url: optionalUrl.default(""),
  manager: text(80).default(""),
  notes: text(300).default(""),
});
export type ProkerDriveInput = z.infer<typeof prokerDriveEntrySchema>;

export const prokerDriveListSchema = z.array(prokerDriveEntrySchema).max(200);

/** One row of the workbook import, already matched in the browser. */
export const prokerImportTaskSchema = z.object({
  importKey: z.string().trim().min(8).max(80),
  title: text(200).min(1),
  categoryLabel: text(60).min(1),
  pic1Id: id.min(1),
  pic2Id: id.default(""),
  pic3Id: id.default(""),
  startDate: optionalDate.default(""),
  deadline: optionalDate.default(""),
  completedDate: optionalDate.default(""),
  status: z.enum(PROKER_STATUSES),
  evidenceUrl: optionalUrl.default(""),
  notes: text(PROKER_NOTES_MAX).default(""),
}).superRefine(checkTask);
export type ProkerImportTask = z.infer<typeof prokerImportTaskSchema>;

export const prokerImportSchema = z.object({
  tasks: z.array(prokerImportTaskSchema).max(500).default([]),
  drive: z.array(prokerDriveEntrySchema).max(200).default([]),
});
