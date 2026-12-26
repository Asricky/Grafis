// Content Matrix sync, end to end: a fake matrix (same layout as the real "Request Design" tabs,
// made-up content) stands in for Google, the app runs on the in-memory store.

import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_ORG } from "../shared/constants";
import { dateToSerial, serialToDate } from "../shared/dates";
import { gridFromSheetsApi, parseContentMatrix, type GridSheet } from "../shared/importer";
import { labelMonths, readMatrix, statusCanon } from "../shared/matrix";
import type { RequestItem, User } from "../shared/types";
import { runMatrixSync, syncNow, type MatrixApi } from "../server/services/matrixSync";
import { importRows, patchRequest, runAction } from "../server/services/requests";
import { MemoryBackend, SheetsBackend, cellRuns } from "../server/store/backends";
import { Store } from "../server/store/store";
import { HttpError } from "../server/util";

const SID = "1MatrixTestSheet0000000000000000000000000";
const URL_ = "https://dcmworkspace.pages.dev/api/matrix/run";
const APP = "https://dcmworkspace.pages.dev";

const HEADERS = [
  "Judul Konten",
  "Nama Proker",
  "Nama Departemen",
  "Nama PJ",
  "Nomor HP PJ",
  "Link Brief / Copywriting",
  "Jenis Konten",
  "Tanggal Pengajuan",
  "Tanggal Posting",
  "Status",
  "PJ Desain",
  "PJ Sosmed",
  "Hasil Desain",
  "Link Postingan",
];
const NC_HEADERS = ["Nama Proker", "Nama Departemen", "Nama PJ", "Link Brief / Copywriting", "Jenis Konten", "Tanggal Pengajuan", "Tanggal Posting / Print", "Status", "PJ Desain", "Hasil Desain"];
const B2 = 16;
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i])) as Record<string, number>;

interface FakeCell {
  v: string | number | null;
  link?: string;
  date?: boolean;
}
interface FakeTab {
  name: string;
  sheetId: number;
  rowCount: number;
  rows: FakeCell[][];
  /** Dropdowns: column → choices. */
  rules: Record<number, { values: string[]; strict: boolean }>;
}

const d = (iso: string): FakeCell => ({ v: dateToSerial(iso), date: true });
const t = (v: string, link?: string): FakeCell => (link ? { v, link } : { v });

function line(values: Array<FakeCell | string | null>, at = 0, into: FakeCell[] = []): FakeCell[] {
  values.forEach((v, i) => {
    into[at + i] = v === null ? { v: null } : typeof v === "string" ? t(v) : v;
  });
  return into;
}

const STATUS = { values: ["Done", "OnGoing", "Reject", "Upload Only"], strict: true };
const DEPTS = { values: ["Inti", "Dewan Pengawas", "Exconn", "Risdik", "Ekraf", "Internal", "DCM"], strict: true };
const FORMATS_ = { values: ["[IG] Feed - Carousel", "[IG] Story", "[IG] Reels", "Live Report"], strict: true };
const DESIGNERS = { values: ["Naura", "Fadli", "None [Sosmed]"], strict: false };

function contentRules(start: number): FakeTab["rules"] {
  return {
    [start + COL["Nama Departemen"]!]: DEPTS,
    [start + COL["Jenis Konten"]!]: FORMATS_,
    [start + COL["Status"]!]: STATUS,
    [start + COL["PJ Desain"]!]: DESIGNERS,
  };
}

function freshMatrix(): FakeTab[] {
  const rows: FakeCell[][] = [];
  rows[1] = line(["NOV - DES"], 0, line(["JAN - FEB"], B2));
  rows[5] = line(HEADERS, 0, line(HEADERS, B2));
  rows[6] = line(["[EXAMPLE] Contoh", "Contoh", "Inti", "Lia", null, ">>Link<<", "[IG] Story", d("2025-10-09"), d("2025-10-20"), "Done"]);
  rows[7] = line(
    ["Rekap Kegiatan Bulanan", "Program Rutin", "Exconn", "Raya", "0800 0000 0000", t("Brief Rekap", "https://docs.google.com/document/d/1Rekap"), "[IG] Feed - Carousel", d("2025-11-24"), d("2025-12-05"), "Done", "Naura"],
    0,
    line(["Ucapan Tahun Baru", "Hari Besar", "DCM", "Lia", null, ">>Link<<", "[IG] Feed - Carousel", d("2026-01-02"), d("2026-01-10"), "OnGoing"], B2),
  );
  rows[8] = line(["Poster Lomba", "Lomba Bisnis", "Ekraf", "Puja", null, ">>Link<<", "[IG] Story", d("2025-12-01"), d("2025-12-15"), ""]);
  rows[9] = line(["Live Report Kunjungan", "Kunjungan", "Internal", "Hizkia", null, ">>Link<<", "Live Report", d("2025-12-02"), t("27-29 Desember 2025"), "OnGoing", "Fadli"]);
  rows[10] = line(["", "", "", "", null, ">>Link<<"]);
  rows[11] = line(["", "", "", "", null, ">>Link<<"]);

  const nc: FakeCell[][] = [];
  nc[1] = line(["NOV - DES"]);
  nc[5] = line(NC_HEADERS);
  nc[6] = line(["Template ID Card", "Ekraf", "Puja", ">>Link<<", "Etc (Detailin di Content Brief)", d("2025-12-04"), d("2025-12-14"), "Done", "Naura"]);
  return [
    { name: "Request Design [CONTENT]", sheetId: 11, rowCount: 14, rows, rules: { ...contentRules(0), ...contentRules(B2) } },
    { name: "Request Design [Non Content]", sheetId: 12, rowCount: 30, rows: nc, rules: { 7: STATUS, 8: DESIGNERS } },
  ];
}

/** Google, as far as the sync can tell. */
class FakeMatrix implements MatrixApi {
  updates: unknown[][] = [];
  constructor(public tabs: FakeTab[]) {}

  tab(name: string) {
    return this.tabs.find((t) => t.name === name)!;
  }
  cell(name: string, row: number, col: number): FakeCell | undefined {
    return this.tab(name).rows[row - 1]?.[col];
  }
  set(name: string, row: number, col: number, cell: FakeCell) {
    const rows = this.tab(name).rows;
    (rows[row - 1] ??= [])[col] = cell;
  }

  async meta(): Promise<unknown> {
    return {
      properties: { title: "Content Matrix Test" },
      sheets: [
        { properties: { title: "Dashboard | READ ME", sheetId: 1, gridProperties: { rowCount: 60 } } },
        ...this.tabs.map((t) => ({ properties: { title: t.name, sheetId: t.sheetId, gridProperties: { rowCount: t.rowCount } } })),
      ],
    };
  }

  gridRanges: string[] = [];

  async get(_sid: string, params: URLSearchParams): Promise<unknown> {
    const fields = params.get("fields") ?? "";
    if (!fields.includes("dataValidation")) this.gridRanges = params.getAll("ranges");
    const ranges = params.getAll("ranges").map((r) => {
      const m = r.match(/^'(.+)'!A(\d+):CZ(\d+)$/)!;
      return { tab: m[1]!.replace(/''/g, "'"), from: Number(m[2]), to: Number(m[3]) };
    });
    if (fields.includes("dataValidation")) {
      return {
        sheets: ranges.map((r) => {
          const tab = this.tab(r.tab);
          const values = [];
          for (let c = 0; c <= Math.max(...Object.keys(tab.rules).map(Number)); c++) {
            const rule = tab.rules[c];
            values.push(rule ? { dataValidation: { strict: rule.strict, condition: { type: "ONE_OF_LIST", values: rule.values.map((v) => ({ userEnteredValue: v })) } } } : {});
          }
          return { properties: { title: r.tab }, data: [{ startRow: r.from - 1, startColumn: 0, rowData: [{ values }, { values }] }] };
        }),
      };
    }
    return {
      sheets: ranges.map((r) => {
        const tab = this.tab(r.tab);
        return {
          properties: { title: tab.name },
          data: [
            {
              startRow: 0,
              startColumn: 0,
              rowData: Array.from({ length: Math.min(tab.rows.length, r.to) }, (_, i) => ({
                values: Array.from(tab.rows[i] ?? [], (c) => {
                  if (!c || c.v === null || c.v === "") return {};
                  const out: Record<string, unknown> = c.date
                    ? { formattedValue: serialToDate(c.v as number), effectiveValue: { numberValue: c.v }, effectiveFormat: { numberFormat: { type: "DATE" } } }
                    : { formattedValue: String(c.v) };
                  if (c.link) out.textFormatRuns = [{ startIndex: 0, format: { link: { uri: c.link } } }];
                  return out;
                }),
              })),
            },
          ],
        };
      }),
    };
  }

  /** Only the column-by-column reads the sync uses to find the used rows and to check them before writing. */
  async batchGet(_sid: string, ranges: string[], major = "ROWS"): Promise<Array<{ range: string; values?: unknown[][] }>> {
    if (major !== "COLUMNS") return [];
    return ranges.map((range) => {
      const m = range.match(/^'(.+)'!A(\d+):CZ(\d+)$/)!;
      const from = Number(m[2]) - 1;
      const tab = this.tab(m[1]!.replace(/''/g, "'"));
      // Array.from fills the holes of the sparse fixture, which map() would skip.
      const rows = Array.from({ length: Math.max(0, Math.min(tab.rows.length, Number(m[3])) - from) }, (_, i) => tab.rows[from + i]);
      const width = Math.max(0, ...rows.map((r) => r?.length ?? 0));
      const columns: unknown[][] = [];
      for (let c = 0; c < width; c++) {
        const col = rows.map((r) => r?.[c]?.v ?? "");
        while (col.length && col[col.length - 1] === "") col.pop();
        columns.push(col);
      }
      while (columns.length && !columns[columns.length - 1]!.length) columns.pop();
      return columns.length ? { range, values: columns } : { range };
    });
  }

  async batchUpdate(_sid: string, requests: unknown[]): Promise<{ replies?: unknown[] }> {
    this.updates.push(requests);
    for (const req of requests as Array<Record<string, any>>) {
      if (req.appendDimension) {
        this.tabs.find((t) => t.sheetId === req.appendDimension.sheetId)!.rowCount += req.appendDimension.length;
        continue;
      }
      const u = req.updateCells;
      const tab = this.tabs.find((t) => t.sheetId === u.start.sheetId)!;
      if (u.start.rowIndex >= tab.rowCount) throw new Error("write past the end of the tab");
      (u.rows[0].values as Array<Record<string, any>>).forEach((value, i) => {
        const uv = value.userEnteredValue;
        const cell: FakeCell = !uv ? { v: null } : "numberValue" in uv ? { v: uv.numberValue, date: true } : { v: uv.stringValue };
        const link = value.textFormatRuns?.[0]?.format?.link?.uri;
        if (link) cell.link = link;
        (tab.rows[u.start.rowIndex] ??= [])[u.start.columnIndex + i] = cell;
      });
    }
    return {};
  }

  writes(): number {
    return this.updates.flat().length;
  }
}

let store: Store;
let fake: FakeMatrix;
let admin: User;
let pj: User;
let n = 0;

const sync = (dryRun = false) => syncNow(fake, store, URL_, { dryRun, force: true, manual: true, actor: "test" });
const requests = async () => (await store.snapshot(true)).requests.map((r) => r.item);
const byTitle = async (title: string) => (await requests()).find((r) => r.title === title)!;

async function setup() {
  n++;
  store = new Store(new MemoryBackend(`matrix-${n}`), `matrix-${n}`, null);
  fake = new FakeMatrix(freshMatrix());
  const base = { phone: "", avatarUrl: "", picDepartments: [], lastLoginAt: "", sessionEpoch: 0 };
  admin = await store.createUser({ ...base, email: "naura@dcm.test", name: "Naura Putri", role: "admin", status: "active", department: "DCM", teamRoles: ["design"] });
  pj = await store.createUser({ ...base, email: "raya@dcm.test", name: "Raya", role: "requester", status: "active", department: "Exconn", teamRoles: [] });
  await store.saveSetting("org", { ...DEFAULT_ORG, sheetUrl: `https://docs.google.com/spreadsheets/d/${SID}/edit` }, "test");
  // The one-off import that ran before the sync existed.
  const grid = gridFromSheetsApi(await fake.get(SID, rangesFor(fake)));
  const parsed = parseContentMatrix(grid, {});
  await importRows(store, admin, parsed.candidates);
}

function rangesFor(f: FakeMatrix) {
  const p = new URLSearchParams({ fields: "grid" });
  for (const tab of f.tabs) p.append("ranges", `'${tab.name}'!A1:CZ${tab.rowCount}`);
  return p;
}

async function appRequest(over: Partial<RequestItem>): Promise<RequestItem> {
  const [item] = await store.createRequests((codeFor) => {
    const base = {
      id: `app-${Math.random().toString(36).slice(2)}`,
      code: codeFor("2026-12-05"),
      title: "Feeds Hari Ibu",
      program: "Hari Besar",
      department: "Exconn",
      kind: "content" as const,
      service: "design" as const,
      format: "ig_feed",
      slidesCount: 5,
      publishDate: "2026-12-22",
      publishEnd: "",
      publishTime: "",
      scheduleNote: "",
      briefUrl: "",
      briefText: "Isi slide di aplikasi",
      slides: [],
      caption: "",
      assetsUrl: "",
      references: [],
      notes: "",
      status: "submitted" as const,
      statusAt: "2026-12-05T03:00:00.000Z",
      requesterId: pj.id,
      requesterName: pj.name,
      requesterEmail: pj.email,
      picId: "",
      picName: "",
      designerId: "",
      designerName: "",
      socialId: "",
      socialName: "",
      resultUrl: "",
      resultNote: "",
      postUrl: "",
      publishedAt: "",
      designRevisions: 0,
      copyRevisions: 0,
      policyFlags: [],
      submittedAt: "2026-12-05T03:00:00.000Z",
      createdAt: "2026-12-05T03:00:00.000Z",
      updatedAt: "2026-12-05T03:00:00.000Z",
      version: 1,
      source: "app" as const,
      sourceRef: "",
      matrix: null,
    };
    return { items: [{ ...base, ...over }], activity: [] };
  });
  return item!;
}

const CONTENT = "Request Design [CONTENT]";
const NONC = "Request Design [Non Content]";

describe("reading the matrix", () => {
  it("finds the blocks, their months and the rows", () => {
    const sheets = gridFromSheetsApi(JSON.parse(JSON.stringify({ sheets: [] })));
    expect(sheets).toEqual([]);
    expect(labelMonths("NOV - DES")).toEqual([11, 12]);
    expect(labelMonths("DES - JAN")).toEqual([12, 1]);
    expect(labelMonths("MEI - JUNI")).toEqual([5, 6]);
    expect(statusCanon("On Going")).toBe("ongoing");
    expect(statusCanon("Upload Only")).toBe("upload");
  });

  it("reads blocks side by side and skips examples and empty rows", async () => {
    const f = new FakeMatrix(freshMatrix());
    const m = readMatrix(gridFromSheetsApi(await f.get(SID, rangesFor(f))), { sid: SID, title: "x" });
    expect(m.blocks.map((b) => [b.tab, b.start, b.label, b.lastRow])).toEqual([
      [CONTENT, 0, "NOV - DES", 10],
      [CONTENT, B2, "JAN - FEB", 8],
      [NONC, 0, "NOV - DES", 7],
    ]);
    expect(m.rows.map((r) => r.row)).toEqual([8, 9, 10, 8, 7]);
    expect(m.rows.every((r) => r.ref.startsWith("cm:"))).toBe(true);
  });
});

describe("Content Matrix sync", () => {
  beforeEach(setup);

  it("links the imported requests on the first run without changing anything", async () => {
    const status = await sync();
    expect(status.ok).toBe(true);
    expect(status.counts).toMatchObject({ linked: 5, created: 0, appended: 0, pulled: 0, pushed: 0, missing: 0 });
    expect(fake.writes()).toBe(0);
    const items = await requests();
    expect(items.every((r) => r.matrix?.state === "linked")).toBe(true);
    // Nothing left to do on the next run.
    const again = await sync();
    expect(again.entries).toEqual([]);
    expect(fake.writes()).toBe(0);
  });

  it("copies a change made in the matrix into the app", async () => {
    await sync();
    fake.set(CONTENT, 9, COL["Status"]!, t("Done"));
    fake.set(CONTENT, 9, COL["PJ Desain"]!, t("Naura"));
    const status = await sync();
    expect(status.counts.pulled).toBe(1);
    const item = await byTitle("Poster Lomba");
    expect(item.status).toBe("done");
    expect(item.designerId).toBe(admin.id);
    expect(item.designerName).toBe("Naura");
    expect(fake.writes()).toBe(0);
    const acts = await store.activityFor(item.id);
    expect(acts.some((a) => a.type === "status" && a.actorName === "Content Matrix" && a.toStatus === "done")).toBe(true);
    expect((await sync()).entries).toEqual([]);
  });

  it("writes a change made in the app into the matrix", async () => {
    await sync();
    const item = await byTitle("Poster Lomba");
    await store.updateRequest(item.id, null, (cur) => ({ next: { ...cur, status: "in_review", resultUrl: "https://drive.google.com/file/d/1Hasil" } }));
    const status = await sync();
    expect(status.counts.pushed).toBe(1);
    expect(fake.cell(CONTENT, 9, COL["Status"]!)?.v).toBe("OnGoing");
    expect(fake.cell(CONTENT, 9, COL["Hasil Desain"]!)).toMatchObject({ v: "https://drive.google.com/file/d/1Hasil", link: "https://drive.google.com/file/d/1Hasil" });
    expect((await byTitle("Poster Lomba")).status).toBe("in_review");
    expect((await sync()).entries).toEqual([]);
  });

  it("lets the matrix win when both sides changed the same field", async () => {
    await sync();
    const item = await byTitle("Poster Lomba");
    await store.updateRequest(item.id, null, (cur) => ({ next: { ...cur, title: "Poster Lomba (app)" } }));
    fake.set(CONTENT, 9, 0, t("Poster Lomba Bisnis"));
    const status = await sync();
    expect(status.counts.conflicts).toBe(1);
    expect((await requests()).find((r) => r.id === item.id)!.title).toBe("Poster Lomba Bisnis");
    expect(fake.cell(CONTENT, 9, 0)?.v).toBe("Poster Lomba Bisnis");
    expect((await sync()).entries).toEqual([]);
  });

  it("adds a row typed into the matrix as a new request", async () => {
    await sync();
    line(["Feeds Natal", "Hari Besar", "Exconn", "Raya", null, t("Brief Natal", "https://docs.google.com/document/d/1Natal"), "[IG] Feed - Carousel", d("2026-12-01"), d("2026-12-25"), ""], 0, (fake.tab(CONTENT).rows[10] ??= []));
    const status = await sync();
    expect(status.counts.created).toBe(1);
    const item = await byTitle("Feeds Natal");
    expect(item).toMatchObject({ source: "matrix", status: "submitted", department: "Exconn", publishDate: "2026-12-25", briefUrl: "https://docs.google.com/document/d/1Natal" });
    // A PJ account with the same name in the same division owns it.
    expect(item.requesterId).toBe(pj.id);
    expect(item.code).toMatch(/^DCM-2612-/);
    expect(item.matrix).toMatchObject({ tab: CONTENT, row: 11, col: 0, state: "linked" });
    expect((await sync()).entries).toEqual([]);
    expect((await requests()).filter((r) => r.title === "Feeds Natal")).toHaveLength(1);
  });

  it("adds a request made in the app to its period's block in the matrix", async () => {
    await sync();
    const made = await appRequest({});
    const status = await sync();
    expect(status.counts.appended).toBe(1);
    const row = 11; // the first row under NOV - DES's last request (rows 11 and 12 hold only placeholders)
    expect(fake.cell(CONTENT, row, 0)?.v).toBe("Feeds Hari Ibu");
    expect(fake.cell(CONTENT, row, COL["Nama Departemen"]!)?.v).toBe("Exconn");
    expect(fake.cell(CONTENT, row, COL["Jenis Konten"]!)?.v).toBe("[IG] Feed - Carousel");
    expect(fake.cell(CONTENT, row, COL["Link Brief / Copywriting"]!)).toMatchObject({ v: "Lihat di DCM Workspace", link: `${APP}/requests/${made.id}` });
    expect(fake.cell(CONTENT, row, COL["Tanggal Posting"]!)).toMatchObject({ v: dateToSerial("2026-12-22"), date: true });
    expect(fake.cell(CONTENT, row, COL["Status"]!)?.v ?? null).toBe(null);
    // The phone column is never written.
    expect(fake.updates.flat().some((r) => (r as { updateCells?: { start: { columnIndex: number } } }).updateCells?.start.columnIndex === COL["Nomor HP PJ"])).toBe(false);
    expect((await requests()).find((r) => r.id === made.id)!.matrix).toMatchObject({ row, state: "linked" });
    expect((await sync()).entries).toEqual([]);
  });

  it("grows the tab when the block has no rows left", async () => {
    await sync();
    for (let i = 0; i < 5; i++) await appRequest({ title: `Feeds ${i}` });
    await sync();
    expect(fake.tab(CONTENT).rowCount).toBe(15);
    expect(fake.cell(CONTENT, 15, 0)?.v).toMatch(/^Feeds \d$/);
    expect(new Set([11, 12, 13, 14, 15].map((r) => fake.cell(CONTENT, r, 0)?.v)).size).toBe(5);
  });

  it("follows rows when one above them is deleted and cancels the deleted request", async () => {
    await sync();
    const before = await byTitle("Rekap Kegiatan Bulanan");
    fake.tab(CONTENT).rows.splice(7, 1); // delete sheet row 8 (Rekap, and the JAN - FEB row beside it)
    const status = await sync();
    expect(status.counts.missing).toBe(2);
    expect(status.counts.created).toBe(0);
    expect(status.counts.pulled).toBe(0);
    const items = await requests();
    const rekap = items.find((r) => r.title === "Rekap Kegiatan Bulanan")!;
    expect(rekap.status).toBe("cancelled");
    expect(rekap.matrix).toMatchObject({ state: "missing", was: before.status });
    expect(items.find((r) => r.title === "Ucapan Tahun Baru")!.status).toBe("cancelled");
    expect(items.find((r) => r.title === "Poster Lomba")!.matrix).toMatchObject({ row: 8, state: "linked" });
    expect(items.find((r) => r.title === "Live Report Kunjungan")!.matrix).toMatchObject({ row: 9, state: "linked" });
    expect(fake.writes()).toBe(0);
    expect((await sync()).entries).toEqual([]);
  });

  it("brings a cancelled request back when its row returns, without writing the cancel to the matrix", async () => {
    await sync();
    const before = await byTitle("Rekap Kegiatan Bulanan");
    const [gone] = fake.tab(CONTENT).rows.splice(7, 1);
    await sync();
    expect((await byTitle("Rekap Kegiatan Bulanan")).status).toBe("cancelled");
    fake.tab(CONTENT).rows.splice(7, 0, gone!);
    const status = await sync();
    const back = await byTitle("Rekap Kegiatan Bulanan");
    expect(back.status).toBe(before.status);
    expect(back.matrix).toMatchObject({ state: "linked", row: 8 });
    expect(back.matrix?.was).toBeUndefined();
    expect(status.entries.filter((e) => e.type === "found")).toHaveLength(2);
    expect(fake.writes()).toBe(0);
    expect((await sync()).entries).toEqual([]);
  });

  it("adds a request back to the matrix when an admin reopens it after its row was deleted", async () => {
    await sync();
    fake.tab(CONTENT).rows.splice(7, 1);
    await sync();
    const rekap = await byTitle("Rekap Kegiatan Bulanan");
    await store.updateRequest(rekap.id, null, (cur) => ({ next: { ...cur, status: "in_progress" } }));
    const status = await sync();
    expect(status.counts.appended).toBe(1);
    const back = await byTitle("Rekap Kegiatan Bulanan");
    expect(back.status).toBe("in_progress");
    expect(back.matrix).toMatchObject({ state: "linked", row: 10 });
    expect(back.matrix?.was).toBeUndefined();
    expect(fake.cell(CONTENT, 10, 0)?.v).toBe("Rekap Kegiatan Bulanan");
    expect((await sync()).entries).toEqual([]);
  });

  it("empties only the request's own block when it is cancelled in the app", async () => {
    await sync();
    const rekap = await byTitle("Rekap Kegiatan Bulanan");
    fake.set(CONTENT, 8, COL["Nomor HP PJ"]!, t("0800 0000 0000"));
    await store.updateRequest(rekap.id, null, (cur) => ({ next: { ...cur, status: "cancelled" } }));
    const status = await sync();
    expect(status.counts).toMatchObject({ removed: 1, created: 0, missing: 0, pushed: 0 });
    for (let c = 0; c < HEADERS.length; c++) expect(fake.cell(CONTENT, 8, c)?.v ?? null).toBe(null);
    // The JAN - FEB block beside it, in the same sheet row, keeps its request.
    expect(fake.cell(CONTENT, 8, B2)?.v).toBe("Ucapan Tahun Baru");
    const after = await byTitle("Rekap Kegiatan Bulanan");
    expect(after.status).toBe("cancelled");
    expect(after.matrix).toMatchObject({ state: "missing", cleared: true });
    // The rows below stay where they were.
    expect((await byTitle("Poster Lomba")).matrix).toMatchObject({ row: 9, state: "linked" });
    expect((await sync()).entries).toEqual([]);
    // A new row typed with the same title later is a new request, not the cancelled one.
    line(["Rekap Kegiatan Bulanan", "Program Rutin", "Exconn", "Raya"], 0, fake.tab(CONTENT).rows[7]!);
    expect((await sync()).counts.created).toBe(1);
    expect((await byTitle("Rekap Kegiatan Bulanan")).status).toBe("cancelled");
  });

  it("adds the row back when an admin reopens a request cancelled in the app", async () => {
    await sync();
    const rekap = await byTitle("Rekap Kegiatan Bulanan");
    await store.updateRequest(rekap.id, null, (cur) => ({ next: { ...cur, status: "cancelled" } }));
    await sync();
    await store.updateRequest(rekap.id, null, (cur) => ({ next: { ...cur, status: "in_progress" } }));
    const status = await sync();
    expect(status.entries.find((e) => e.type === "new_sheet")?.detail).toMatch(/^Ditambahkan lagi/);
    const back = await byTitle("Rekap Kegiatan Bulanan");
    expect(back.matrix).toMatchObject({ state: "linked", row: 11 });
    expect(back.matrix?.cleared).toBeUndefined();
    expect(fake.cell(CONTENT, 11, 0)?.v).toBe("Rekap Kegiatan Bulanan");
    expect(fake.cell(CONTENT, 11, COL["Status"]!)?.v).toBe("OnGoing");
    expect((await sync()).entries).toEqual([]);
  });

  it("keeps the row and writes Reject when the app rejects a request", async () => {
    await sync();
    const rekap = await byTitle("Rekap Kegiatan Bulanan");
    await store.updateRequest(rekap.id, null, (cur) => ({ next: { ...cur, status: "rejected" } }));
    const status = await sync();
    expect(status.counts.removed).toBe(0);
    expect(fake.cell(CONTENT, 8, 0)?.v).toBe("Rekap Kegiatan Bulanan");
    expect(fake.cell(CONTENT, 8, COL["Status"]!)?.v).toBe("Reject");
  });

  it("stops an automatic run that would cancel more than five requests at once", async () => {
    for (let i = 0; i < 2; i++) await appRequest({ title: `Feeds ${i}` });
    await sync();
    // Someone clears every request row by hand, keeping the headers.
    for (const tab of fake.tabs) tab.rows = tab.rows.slice(0, 6);
    const auto = await runMatrixSync(fake, store, URL_, { dryRun: false, force: false, manual: false, actor: "system" });
    expect(auto.needsConfirm).toMatch(/request yang barisnya hilang dari matrix/);
    expect((await requests()).some((r) => r.status === "cancelled")).toBe(false);
    // The admin checks the preview and runs it by hand.
    const manual = await sync();
    expect(manual.counts.missing).toBeGreaterThan(5);
    const linked = (await requests()).filter((r) => r.matrix);
    expect(linked.length).toBe(manual.counts.missing);
    expect(linked.every((r) => r.status === "cancelled" && r.matrix?.state === "missing")).toBe(true);
  });

  it("keeps a request linked when its title is edited in place", async () => {
    await sync();
    fake.set(CONTENT, 10, 0, t("Live Report Kunjungan Industri"));
    await sync();
    const item = (await requests()).find((r) => r.title === "Live Report Kunjungan Industri");
    expect(item?.matrix).toMatchObject({ row: 10, state: "linked" });
    expect((await requests()).length).toBe(5);
  });

  it("does not bounce a matrix value the app can't hold", async () => {
    await sync();
    fake.set(CONTENT, 9, COL["Status"]!, t("Pending"));
    await sync();
    expect((await byTitle("Poster Lomba")).status).toBe("submitted");
    expect((await sync()).entries).toEqual([]);
    expect(fake.cell(CONTENT, 9, COL["Status"]!)?.v).toBe("Pending");
    expect(fake.writes()).toBe(0);
  });

  it("sends the app's own edits to the matrix when it first links an imported request", async () => {
    const item = await byTitle("Poster Lomba");
    await store.updateRequest(item.id, null, (cur) => ({
      next: { ...cur, status: "in_progress" },
      activity: [{ id: "a1", requestId: cur.id, at: "2026-12-09T01:00:00.000Z", actorId: admin.id, actorName: admin.name, type: "status", fromStatus: "submitted", toStatus: "in_progress", message: "", meta: {} }],
    }));
    fake.set(CONTENT, 8, COL["Tanggal Posting"]!, d("2025-12-06"));
    const status = await sync();
    expect(fake.cell(CONTENT, 9, COL["Status"]!)?.v).toBe("OnGoing");
    // The matrix's own change since the import comes the other way.
    expect((await byTitle("Rekap Kegiatan Bulanan")).publishDate).toBe("2025-12-06");
    expect(status.counts).toMatchObject({ pushed: 1, pulled: 1 });
    expect((await sync()).entries).toEqual([]);
  });

  it("previews without writing and stops a large automatic run", async () => {
    for (let i = 0; i < 12; i++) await appRequest({ title: `Massal ${i}` });
    const preview = await sync(true);
    expect(preview.counts.appended).toBe(12);
    expect(fake.writes()).toBe(0);
    expect((await requests()).every((r) => !r.matrix)).toBe(true);
    const auto = await runMatrixSync(fake, store, URL_, { dryRun: false, force: false, manual: false, actor: "system" });
    expect(auto.needsConfirm).toMatch(/12 request baru ke matrix/);
    expect(fake.writes()).toBe(0);
  });

  it("reads the grid only down to the last used row", async () => {
    const tab = fake.tab(CONTENT);
    for (let r = 12; r < 400; r++) line([">>Link<<"], COL["Link Brief / Copywriting"]!, (tab.rows[r] ??= []));
    tab.rowCount = 400;
    const status = await sync();
    expect(status.counts.linked).toBe(5);
    expect(fake.gridRanges).toEqual([`'${CONTENT}'!A1:CZ10`, `'${NONC}'!A1:CZ7`]);
    // A row being typed in without a title yet still counts, so nothing is written over it.
    fake.set(CONTENT, 11, COL["Nama Departemen"]!, t("Ekraf"));
    await appRequest({});
    await sync();
    expect(fake.gridRanges[0]).toBe(`'${CONTENT}'!A1:CZ11`);
    expect(fake.cell(CONTENT, 12, 0)?.v).toBe("Feeds Hari Ibu");
  });

  it("leaves requests of an earlier matrix out of a new one", async () => {
    await sync();
    const old = { sid: "1OldMatrix000000000000000000000000000000", tab: CONTENT, col: 0, row: 40, state: "linked" as const, s: { title: "Poster Lomba", department: "Ekraf" }, at: "2025-06-01T00:00:00.000Z" };
    const made = await appRequest({ title: "Poster Lomba", department: "Ekraf", status: "done", matrix: old });
    const status = await sync();
    expect(status.entries).toEqual([]);
    expect(fake.writes()).toBe(0);
    expect((await requests()).find((r) => r.id === made.id)!.matrix).toEqual(old);
  });

  it("refuses to run without a matrix link", async () => {
    await store.saveSetting("org", { ...DEFAULT_ORG, sheetUrl: "" }, "test");
    await expect(sync()).rejects.toThrow(/link Content Matrix/);
  });
});

describe("a matrix or a request that changes while the sync runs", () => {
  const TAB = "Request Design [CONTENT]";
  beforeEach(async () => {
    await setup();
    await sync();
  });
  const insertRow = (title: string) => {
    fake.tab(TAB).rows.splice(6, 0, line([title, "Hari Besar", "Ekraf", "Puja", null, "", "[IG] Story", d("2025-12-01"), d("2025-12-16"), "OnGoing"]));
    fake.tab(TAB).rowCount++;
  };
  const insertAt = (row: number, title: string) => {
    fake.tab(TAB).rows[row - 1] = line([title, "Hari Besar", "Ekraf", "Puja", null, "", "[IG] Story", d("2025-12-01"), d("2025-12-16"), "OnGoing"]);
  };
  /** Runs `change` right after each of the first `times` grid reads, as if someone typed just then. */
  const afterGridRead = (times: number, change: (n: number) => void) => {
    const get = fake.get.bind(fake);
    let count = 0;
    fake.get = async (sid, params) => {
      const out = await get(sid, params);
      if (!(params.get("fields") ?? "").includes("dataValidation") && count < times) change(++count);
      return out;
    };
  };
  const titles = () => fake.tab(TAB).rows.map((r) => r?.[0]?.v);
  const statusOf = (title: string) => fake.tab(TAB).rows.find((r) => r?.[0]?.v === title)?.[COL["Status"]!]?.v;

  it("empties the cancelled request's own row, not the one that slid into its place", async () => {
    const poster = await byTitle("Poster Lomba");
    await store.updateRequest(poster.id, null, (cur) => ({ next: { ...cur, status: "cancelled" } }));
    afterGridRead(1, () => insertRow("Baris Baru"));
    await sync();
    expect(titles()).toContain("Rekap Kegiatan Bulanan");
    expect(titles()).toContain("Live Report Kunjungan");
    expect(titles()).not.toContain("Poster Lomba");
    await sync();
    expect((await byTitle("Rekap Kegiatan Bulanan")).status).toBe("done");
  });

  it("writes a new status to the right row after the rows shift", async () => {
    const poster = await byTitle("Poster Lomba");
    await store.updateRequest(poster.id, null, (cur) => ({ next: { ...cur, status: "done" } }));
    afterGridRead(1, () => insertRow("Baris Baru"));
    await sync();
    expect(statusOf("Poster Lomba")).toBe("Done");
    expect(statusOf("Live Report Kunjungan")).toBe("OnGoing");
  });

  it("writes nothing and says so when the matrix keeps changing", async () => {
    const poster = await byTitle("Poster Lomba");
    await store.updateRequest(poster.id, null, (cur) => ({ next: { ...cur, status: "done" } }));
    const before = fake.writes();
    afterGridRead(2, (i) => insertRow(`Baris ${i}`));
    await expect(sync()).rejects.toThrow("sedang diedit");
    expect(fake.writes()).toBe(before);
    await sync();
    expect(statusOf("Poster Lomba")).toBe("Done");
  });

  it("never reads past the end of a tab before adding a row there", async () => {
    // Fill the block to the tab's last row, so the new request has to go one past it.
    const end = fake.tab(TAB).rowCount;
    // A failed run drops the cached row counts, which another test's tab may have left behind.
    const read = fake.batchGet;
    fake.batchGet = async () => Promise.reject(new HttpError(503, "uji"));
    await expect(sync()).rejects.toThrow("uji");
    fake.batchGet = read;
    for (let row = 11; row <= end; row++) insertAt(row, `Isi ${row}`);
    await sync();
    await appRequest({ title: "Baris Setelah Ujung", submittedAt: "2025-12-05T03:00:00.000Z", publishDate: "2025-12-22" });
    const batchGet = fake.batchGet.bind(fake);
    fake.batchGet = async (sid, ranges, major) => {
      for (const r of ranges) if (r.includes(TAB)) expect(Number(r.match(/!A(\d+)/)?.[1] ?? 1)).toBeLessThanOrEqual(end);
      return batchGet(sid, ranges, major);
    };
    await sync();
    expect(titles()[end]).toBe("Baris Setelah Ujung");
  });

  it("keeps an edit saved in the app while the sync writes, and columns added by hand", async () => {
    const poster = await byTitle("Poster Lomba");
    const backend = store.backend;
    const grid = (await backend.read(["requests"])).requests!;
    const width = grid[0]!.length;
    await backend.write([{ type: "replace", tab: "requests", rows: grid.map((r, i) => [...Array.from({ length: width }, (_, c) => r[c] ?? ""), i ? "tangan" : "catatan_tangan"]) }]);
    await store.snapshot(true);
    fake.set(TAB, 9, COL["Status"]!, t("OnGoing"));
    const write = backend.write.bind(backend);
    backend.write = async (ops) => {
      if (ops.some((o) => o.tab === "requests")) {
        backend.write = write;
        await store.updateRequest(poster.id, null, (cur) => ({ next: { ...cur, notes: "Catatan penting" } }));
      }
      return write(ops);
    };
    await sync();
    backend.write = write;
    expect(await byTitle("Poster Lomba")).toMatchObject({ notes: "Catatan penting", status: "in_progress" });
    const after = (await backend.read(["requests"])).requests!;
    expect(after.slice(1).every((r) => r[width] === "tangan")).toBe(true);
  });

  it("lets an admin assign an imported request that has no brief", async () => {
    const poster = await byTitle("Poster Lomba");
    expect(poster.briefUrl).toBe("");
    expect((await patchRequest(store, admin, poster.id, { version: poster.version, designerId: admin.id })).designerId).toBe(admin.id);
  });
});

describe("more than one designer", () => {
  const TEAM = HEADERS.length; // "Tim Desain", added after the last column of the first block
  let second: User;

  beforeEach(async () => {
    await setup();
    const base = { phone: "", avatarUrl: "", picDepartments: [], lastLoginAt: "", sessionEpoch: 0 };
    second = await store.createUser({ ...base, email: "laras@dcm.test", name: "Ayu Dwi Laras Uji", role: "admin", status: "active", department: "DCM", teamRoles: ["design"] });
    const tab = fake.tab(CONTENT);
    tab.rows[5]![TEAM] = t("Tim Desain");
    tab.rules[TEAM] = { values: ["Naura", "Dwi Laras", "Kirana"], strict: false };
    // A sheet id of its own, so the dropdowns aren't served from an earlier test's cache.
    await store.saveSetting("org", { ...DEFAULT_ORG, sheetUrl: `https://docs.google.com/spreadsheets/d/1MatrixTeamSheet${String(n).padStart(4, "0")}00000000000000000000/edit` }, "test");
  });

  it("saves every designer picked in the app, the first one as lead", async () => {
    const poster = await byTitle("Poster Lomba");
    const saved = await patchRequest(store, admin, poster.id, { version: poster.version, designerIds: [second.id, admin.id] });
    expect(saved).toMatchObject({ designerId: second.id, designerName: second.name });
    expect(saved.designers?.map((d) => d.id)).toEqual([second.id, admin.id]);
    const acts = await store.activityFor(poster.id);
    expect(acts.some((a) => a.type === "assigned" && a.message.includes(`Desainer: ${second.name}, ${admin.name}`))).toBe(true);
    // An older client that sends one designerId replaces only the lead.
    const lead = await patchRequest(store, admin, poster.id, { version: saved.version, designerId: admin.id });
    expect(lead.designers?.map((d) => d.id)).toEqual([admin.id]);
    const back = await patchRequest(store, admin, poster.id, { version: lead.version, designerIds: [admin.id, second.id] });
    const swapped = await patchRequest(store, admin, poster.id, { version: back.version, designerId: second.id });
    expect(swapped.designers?.map((d) => d.id)).toEqual([second.id]);
  });

  it("takes several designers when a request is accepted", async () => {
    const made = await appRequest({});
    const done = await runAction(store, admin, made.id, { action: "accept", version: made.version, assign: { picId: admin.id, designerIds: [admin.id, second.id] } });
    expect(done.status).toBe("in_progress");
    expect(done.designers?.map((d) => d.id)).toEqual([admin.id, second.id]);
  });

  it("refuses a designer who isn't a DCM admin", async () => {
    const poster = await byTitle("Poster Lomba");
    await expect(patchRequest(store, admin, poster.id, { version: poster.version, designerIds: [admin.id, pj.id] })).rejects.toMatchObject({ status: 400 });
  });

  it("leaves an empty Tim Desain column alone on the first run", async () => {
    const status = await sync();
    expect(status.counts).toMatchObject({ linked: 5, pulled: 0, pushed: 0 });
    expect(fake.writes()).toBe(0);
    expect((await byTitle("Rekap Kegiatan Bulanan")).designerName).toBe("Naura");
    expect((await sync()).entries).toEqual([]);
  });

  it("reads the Tim Desain chips into the app", async () => {
    await sync();
    fake.set(CONTENT, 9, COL["PJ Desain"]!, t("Naura"));
    fake.set(CONTENT, 9, TEAM, t("Naura, Dwi Laras, Kirana"));
    await sync();
    const item = await byTitle("Poster Lomba");
    expect(item.designerId).toBe(admin.id);
    // "Dwi Laras" is part of one account's name; "Kirana" matches no account and keeps its name.
    expect(item.designers![0]).toEqual({ id: admin.id, name: "Naura" });
    expect(item.designers).toHaveLength(3);
    expect(item.designers).toEqual(expect.arrayContaining([{ id: second.id, name: second.name }, { id: "", name: "Kirana" }]));
    expect(fake.writes()).toBe(0);
    expect((await sync()).entries).toEqual([]);
  });

  it("writes the app's designers into Tim Desain with the dropdown's names", async () => {
    await sync();
    const poster = await byTitle("Poster Lomba");
    await patchRequest(store, admin, poster.id, { version: poster.version, designerIds: [admin.id, second.id] });
    const status = await sync();
    expect(status.counts.pushed).toBe(1);
    expect(fake.cell(CONTENT, 9, TEAM)?.v).toBe("Naura, Dwi Laras");
    expect(fake.cell(CONTENT, 9, COL["PJ Desain"]!)?.v).toBe("Naura");
    expect((await byTitle("Poster Lomba")).designers?.map((d) => d.id)).toEqual([admin.id, second.id]);
    expect((await sync()).entries).toEqual([]);
  });

  it("drops a designer taken out of Tim Desain and keeps the lead", async () => {
    await sync();
    const poster = await byTitle("Poster Lomba");
    await patchRequest(store, admin, poster.id, { version: poster.version, designerIds: [admin.id, second.id] });
    await sync();
    fake.set(CONTENT, 9, TEAM, t("Naura"));
    await sync();
    const item = await byTitle("Poster Lomba");
    expect(item.designers?.map((d) => d.id)).toEqual([admin.id]);
    expect(item.designerId).toBe(admin.id);
    expect((await sync()).entries).toEqual([]);
  });
});

describe("partial row writes", () => {
  it("joins neighbouring cells and leaves the others out", async () => {
    expect(cellRuns([[4, "e"], [1, "b"], [2, null], [7, 3]])).toEqual([{ col: 1, row: ["b", null] }, { col: 4, row: ["e"] }, { col: 7, row: [3] }]);
    const sent: unknown[] = [];
    const api = {
      meta: async () => ({ sheets: [{ properties: { sheetId: 5, title: "requests" } }] }),
      batchUpdate: async (_: string, r: unknown[]) => void sent.push(...r),
    } as unknown as ConstructorParameters<typeof SheetsBackend>[0];
    await new SheetsBackend(api, "sid").write([{ type: "cells", tab: "requests", rowNumber: 3, cells: [[1, "b"], [2, ""], [6, 9]] }]);
    expect(sent).toEqual([
      { updateCells: { start: { sheetId: 5, rowIndex: 2, columnIndex: 1 }, rows: [{ values: [{ userEnteredValue: { stringValue: "b" } }, {}] }], fields: "userEnteredValue" } },
      { updateCells: { start: { sheetId: 5, rowIndex: 2, columnIndex: 6 }, rows: [{ values: [{ userEnteredValue: { numberValue: 9 } }] }], fields: "userEnteredValue" } },
    ]);
  });
});

// The live matrix: Tim Desain sits right after PJ Desain, so it pushed every later block one
// column to the right, Google reports no dropdown for it (a multi-select), and PJ Desain is a strict
// dropdown of short names.
describe("Tim Desain laid out like the real matrix", () => {
  const LEAD = COL["PJ Desain"]!;
  const TEAM = LEAD + 1;
  const NEXT = B2 + 1; // where the second block starts once Tim Desain is in
  let laras: User;
  let kirana: User;

  const insertTeamColumn = () => {
    const tab = fake.tab(CONTENT);
    for (const row of tab.rows) if (row && row.length > TEAM) row.splice(TEAM, 0, { v: null });
    tab.rows[5]![TEAM] = t("Tim Desain");
    const strict = { values: ["Naura", "Fadli", "Dwi Laras", "None [Sosmed]"], strict: true };
    tab.rules = { ...contentRules(0), ...contentRules(NEXT), [LEAD]: strict, [NEXT + LEAD]: strict };
  };
  const addAdmin = (name: string) =>
    store.createUser({ phone: "", avatarUrl: "", picDepartments: [], lastLoginAt: "", sessionEpoch: 0, email: `${name.replace(/\W/g, "")}@dcm.test`, name, role: "admin", status: "active", department: "DCM", teamRoles: ["design"] });
  const ids = async (title: string) => (await byTitle(title)).designers?.map((d) => d.id);
  const assign = async (title: string, designerIds: string[]) => {
    const r = await byTitle(title);
    return patchRequest(store, admin, r.id, { version: r.version, designerIds });
  };
  const team = (row: number) => fake.cell(CONTENT, row, TEAM)?.v ?? "";
  const lead = (row: number) => fake.cell(CONTENT, row, LEAD)?.v ?? "";

  beforeEach(async () => {
    await setup();
    laras = await addAdmin("Ayu Dwi Laras Uji");
    kirana = await addAdmin("Kirana Uji"); // not in the dropdown
    await store.saveSetting("org", { ...DEFAULT_ORG, sheetUrl: `https://docs.google.com/spreadsheets/d/1MatrixRealSheet${String(n).padStart(4, "0")}00000000000000000000/edit` }, "test");
    await sync(); // linked before the column existed, as on the live site
  });

  it("takes in the new column without losing, moving or doubling a request", async () => {
    const before = await requests();
    insertTeamColumn();
    fake.set(CONTENT, 8, TEAM, t("Fadli, Dwi Laras"));
    const status = await sync();
    expect(status.counts).toMatchObject({ missing: 0, created: 0, appended: 0, conflicts: 0 });
    expect(fake.writes()).toBe(0);
    const after = await requests();
    expect(after.map((r) => [r.id, r.title, r.status, r.publishDate])).toEqual(before.map((r) => [r.id, r.title, r.status, r.publishDate]));
    expect((await byTitle("Ucapan Tahun Baru")).matrix).toMatchObject({ col: NEXT, row: 8, state: "linked" });
    const item = await byTitle("Rekap Kegiatan Bulanan");
    expect(item.designers?.map((d) => d.name)).toEqual(["Naura", "Fadli", laras.name].map((x) => expect.stringContaining(x)));
    expect((await sync()).entries).toEqual([]);
  });

  it("keeps two requests with the same title apart when a block shifts sideways", async () => {
    const twin = (row: number, date: string, status: string) =>
      line(["Cerita Alumni", "Cerita", "DCM", "Lia", null, ">>Link<<", "[IG] Story", d("2026-01-03"), d(date), status], B2).forEach((c, i) => c && fake.set(CONTENT, row, i, c));
    twin(10, "2026-01-20", "OnGoing");
    await sync();
    twin(9, "2026-02-11", "Done");
    await sync();
    const twins = async () => (await requests()).filter((r) => r.title === "Cerita Alumni").map((r) => [r.id, r.publishDate, r.status]);
    const before = await twins();
    expect(before).toHaveLength(2);
    insertTeamColumn();
    expect((await sync()).counts).toMatchObject({ pulled: 0, missing: 0, created: 0 });
    expect(await twins()).toEqual(before);
  });

  it("writes the short names when Google reports no dropdown for the column", async () => {
    insertTeamColumn();
    await sync();
    await assign("Poster Lomba", [admin.id, laras.id]);
    await sync();
    expect([lead(9), team(9)]).toEqual(["Naura", "Naura, Dwi Laras"]);
    expect((await sync()).entries).toEqual([]);
    expect(await ids("Poster Lomba")).toEqual([admin.id, laras.id]);
  });

  it("keeps the old lead in the team when the matrix swaps PJ Desain", async () => {
    insertTeamColumn();
    await sync();
    await assign("Poster Lomba", [admin.id, laras.id]);
    await sync();
    fake.set(CONTENT, 9, LEAD, t("Dwi Laras"));
    await sync();
    expect(await ids("Poster Lomba")).toEqual([laras.id, admin.id]);
    expect(team(9)).toBe("Naura, Dwi Laras");
    fake.set(CONTENT, 9, LEAD, { v: null });
    await sync();
    expect(new Set(await ids("Poster Lomba"))).toEqual(new Set([laras.id, admin.id]));
    expect(team(9)).toBe("Naura, Dwi Laras");
    expect((await sync()).entries).toEqual([]);
  });

  it("replaces the lead when only PJ Desain is filled in", async () => {
    insertTeamColumn();
    await sync();
    fake.set(CONTENT, 8, LEAD, t("Dwi Laras"));
    const status = await sync();
    expect(status.counts.conflicts).toBe(0);
    expect(await ids("Rekap Kegiatan Bulanan")).toEqual([laras.id]);
    fake.set(CONTENT, 8, LEAD, { v: null });
    await sync();
    expect(await ids("Rekap Kegiatan Bulanan")).toEqual([]);
  });

  it("keeps designers the dropdown doesn't have", async () => {
    insertTeamColumn();
    await sync();
    for (const wanted of [[admin.id, kirana.id], [laras.id, kirana.id], [kirana.id], [kirana.id, laras.id]]) {
      await assign("Poster Lomba", wanted);
      for (let i = 0; i < 3; i++) await sync();
      expect(await ids("Poster Lomba")).toEqual(wanted);
    }
    await appRequest({ title: "Dari Aplikasi", submittedAt: "2025-12-05T03:00:00.000Z", publishDate: "2025-12-22" });
    await assign("Dari Aplikasi", [admin.id, kirana.id]);
    for (let i = 0; i < 3; i++) await sync();
    expect(await ids("Dari Aplikasi")).toEqual([admin.id, kirana.id]);
  });

  it("clears both columns when the app takes every designer out", async () => {
    insertTeamColumn();
    await sync();
    await assign("Poster Lomba", [admin.id, laras.id]);
    await sync();
    await assign("Poster Lomba", []);
    await sync();
    expect([lead(9), team(9)]).toEqual(["", ""]);
    expect((await sync()).entries).toEqual([]);
    expect(await ids("Poster Lomba")).toEqual([]);
  });

  it("keeps the accounts when a short name stops pointing to one of them", async () => {
    insertTeamColumn();
    await sync();
    await assign("Poster Lomba", [admin.id, laras.id]);
    await sync();
    await addAdmin("Naura Dua");
    await addAdmin("Dwi Laras Kedua");
    expect((await sync()).counts).toMatchObject({ pulled: 0, pushed: 0 });
    expect(await ids("Poster Lomba")).toEqual([admin.id, laras.id]);
    await store.updateUser(laras.id, null, (cur) => ({ next: { ...cur, role: "requester" } }));
    expect((await sync()).counts).toMatchObject({ pulled: 0, pushed: 0 });
    fake.set(CONTENT, 9, TEAM, t("Naura, Dwi Laras, Fadli"));
    await sync();
    expect((await ids("Poster Lomba"))!.slice(0, 2)).toEqual([admin.id, laras.id]);
    expect((await byTitle("Poster Lomba")).designers).toHaveLength(3);
  });

  it("links PJ Desain to the same account as Tim Desain would", async () => {
    insertTeamColumn();
    await sync();
    fake.set(CONTENT, 9, LEAD, t("Dwi Laras"));
    await sync();
    expect((await byTitle("Poster Lomba")).designerId).toBe(laras.id);
  });

  it("survives a cell full of text and a comma in an account's name", async () => {
    insertTeamColumn();
    await sync();
    fake.set(CONTENT, 9, TEAM, t(Array.from({ length: 4000 }, (_, i) => `orang ${i}`).join(", ")));
    await sync();
    expect((await byTitle("Poster Lomba")).designers!.length).toBeLessThanOrEqual(100);
    expect((await sync()).entries).toEqual([]);
    const titled = await addAdmin("Tania Sari, S.Ds");
    fake.tab(CONTENT).rules = {};
    await store.saveSetting("org", { ...DEFAULT_ORG, sheetUrl: `https://docs.google.com/spreadsheets/d/1MatrixComma${String(n).padStart(4, "0")}000000000000000000000000/edit` }, "test");
    await assign("Live Report Kunjungan", [admin.id, titled.id]);
    for (let i = 0; i < 3; i++) await sync();
    expect(await ids("Live Report Kunjungan")).toEqual([admin.id, titled.id]);
  });
});
