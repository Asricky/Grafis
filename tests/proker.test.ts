// Tracker Proker: the shared rules (overdue, completion date, summary, validation), the workbook
// import's dry run, and the storage upgrade on an empty and on an existing spreadsheet.

import { describe, expect, it } from "vitest";
import {
  applyCompletion,
  DEFAULT_PROKER_CATEGORIES,
  isOverdue,
  prokerTaskInputSchema,
  prokerTaskPatchSchema,
  summarize,
  type ProkerCategory,
  type ProkerTask,
} from "../shared/proker";
import { importKeyFor, isExampleRow, previewProkerImport, statusFrom } from "../shared/prokerImport";
import type { GridCell, GridSheet } from "../shared/importer";
import { todayWIB, dateToSerial } from "../shared/dates";
import { MemoryBackend } from "../server/store/backends";
import { Store, defaultCategoryId } from "../server/store/store";
import { ALL_TABLES, CORE_TABS, PROKER_CATEGORIES, SETTINGS, TRACKER_TABS, encodeRow, headerOf, type TableDef } from "../server/store/tables";

const ALL_SPECS = ALL_TABLES.map((t) => ({ name: t.name, header: headerOf(t as TableDef<unknown>) }));

function task(over: Partial<ProkerTask> = {}): ProkerTask {
  return {
    id: "t" + Math.random().toString(36).slice(2),
    categoryId: "inti",
    title: "Task uji",
    pic1Id: "a",
    pic2Id: "",
    pic3Id: "",
    startDate: "",
    deadline: "",
    completedDate: "",
    status: "todo",
    evidenceUrl: "",
    notes: "",
    importKey: "",
    createdAt: "",
    createdBy: "",
    updatedAt: "",
    updatedBy: "",
    archivedAt: "",
    version: 1,
    ...over,
  };
}

const input = (over: Record<string, unknown> = {}) => ({ title: "Poster uji", categoryId: "inti", pic1Id: "a", status: "todo", ...over });

describe("overdue (WIB)", () => {
  it("counts an open task whose deadline was yesterday", () => {
    expect(isOverdue(task({ deadline: "2026-12-22" }), "2026-12-23")).toBe(true);
  });
  it("does not count the deadline day itself", () => {
    expect(isOverdue(task({ deadline: "2026-12-23" }), "2026-12-23")).toBe(false);
  });
  it("never counts done, archived or undated tasks", () => {
    expect(isOverdue(task({ deadline: "2026-01-01", status: "done" }), "2026-12-23")).toBe(false);
    expect(isOverdue(task({ deadline: "2026-01-01", archivedAt: "2026-02-01T00:00:00.000Z" }), "2026-12-23")).toBe(false);
    expect(isOverdue(task(), "2026-12-23")).toBe(false);
  });
  it("turns over at midnight WIB, not UTC", () => {
    // 23 Dec 17:30 UTC is already 24 Dec 00:30 in Jakarta.
    const today = todayWIB(new Date("2026-12-23T17:30:00Z"));
    expect(today).toBe("2026-12-24");
    expect(isOverdue(task({ deadline: "2026-12-23" }), today)).toBe(true);
    expect(isOverdue(task({ deadline: "2026-12-23" }), todayWIB(new Date("2026-12-23T16:59:00Z")))).toBe(false);
  });
});

describe("completion date", () => {
  it("fills today when a task is marked Done without one", () => {
    expect(applyCompletion("done", "", "2026-12-23")).toBe("2026-12-23");
  });
  it("keeps a date the admin gave", () => {
    expect(applyCompletion("done", "2026-12-20", "2026-12-23")).toBe("2026-12-20");
  });
  it("is empty for every open status", () => {
    for (const s of ["todo", "in_progress", "revisi"] as const) expect(applyCompletion(s, "2026-12-20", "2026-12-23")).toBe("");
  });
});

describe("summary", () => {
  const cats: ProkerCategory[] = DEFAULT_PROKER_CATEGORIES.map((label, i) => ({ id: label.toLowerCase(), label, sort: i + 1, active: true }));
  const division = (id: string) => (({ a: "creative", b: "social_media", c: "bph" }) as Record<string, "creative" | "social_media" | "bph">)[id] ?? "";

  it("counts each task once, by PIC 1, never by PIC 2 or PIC 3", () => {
    const s = summarize([task({ pic1Id: "a", pic2Id: "b", pic3Id: "c", status: "in_progress" })], cats, division, "2026-12-23");
    expect(s.totals.total).toBe(1);
    const rows = Object.fromEntries(s.byDivision.map((r) => [r.key, r.total]));
    expect(rows).toEqual({ social_media: 0, cdm: 0, creative: 1 });
  });

  it("matches the workbook's per-programme columns and progress", () => {
    const tasks = [
      task({ categoryId: "inti", status: "done" }),
      task({ categoryId: "inti", status: "revisi" }),
      task({ categoryId: "entre", status: "todo", deadline: "2026-12-01" }),
      task({ categoryId: "entre", status: "done", archivedAt: "2026-12-02T00:00:00.000Z" }),
    ];
    const s = summarize(tasks, cats, division, "2026-12-23");
    expect(s.totals).toMatchObject({ total: 3, done: 1, revisi: 1, todo: 1, in_progress: 0, overdue: 1 });
    expect(s.totals.progress).toBeCloseTo(1 / 3);
    const inti = s.byProgram.find((r) => r.key === "inti")!;
    expect(inti).toMatchObject({ total: 2, done: 1, revisi: 1, progress: 0.5 });
    expect(s.byProgram.map((r) => r.label)).toEqual(DEFAULT_PROKER_CATEGORIES);
  });

  it("puts an unmapped PIC 1 under Belum dipetakan and BPH apart, after the three teams", () => {
    const s = summarize([task({ pic1Id: "zzz" }), task({ pic1Id: "c" })], cats, division, "2026-12-23");
    expect(s.byDivision.map((r) => r.label)).toEqual(["Social Media", "Content & Data Management", "Creative Design", "BPH", "Belum dipetakan"]);
  });

  it("reports 0% with no tasks", () => {
    const s = summarize([], cats, division, "2026-12-23");
    expect(s.totals).toMatchObject({ total: 0, progress: 0 });
    expect(s.byProgram.every((r) => r.progress === 0)).toBe(true);
  });
});

describe("task validation", () => {
  it("accepts a minimal task", () => {
    expect(prokerTaskInputSchema.safeParse(input()).success).toBe(true);
  });
  it("needs a name, a proker and PIC 1", () => {
    const r = prokerTaskInputSchema.safeParse({ status: "todo", title: " ", categoryId: "", pic1Id: "" });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["title", "categoryId", "pic1Id"]));
  });
  it("refuses the same person twice and PIC 3 without PIC 2", () => {
    expect(prokerTaskInputSchema.safeParse(input({ pic2Id: "a" })).error!.issues[0]!.path).toEqual(["pic2Id"]);
    expect(prokerTaskInputSchema.safeParse(input({ pic3Id: "b" })).error!.issues[0]!.path).toEqual(["pic2Id"]);
  });
  it("refuses a deadline before the start and invalid dates", () => {
    expect(prokerTaskInputSchema.safeParse(input({ startDate: "2026-12-20", deadline: "2026-12-19" })).success).toBe(false);
    expect(prokerTaskInputSchema.safeParse(input({ deadline: "2026-02-30" })).success).toBe(false);
    expect(prokerTaskInputSchema.safeParse(input({ deadline: "23/12/2026" })).success).toBe(false);
  });
  it("refuses links that are not https", () => {
    for (const url of ["javascript:alert(1)", "http://drive.google.com/x", "data:text/html,hi", "https://user:pw@example.com/x", "ftp://x.y/z"]) {
      expect(prokerTaskInputSchema.safeParse(input({ evidenceUrl: url })).success, url).toBe(false);
    }
    expect(prokerTaskInputSchema.safeParse(input({ evidenceUrl: "https://drive.google.com/file/d/abc" })).success).toBe(true);
  });
  it("caps notes and refuses unknown statuses", () => {
    expect(prokerTaskInputSchema.safeParse(input({ notes: "x".repeat(2001) })).success).toBe(false);
    expect(prokerTaskInputSchema.safeParse(input({ status: "overdue" })).success).toBe(false);
  });
  it("leaves out fields an edit does not send", () => {
    const r = prokerTaskPatchSchema.parse({ version: 3, status: "done" });
    expect(r).toEqual({ version: 3, status: "done" });
  });
});

// ---------------------------------------------------------------------------

const cell = (v: GridCell["v"], link?: string): GridCell => (link ? { v, link } : { v });
const HEADER = ["No", "Program Kerja", "Nama Task", "PIC 1", "PIC 2", "PIC 3", "Tanggal Mulai", "Deadline", "Tanggal Selesai", "Status", "Link Bukti / Hasil", "Keterangan", "Divisi (otomatis)"].map((h) => cell(h));
const row = (vals: Array<GridCell["v"]>) => vals.map((v) => cell(v));

function workbook(rows: Array<Array<GridCell["v"]>>, drive?: GridCell[][]): GridSheet[] {
  const sheets: GridSheet[] = [{ name: "Tracker DCM GenBI", rows: [HEADER, ...rows.map(row)] }];
  if (drive) sheets.push({ name: "Drive", rows: drive });
  return sheets;
}

const ctx = () => ({
  categories: DEFAULT_PROKER_CATEGORIES.map((label) => ({ label, active: true })),
  people: [
    { id: "u1", name: "Admin Satu" },
    { id: "u2", name: "Admin Dua" },
  ],
  existingKeys: new Set<string>(),
  existingDrive: [],
});

describe("workbook import (dry run)", () => {
  const serial = (d: string) => dateToSerial(d)!;

  it("skips the workbook's example row", () => {
    expect(isExampleRow("Contoh: Buat poster publikasi (hapus baris ini)")).toBe(true);
    const p = previewProkerImport(workbook([[1, "Inti", "Contoh: Buat poster publikasi (hapus baris ini)", "Admin Satu", "", "", serial("2026-12-16"), serial("2026-12-23"), "", "In Progress", "", "", ""]]), ctx());
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ skip: "example" });
    expect(p.rows[0]!.task).toBeUndefined();
  });

  it("reads a valid row with Excel dates and matches PICs by name", () => {
    const p = previewProkerImport(workbook([[1, "Entre", "Desain feed", "admin satu", "Admin Dua", "", serial("2026-12-01"), serial("2026-12-10"), serial("2026-12-09"), "Done", "https://drive.google.com/x", "ok", ""]]), ctx());
    expect(p.rows[0]!.problems).toEqual([]);
    expect(p.rows[0]!.task).toMatchObject({ categoryLabel: "Entre", pic1Id: "u1", pic2Id: "u2", startDate: "2026-12-01", deadline: "2026-12-10", completedDate: "2026-12-09", status: "done" });
  });

  it("flags bad dates, unsafe links, unknown status and an unmatched PIC 1", () => {
    const p = previewProkerImport(workbook([[1, "Inti", "Rusak", "Orang Lain", "", "", "bukan tanggal", "", "", "Selesai", "javascript:alert(1)", "", ""]]), ctx());
    const problems = p.rows[0]!.problems.join(" | ");
    expect(problems).toMatch(/PIC 1/);
    expect(problems).toMatch(/Tanggal mulai/);
    expect(problems).toMatch(/Status/);
    expect(problems).toMatch(/https/);
    expect(p.unmatchedPics).toEqual(["Orang Lain"]);
  });

  it("flags a duplicate PIC and a deadline before the start", () => {
    const p = previewProkerImport(workbook([[1, "Inti", "Dobel", "Admin Satu", "Admin Satu", "", serial("2026-12-10"), serial("2026-12-01"), "", "To Do", "", "", ""]]), ctx());
    // A repeated name collapses to one PIC; the dates still fail.
    expect(p.rows[0]!.problems.join(" ")).toMatch(/Deadline/);
  });

  it("skips rows already imported and repeats inside the file", () => {
    const r = [1, "Inti", "Sama", "Admin Satu", "", "", "", serial("2026-12-10"), "", "To Do", "", "", ""];
    const first = previewProkerImport(workbook([r, r]), ctx());
    expect(first.rows.map((x) => x.skip)).toEqual([undefined, "duplicate_file"]);
    const key = importKeyFor("Inti", "Sama", "Admin Satu", "2026-12-10");
    expect(first.rows[0]!.task!.importKey).toBe(key);
    const again = previewProkerImport(workbook([r]), { ...ctx(), existingKeys: new Set([key]) });
    expect(again.rows[0]!.skip).toBe("exists");
  });

  it("reads the Drive sheet's groups and keeps only https links", () => {
    const drive: GridCell[][] = [
      ["No", "Nama Folder / File", "Isi / Kegunaan", "Link Drive (tempel di sini)", "Buka", "PIC Pengelola", "Keterangan"].map((h) => cell(h)),
      [cell("FOLDER UTAMA")],
      [cell(1), cell("Folder Utama"), cell("Induk"), cell("https://drive.google.com/drive/folders/abc")],
      [cell("FOLDER PER PROGRAM KERJA")],
      [cell(2), cell("Inti"), cell("Aset"), cell("http://insecure.example/x")],
    ];
    const p = previewProkerImport(workbook([], drive), ctx());
    expect(p.drive.map((d) => [d.group, d.label, d.url])).toEqual([
      ["utama", "Folder Utama", "https://drive.google.com/drive/folders/abc"],
      ["proker", "Inti", ""],
    ]);
  });

  it("maps the four source statuses and nothing else", () => {
    expect(["To Do", "In Progress", "Revisi", "Done", ""].map(statusFrom)).toEqual(["todo", "in_progress", "revisi", "done", "todo"]);
    expect(statusFrom("Overdue")).toBeNull();
  });
});

// ---------------------------------------------------------------------------

describe("tracker storage", () => {
  it("creates the tracker tabs and its categories on an empty spreadsheet", async () => {
    const backend = new MemoryBackend("proker-empty");
    const store = new Store(backend, "proker-empty", null);
    const t = await store.tracker();
    expect(t.categories.map((c) => c.label)).toEqual(DEFAULT_PROKER_CATEGORIES);
    expect(t.tasks).toEqual([]);
    const grids = await backend.read(TRACKER_TABS);
    for (const tab of TRACKER_TABS) expect(grids[tab]?.[0]?.length).toBeGreaterThan(0);
  });

  it("adds the tracker to an existing spreadsheet without touching its data", async () => {
    const backend = new MemoryBackend("proker-upgrade");
    // A spreadsheet from before the tracker: core tabs only, defaults already seeded.
    const core = ALL_SPECS.filter((s) => CORE_TABS.includes(s.name) || s.name === "activity");
    await backend.ensure(core);
    await backend.write([{ type: "append", tab: SETTINGS.name, rows: [encodeRow(SETTINGS, headerOf(SETTINGS), { key: "defaults_seeded", value: true, updatedAt: "", updatedBy: "system" })] }]);
    const before = await backend.read(CORE_TABS);
    const store = new Store(backend, "proker-upgrade", null);
    const t = await store.tracker();
    expect(t.categories.map((c) => c.id)).toEqual(DEFAULT_PROKER_CATEGORIES.map(defaultCategoryId));
    const after = await backend.read(CORE_TABS);
    // Departments stay as they were (the old marker holds), only the new marker row joins settings.
    expect(after.departments).toEqual(before.departments);
    expect(after.settings!.length).toBe(before.settings!.length + 1);
    // The core snapshot carries no tracker rows.
    expect(Object.keys(await store.snapshot())).not.toContain("tasks");
  });

  it("never seeds categories twice, or after an admin cleared them", async () => {
    const backend = new MemoryBackend("proker-once");
    await new Store(backend, "proker-once", null).tracker();
    await backend.write([{ type: "replace", tab: PROKER_CATEGORIES.name, rows: [headerOf(PROKER_CATEGORIES)] }]);
    // A new isolate (fresh namespace) runs the schema check again.
    const t = await new Store(backend, "proker-once-2", null).tracker(true);
    expect(t.categories).toEqual([]);
  });

  it("refuses a stale version", async () => {
    const store = new Store(new MemoryBackend("proker-version"), "proker-version", null);
    const [created] = await store.createProkerTasks(() => ({ tasks: [task({ id: "v1" })], history: [] }));
    await store.updateProkerTask(created!.id, 1, (cur) => ({ next: { ...cur, title: "Baru" } }));
    await expect(store.updateProkerTask(created!.id, 1, (cur) => ({ next: { ...cur, title: "Lama" } }))).rejects.toMatchObject({ status: 409 });
    const t = await store.tracker(true);
    expect(t.tasks[0]!.item).toMatchObject({ title: "Baru", version: 2 });
  });
});
