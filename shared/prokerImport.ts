// Reads the DCM proker tracker workbook (sheets "Tracker DCM GenBI" and "Drive") into rows the
// tracker can take. Runs in the browser: the Worker never parses a workbook. Nothing is written
// here; the admin sees a dry run first and confirms. The workbook's example row is always skipped.

import { parseLooseDate, serialToDate } from "./dates";
import { cellText, cellUrl, type GridCell, type GridSheet } from "./importer";
import { isHttpsUrl } from "./links";
import {
  DRIVE_GROUPS,
  PROKER_STATUSES,
  PROKER_STATUS_INFO,
  type DriveGroup,
  type ProkerDriveInput,
  type ProkerImportTask,
  type ProkerStatus,
  prokerTaskErrors,
} from "./proker";

export const TRACKER_SHEET = /tracker/i;
export const DRIVE_SHEET = /^drive$/i;

/** Sheets the import reads, for `readXlsx`. */
export function isProkerSheet(name: string): boolean {
  return TRACKER_SHEET.test(name) || DRIVE_SHEET.test(name.trim());
}

export type SkipReason = "example" | "duplicate_file" | "exists";

export interface PreviewRow {
  /** Sheet row number, as the admin sees it in Excel. */
  row: number;
  title: string;
  /** Ready to send. Missing when the row has a problem or is skipped. */
  task?: ProkerImportTask;
  skip?: SkipReason;
  /** Reasons the row can't come in. */
  problems: string[];
  /** Things the import changed or dropped but that don't stop the row. */
  warnings: string[];
}

export interface ProkerImportPreview {
  rows: PreviewRow[];
  drive: ProkerDriveInput[];
  /** Names in PIC columns with no matching DCM admin account. */
  unmatchedPics: string[];
  /** Whether the workbook had the tracker sheet at all. */
  foundTracker: boolean;
  foundDrive: boolean;
}

export interface ImportContext {
  categories: Array<{ label: string; active: boolean }>;
  /** Active DCM admins that can be PIC. */
  people: Array<{ id: string; name: string }>;
  existingKeys: Set<string>;
  existingDrive: Array<{ group: string; label: string }>;
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Short stable hash (two FNV-1a passes), for import keys. */
function hash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    a = Math.imul(a ^ ch, 0x01000193) >>> 0;
    b = Math.imul(b ^ ch, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

export function importKeyFor(program: string, title: string, pic1: string, deadline: string): string {
  return `wb-${hash([program, title, pic1, deadline].map(norm).join("|"))}`;
}

/** The source's sample row ("Contoh: ... (hapus baris ini)"). Never imported. */
export function isExampleRow(title: string): boolean {
  const t = norm(title);
  return t.startsWith("contoh") || t.includes("hapus baris ini");
}

function headerIndex(rows: GridCell[][]): { row: number; col: Record<string, number> } | null {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const names = (rows[r] ?? []).map((c) => norm(cellText(c)));
    if (names.includes("nama task")) {
      const col: Record<string, number> = {};
      names.forEach((n, i) => {
        if (n && col[n] === undefined) col[n] = i;
      });
      return { row: r, col };
    }
  }
  return null;
}

function find(col: Record<string, number>, ...names: string[]): number {
  for (const n of names) {
    const hit = Object.keys(col).find((k) => k === n || k.startsWith(n));
    if (hit !== undefined) return col[hit]!;
  }
  return -1;
}

/** A date cell: an Excel serial, or text such as 2026-12-16 or 16/12/2026. */
export function cellDate(c: GridCell | undefined): { value: string; bad: boolean } {
  if (!c || c.v === null || c.v === "") return { value: "", bad: false };
  if (typeof c.v === "number") {
    const d = serialToDate(c.v);
    return d ? { value: d, bad: false } : { value: "", bad: true };
  }
  const parsed = parseLooseDate(cellText(c));
  return parsed.date ? { value: parsed.date, bad: false } : { value: "", bad: true };
}

export function statusFrom(text: string): ProkerStatus | null {
  const t = norm(text);
  if (!t) return "todo";
  return PROKER_STATUSES.find((s) => norm(PROKER_STATUS_INFO[s].label) === t) ?? null;
}

function groupFrom(heading: string): DriveGroup {
  const t = norm(heading);
  if (t.includes("utama")) return "utama";
  if (t.includes("umum")) return "umum";
  if (t.includes("divisi")) return "divisi";
  if (t.includes("program") || t.includes("proker")) return "proker";
  return DRIVE_GROUPS[DRIVE_GROUPS.length - 1]!;
}

function parseDrive(sheet: GridSheet, existing: ImportContext["existingDrive"]): ProkerDriveInput[] {
  const out: ProkerDriveInput[] = [];
  let header = -1;
  for (let r = 0; r < Math.min(sheet.rows.length, 10); r++) {
    if ((sheet.rows[r] ?? []).some((c) => norm(cellText(c)).startsWith("nama folder"))) {
      header = r;
      break;
    }
  }
  if (header < 0) return out;
  const names = (sheet.rows[header] ?? []).map((c) => norm(cellText(c)));
  const at = (prefix: string) => names.findIndex((n) => n.startsWith(prefix));
  const iLabel = at("nama folder");
  const iUsage = at("isi");
  const iUrl = at("link");
  const iManager = at("pic");
  const iNotes = at("keterangan");
  const seen = new Set(existing.map((e) => `${e.group}|${norm(e.label)}`));
  let group: DriveGroup = "utama";
  for (let r = header + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r] ?? [];
    const first = cellText(row[0]);
    const label = cellText(row[iLabel]);
    // A section heading sits in column A alone, in capitals: "FOLDER UMUM UNTUK TIM SOCMED".
    if (first && !label && !/^\d+$/.test(first)) {
      group = groupFrom(first);
      continue;
    }
    if (!label) continue;
    const key = `${group}|${norm(label)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const url = iUrl >= 0 ? cellUrl(row[iUrl]) : "";
    out.push({
      id: "",
      group,
      label: label.slice(0, 120),
      usage: iUsage >= 0 ? cellText(row[iUsage]).slice(0, 300) : "",
      url: isHttpsUrl(url) ? url.slice(0, 600) : "",
      manager: iManager >= 0 ? cellText(row[iManager]).slice(0, 80) : "",
      notes: iNotes >= 0 ? cellText(row[iNotes]).slice(0, 300) : "",
    });
  }
  return out;
}

export function previewProkerImport(sheets: GridSheet[], ctx: ImportContext): ProkerImportPreview {
  const tracker = sheets.find((s) => TRACKER_SHEET.test(s.name));
  const driveSheet = sheets.find((s) => DRIVE_SHEET.test(s.name.trim()));
  const preview: ProkerImportPreview = {
    rows: [],
    drive: driveSheet ? parseDrive(driveSheet, ctx.existingDrive) : [],
    unmatchedPics: [],
    foundTracker: !!tracker,
    foundDrive: !!driveSheet,
  };
  if (!tracker) return preview;
  const head = headerIndex(tracker.rows);
  if (!head) return preview;
  const c = head.col;
  const iProgram = find(c, "program kerja", "proker");
  const iTitle = find(c, "nama task");
  const iPic = [find(c, "pic 1"), find(c, "pic 2"), find(c, "pic 3")];
  const iStart = find(c, "tanggal mulai");
  const iDeadline = find(c, "deadline");
  const iDone = find(c, "tanggal selesai");
  const iStatus = find(c, "status");
  const iLink = find(c, "link bukti", "link");
  const iNotes = find(c, "keterangan");

  const categories = new Map(ctx.categories.map((k) => [norm(k.label), k]));
  const people = new Map(ctx.people.map((p) => [norm(p.name), p.id]));
  const unmatched = new Set<string>();
  const keysInFile = new Set<string>();

  for (let r = head.row + 1; r < tracker.rows.length; r++) {
    const row = tracker.rows[r] ?? [];
    const title = cellText(row[iTitle]);
    if (!title) continue;
    const out: PreviewRow = { row: r + 1, title, problems: [], warnings: [] };
    preview.rows.push(out);
    if (isExampleRow(title)) {
      out.skip = "example";
      continue;
    }

    const program = cellText(row[iProgram]);
    const category = categories.get(norm(program));
    if (!program) out.problems.push("Program kerja kosong.");
    else if (!category) out.problems.push(`Proker "${program}" belum ada di daftar proker tracker.`);

    const names = iPic.map((i) => (i >= 0 ? cellText(row[i]) : ""));
    const ids = names.map((n) => (n ? (people.get(norm(n)) ?? "") : ""));
    if (!names[0]) out.problems.push("PIC 1 kosong.");
    else if (!ids[0]) {
      out.problems.push(`PIC 1 "${names[0]}" belum cocok dengan akun admin DCM.`);
      unmatched.add(names[0]);
    }
    for (const i of [1, 2]) {
      if (names[i] && !ids[i]) {
        out.warnings.push(`PIC ${i + 1} "${names[i]}" belum punya akun admin DCM, jadi dikosongkan.`);
        unmatched.add(names[i]!);
      }
    }
    // Keep PICs distinct and in order: a dropped PIC 2 moves PIC 3 up.
    const pics = [...new Set(ids.filter(Boolean))];

    const dates = [iStart, iDeadline, iDone].map((i) => cellDate(i >= 0 ? row[i] : undefined));
    const labels = ["Tanggal mulai", "Deadline", "Tanggal selesai"];
    dates.forEach((d, i) => {
      if (d.bad) out.problems.push(`${labels[i]} tidak terbaca sebagai tanggal.`);
    });

    const statusText = cellText(row[iStatus]);
    const status = statusFrom(statusText);
    if (!status) out.problems.push(`Status "${statusText}" tidak dikenal. Pakai To Do, In Progress, Revisi, atau Done.`);
    else if (!statusText) out.warnings.push("Status kosong, jadi To Do.");

    const linkCell = iLink >= 0 ? row[iLink] : undefined;
    const link = cellUrl(linkCell);
    if (!link && cellText(linkCell)) out.problems.push("Link bukti harus diawali https://");

    const task: ProkerImportTask = {
      importKey: importKeyFor(program, title, names[0] ?? "", dates[1]!.value),
      title: title.slice(0, 200),
      categoryLabel: category ? program : "",
      pic1Id: pics[0] ?? "",
      pic2Id: pics[1] ?? "",
      pic3Id: pics[2] ?? "",
      startDate: dates[0]!.value,
      deadline: dates[1]!.value,
      completedDate: status === "done" ? dates[2]!.value : "",
      status: status ?? "todo",
      evidenceUrl: link.slice(0, 600),
      notes: (iNotes >= 0 ? cellText(row[iNotes]) : "").slice(0, 2000),
    };
    if (status && status !== "done" && dates[2]!.value) out.warnings.push("Tanggal selesai diabaikan karena status belum Done.");
    for (const message of Object.values(prokerTaskErrors(task))) out.problems.push(message);
    if (title.length > 200) out.warnings.push("Nama task dipotong jadi 200 karakter.");

    if (out.problems.length) continue;
    if (ctx.existingKeys.has(task.importKey)) {
      out.skip = "exists";
      continue;
    }
    if (keysInFile.has(task.importKey)) {
      out.skip = "duplicate_file";
      continue;
    }
    keysInFile.add(task.importKey);
    out.task = task;
  }
  preview.unmatchedPics = [...unmatched];
  return preview;
}
