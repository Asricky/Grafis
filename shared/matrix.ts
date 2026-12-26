// Two-way sync between the app and the Content Matrix ("Request Design" tabs).
//
// Everything here is pure: the server reads the sheet, `planMatrixSync` decides what changes on
// which side, and the server writes both. Each linked request keeps the values both sides had at
// the last sync (`MatrixLink.s` and `.a`), so a sync can tell which side changed a field since.
// A change on one side is copied to the other. When both sides changed the same field, the
// matrix wins.

import { FORMAT_BY_CODE, type Kind, type Status } from "./constants";
import { parseLooseDate, todayWIB, wibDateOf } from "./dates";
import {
  PLACEHOLDER,
  blockStarts,
  cellText,
  cellUrl,
  cleanName,
  departmentResolver,
  findHeaderRow,
  formatFromLegacy,
  headerField,
  isImportTab,
  parseContentMatrix,
  parsePrograms,
  type GridCell,
  type GridSheet,
  type MatrixField,
  type ProgramCandidate,
} from "./importer";
import type { Activity, Assignee, Program, RequestItem, User } from "./types";
import { designersOf, withDesigners } from "./workflow";

export type { MatrixField };

export const SYNC_FIELDS: readonly MatrixField[] = [
  "title",
  "program",
  "department",
  "pj",
  "brief",
  "format",
  "submitted",
  "publish",
  "status",
  "designer",
  "design_team",
  "social",
  "pic",
  "result",
  "post",
];

export const FIELD_NAME: Record<MatrixField, string> = {
  title: "judul",
  program: "proker",
  department: "divisi",
  pj: "nama PJ",
  brief: "link brief",
  format: "jenis konten",
  submitted: "tanggal pengajuan",
  publish: "tanggal tayang",
  status: "status",
  designer: "PJ desain",
  design_team: "tim desain",
  social: "PJ sosmed",
  pic: "PIC konten",
  result: "hasil desain",
  post: "link postingan",
};

/** Where a request sits in the matrix and what both sides held at the last sync. */
export interface MatrixLink {
  /** Spreadsheet id. A link to another spreadsheet counts as no link. */
  sid: string;
  tab: string;
  /** 0-based column where the row's block starts. */
  col: number;
  /** 1-based sheet row. */
  row: number;
  state: "linked" | "missing";
  /** The matrix's values at the last sync. */
  s: Partial<Record<MatrixField, string>>;
  /** The app's values at the last sync, only where they differ from `s`. */
  a?: Partial<Record<MatrixField, string>>;
  /** The status a request had before the sync cancelled it for a row gone from the matrix. */
  was?: Status;
  /** The sync emptied the row because the request was cancelled in the app. */
  cleared?: true;
  at: string;
}

export interface MatrixBlock {
  tab: string;
  kind: Kind;
  start: number;
  label: string;
  /** Months (1 to 12) the block's period label names, e.g. NOV - DES. */
  months: number[];
  /** 1-based sheet row of the header. */
  headerRow: number;
  cols: Partial<Record<MatrixField, number>>;
  monthFirst: boolean;
  /** 1-based sheet row of the last row with anything in it (the header row when empty). */
  lastRow: number;
  /** 0-based column just past the block's last header. */
  end: number;
}

export interface MatrixRow {
  tab: string;
  kind: Kind;
  /** Index into `MatrixSheet.blocks`. */
  block: number;
  col: number;
  row: number;
  cells: Partial<Record<MatrixField, GridCell>>;
  /** The import fingerprint of this row (`ImportCandidate.sourceRef`). */
  ref: string;
}

export interface MatrixSheet {
  sid: string;
  title: string;
  blocks: MatrixBlock[];
  rows: MatrixRow[];
  programs: ProgramCandidate[];
  warnings: string[];
}

/** A dropdown's choices, from the column's data validation. */
export interface MatrixOptions {
  values: string[];
  strict: boolean;
}

export const optionKey = (tab: string, col: number) => `${tab}|${col}`;

const rowKey = (tab: string, col: number, row: number) => `${tab}|${col}|${row}`;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const lower = (s: string) => norm(s).toLowerCase();

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2, peb: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, ags: 8, agus: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11, nop: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/** "NOV - DES" → [11, 12]; "DES - JAN" → [12, 1]; a single month → [m]. */
export function labelMonths(label: string): number[] {
  const found = (label.toLowerCase().match(/[a-z]+/g) ?? []).map((t) => MONTHS[t]).filter((m): m is number => !!m);
  if (!found.length) return [];
  const a = found[0]!;
  const b = found[found.length - 1]!;
  const out = [a];
  for (let m = a; m !== b && out.length < 12; ) {
    m = (m % 12) + 1;
    out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Reading


/**
 * The last row (1-based) the sync has to read in a tab, from its values read column by column.
 * Placeholders such as ">>Link<<" don't count: the matrix keeps them far below the last request,
 * and reading those rows as grid data costs more Worker CPU than the rest of the sync.
 */
export function lastUsedRow(tab: string, columns: unknown[][]): number {
  const used = (v: unknown) => {
    const t = v === null || v === undefined ? "" : String(v).trim();
    return !!t && !PLACEHOLDER.test(t);
  };
  const lastIn = (col: unknown[] | undefined, after: number) => {
    for (let r = (col?.length ?? 0) - 1; r > after; r--) if (used(col![r])) return r + 1;
    return 0;
  };
  const anyColumn = () => Math.max(1, ...columns.map((c) => lastIn(c, -1)));
  if (!tab.toLowerCase().includes("request")) return anyColumn();
  const top: GridCell[][] = Array.from({ length: 15 }, (_, r) => columns.map((col) => ({ v: (col?.[r] ?? null) as GridCell["v"] })));
  const headerIdx = findHeaderRow({ name: tab, rows: top });
  if (headerIdx < 0) return anyColumn();
  const header = top[headerIdx]!;
  const starts = blockStarts(header);
  let last = headerIdx + 1;
  starts.forEach((start, b) => {
    const end = Math.min(starts[b + 1] ?? header.length, start + 18);
    for (let c = start; c < end; c++) {
      const h = cellText(header[c]);
      if (h && headerField(h, c === start)) last = Math.max(last, lastIn(columns[c], headerIdx));
    }
  });
  return last;
}

/** Finds the blocks and request rows of the matrix's request tabs, plus the program list. */
export function readMatrix(
  sheets: GridSheet[],
  meta: { sid: string; title: string; departments?: { name: string; aliases: string[] }[] },
): MatrixSheet {
  const parsed = parseContentMatrix(sheets, { departments: meta.departments });
  const refs = new Map(parsed.candidates.map((c) => [rowKey(c.sheet, c.blockStart, c.rowNumber), c.sourceRef]));
  const resolveDept = departmentResolver(meta.departments);
  const out: MatrixSheet = { sid: meta.sid, title: meta.title, blocks: [], rows: [], programs: [], warnings: [...parsed.warnings] };

  for (const sheet of sheets) {
    if (!isImportTab(sheet.name)) continue;
    const name = sheet.name.toLowerCase();
    if (name.includes("list program")) {
      out.programs.push(...parsePrograms(sheet, resolveDept));
      continue;
    }
    if (!name.includes("request")) continue;
    const kind: Kind = /non\s*content/i.test(sheet.name) ? "non_content" : "content";
    const headerIdx = findHeaderRow(sheet);
    if (headerIdx < 0) continue;
    const header = sheet.rows[headerIdx] ?? [];
    const starts = blockStarts(header);
    starts.forEach((start, b) => {
      const end = Math.min(starts[b + 1] ?? header.length, start + 18);
      const cols: Partial<Record<MatrixField, number>> = {};
      let monthFirst = false;
      let width = 1;
      for (let c = start; c < end; c++) {
        const h = cellText(header[c]);
        if (!h) continue;
        width = c - start + 1;
        const f = headerField(h, c === start);
        if (f && cols[f] === undefined) cols[f] = c;
        if (f === "publish" && /mm\/dd/i.test(h)) monthFirst = true;
      }
      const label = cellText(sheet.rows[1]?.[start]) || `Blok ${b + 1}`;
      const blockIndex = out.blocks.length;
      const fieldCols = Object.values(cols);
      let lastRow = headerIdx + 1;
      for (let r = headerIdx + 1; r < sheet.rows.length; r++) {
        const row = sheet.rows[r] ?? [];
        const used = fieldCols.some((c) => {
          const t = cellText(row[c]);
          return !!t && !PLACEHOLDER.test(t);
        });
        if (used) lastRow = r + 1;
        const title = cellText(row[cols.title ?? start]);
        if (!title || PLACEHOLDER.test(title) || /^\[example\]/i.test(title)) continue;
        const cells: Partial<Record<MatrixField, GridCell>> = {};
        for (const f of SYNC_FIELDS) if (cols[f] !== undefined) cells[f] = row[cols[f]!];
        out.rows.push({ tab: sheet.name, kind, block: blockIndex, col: start, row: r + 1, cells, ref: refs.get(rowKey(sheet.name, start, r + 1)) ?? "" });
      }
      out.blocks.push({ tab: sheet.name, kind, start, label, months: labelMonths(label), headerRow: headerIdx + 1, cols, monthFirst, lastRow, end: start + width });
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Values on both sides, as comparable strings

type Resolve = (raw: string) => string | null;

export function statusCanon(raw: string): string {
  const t = raw.toLowerCase().replace(/[\s_-]+/g, "");
  if (!t) return "";
  if (t === "done" || t === "selesai") return "done";
  if (/^(ongoing|onprogress|inprogress|progress|proses|diproses)$/.test(t)) return "ongoing";
  if (/^(reject|rejected|ditolak|tolak)$/.test(t)) return "reject";
  if (t === "uploadonly") return "upload";
  if (/^(cancel|canceled|cancelled|batal|dibatalkan)$/.test(t)) return "cancel";
  return `other:${t}`;
}

const ACTIVE: Status[] = ["needs_brief", "in_progress", "in_review", "ready"];

function appStatusCanon(item: RequestItem): string {
  if (item.status === "done") return "done";
  if (item.status === "rejected") return "reject";
  if (item.status === "cancelled") return "cancel";
  if (item.service === "upload_only") return "upload";
  return item.status === "submitted" ? "" : "ongoing";
}

function dateCanon(cell: GridCell | undefined, monthFirst: boolean, withNote: boolean): string {
  const d = parseLooseDate(cell?.v ?? null, { monthFirst });
  if (d.precision === "empty") return "";
  if (!d.date) return `?${norm(d.raw).slice(0, 200)}`;
  const span = d.end ? `${d.date}..${d.end}` : d.date;
  const noted = withNote && (d.precision === "multi" || d.precision === "range");
  return noted ? `${span}|${norm(d.raw).slice(0, 200)}` : span;
}

function sheetCanon(row: MatrixRow, block: MatrixBlock, field: MatrixField, ctx: Pick<SyncContext, "resolveDept" | "users">): string {
  const cell = row.cells[field];
  const text = norm(cellText(cell));
  switch (field) {
    case "design_team": {
      // PJ Desain counts as part of the team, so a Tim Desain cell left empty (every row from
      // before the column existed) doesn't read as "no designers".
      return sheetTeam(ctx.users, cellText(row.cells.designer), text, []);
    }
    case "department":
      return text ? (ctx.resolveDept(text) ?? text) : "";
    case "brief":
    case "result":
    case "post":
      return cellUrl(cell);
    case "format":
      return text ? (formatFromLegacy(text) ?? `?${text.toLowerCase()}`) : "";
    case "submitted":
      return dateCanon(cell, false, false);
    case "publish":
      return dateCanon(cell, block.monthFirst, true);
    case "status":
      return statusCanon(text);
    case "designer":
    case "social":
    case "pic":
      return norm(cleanName(text));
    default:
      return PLACEHOLDER.test(text) ? "" : text;
  }
}

export interface SyncContext {
  appUrl: (id: string) => string;
  resolveDept: Resolve;
  users: User[];
  now: string;
  today: string;
}

function appCanon(item: RequestItem, field: MatrixField, ctx: SyncContext): string {
  switch (field) {
    case "title":
      return norm(item.title);
    case "program":
      return norm(item.program);
    case "department":
      return norm(item.department);
    case "pj":
      return norm(item.requesterName);
    case "brief":
      return item.briefUrl || (item.source === "app" ? ctx.appUrl(item.id) : "");
    case "format":
      return item.format;
    case "submitted":
      return wibDateOf(item.submittedAt);
    case "publish": {
      const span = item.publishDate ? (item.publishEnd ? `${item.publishDate}..${item.publishEnd}` : item.publishDate) : "";
      const note = norm(item.scheduleNote);
      if (!span) return note ? `?${note}` : "";
      return note ? `${span}|${note}` : span;
    }
    case "status":
      return appStatusCanon(item);
    case "designer":
      return norm(item.designerName);
    case "design_team":
      return teamCanon(ctx.users, designersOf(item));
    case "social":
      return norm(item.socialName);
    case "pic":
      return norm(item.picName);
    case "result":
      return item.resultUrl;
    case "post":
      return item.postUrl;
  }
}

/** A DCM member by name: the same full name, or else a unique first-name match. */
function staffByName(users: User[], name: string): User | undefined {
  const n = lower(name);
  if (!n) return undefined;
  const staff = users.filter((u) => u.role === "admin" && u.status === "active");
  const exact = staff.filter((u) => lower(u.name) === n);
  if (exact.length === 1) return exact[0];
  const first = staff.filter((u) => lower(u.name).split(" ")[0] === n.split(" ")[0]);
  return first.length === 1 && !n.includes(" ") ? first[0] : undefined;
}

// ---- Tim Desain ------------------------------------------------------------
// A multi-select dropdown of short names ("Dwi Laras", "Bima"), while accounts carry full names.
// Both sides compare as a set of accounts: "@<user id>" for a name that points to one DCM admin,
// "?<name>" for one that doesn't. Order doesn't count, so the app keeps its first designer. On the
// sheet the set is PJ Desain plus the Tim Desain chips.

/** Names read from one Tim Desain cell. Far above any real team: a pasted text must not grow past what one stored cell holds. */
const MAX_CHIPS = 50;

/** The chips of a multi-select cell. Sheets writes them as "A, B". */
export function chips(text: string): string[] {
  const names = text
    .split(/[,;\n]/)
    .map((c) => norm(cleanName(norm(c))))
    .filter(Boolean);
  return [...new Set(names)].slice(0, MAX_CHIPS);
}

/** A name's words. Commas split too: a chip can't hold one, an account ("Tania Sari, S.Ds") can. */
const words = (s: string) => lower(s).split(/[\s,;]+/).filter(Boolean);

/** Whether `short` is the full name or a run of whole words in it: "Dwi Laras" in "Ayu Dwi Laras Putri". */
export function nameHas(full: string, short: string): boolean {
  const f = words(full);
  const w = words(short);
  if (!w.length) return false;
  for (let i = 0; i + w.length <= f.length; i++) if (w.every((x, j) => f[i + j] === x)) return true;
  return false;
}

/** The DCM admin a chip names: the same full name, else the only one whose name holds it (designers first). */
export function staffByChip(users: User[], chip: string): User | undefined {
  const staff = users.filter((u) => u.role === "admin" && u.status === "active");
  const exact = staff.filter((u) => lower(u.name) === lower(chip));
  if (exact.length === 1) return exact[0];
  const runs = staff.filter((u) => nameHas(u.name, chip));
  if (runs.length === 1) return runs[0];
  const designers = runs.filter((u) => u.teamRoles.includes("design"));
  return designers.length === 1 ? designers[0] : undefined;
}

/** The account a designer's name points to, the way PJ Desain and Tim Desain are both read. */
function designerAccount(users: User[], name: string): User | undefined {
  return staffByName(users, name) ?? staffByChip(users, name);
}

/** How a designer compares: their account, or their name when it matches none. */
function teamKey(users: User[], d: Assignee): string {
  const id = d.id || designerAccount(users, d.name)?.id;
  return id ? `@${id}` : `?${norm(d.name)}`;
}

function teamCanon(users: User[], list: Assignee[]): string {
  return [...new Set(list.map((d) => teamKey(users, d)))].sort().join(",");
}

/**
 * The team a matrix row names: PJ Desain plus the Tim Desain chips. `known` are the request's own
 * designers, now and at the last sync. A chip that fits one of them means that person, so a second
 * "Naura" joining DCM or a designer leaving it doesn't read as an edit in the matrix.
 */
function sheetTeam(users: User[], lead: string, team: string, known: Assignee[]): string {
  const keyOf = (name: string) => {
    const fits = new Set(known.filter((d) => nameHas(d.name, name) || nameHas(users.find((u) => !!d.id && u.id === d.id)?.name ?? "", name)).map((d) => teamKey(users, d)));
    return fits.size === 1 ? [...fits][0]! : teamKey(users, { id: "", name });
  };
  const first = norm(cleanName(norm(lead)));
  return [...new Set([...(first ? [first] : []), ...chips(team)].map(keyOf))].sort().join(",");
}

/** The accounts named in stored team values ("@<id>"). */
function teamAccounts(users: User[], ...canons: Array<string | undefined>): Assignee[] {
  const ids = canons.flatMap((c) => (c ?? "").split(",")).filter((k) => k.startsWith("@")).map((k) => k.slice(1));
  return ids.map((id) => ({ id, name: users.find((u) => u.id === id)?.name ?? "" }));
}

/** The dropdown choice that stands for a designer: their full name, or the longest choice their name holds. */
function chipFor(d: Assignee, options: MatrixOptions | undefined): string | null {
  const values = options?.values ?? [];
  const exact = values.find((o) => lower(o) === lower(d.name));
  if (exact) return exact;
  const held = values.filter((o) => nameHas(d.name, o)).sort((a, b) => b.length - a.length);
  if (held[0]) return held[0];
  // A comma would read back as two people.
  return options?.strict ? null : norm(d.name.replace(/[,;]/g, " "));
}

const NAME_KEYS = {
  social: ["socialId", "socialName"],
  pic: ["picId", "picName"],
} as const;

/**
 * The change a matrix value makes to the request. An empty patch means the app can't hold it, or
 * holds it already. `hasTeam`: the row's block has a Tim Desain column.
 */
function toApp(item: RequestItem, field: MatrixField, value: string, ctx: SyncContext, hasTeam = false): Partial<RequestItem> {
  switch (field) {
    case "title":
      return value ? { title: value.slice(0, 200) } : {};
    case "program":
      return { program: value.slice(0, 140) };
    case "department":
      return value ? { department: value.slice(0, 60) } : {};
    case "pj":
      // A request made in the app keeps its PJ's account name.
      return item.requesterId ? {} : { requesterName: value.slice(0, 120) };
    case "brief":
      return value === ctx.appUrl(item.id) ? {} : { briefUrl: value };
    case "format": {
      const f = FORMAT_BY_CODE[value];
      return f && f.kind === item.kind ? { format: value } : {};
    }
    case "submitted":
      return /^\d{4}-\d{2}-\d{2}$/.test(value) ? { submittedAt: `${value}T01:00:00.000Z` } : {};
    case "publish": {
      if (!value) return { publishDate: "", publishEnd: "", scheduleNote: "" };
      if (value.startsWith("?")) return { publishDate: "", publishEnd: "", scheduleNote: value.slice(1) };
      const [span = "", note = ""] = value.split("|");
      const [date = "", end = ""] = span.split("..");
      return { publishDate: date, publishEnd: end, scheduleNote: note };
    }
    case "status":
      return statusToApp(item, value, ctx);
    case "designer": {
      // "PJ Desain" names the first designer; the rest of the team stays.
      const now = designersOf(item);
      const fits = now.filter((d) => nameHas(d.name, value));
      const id = (fits.length === 1 ? fits[0]!.id : "") || designerAccount(ctx.users, value)?.id || "";
      const lead: Assignee[] = value ? [{ id, name: value.slice(0, 120) }] : [];
      // With a Tim Desain column the old lead may still be on the team; that column decides.
      const rest = (hasTeam ? now : now.slice(1)).filter((d) => (d.id ? d.id !== id : lower(d.name) !== lower(value)));
      return designersPatch(item, [...lead, ...rest]);
    }
    case "design_team": {
      // Keep the app's order for designers still on the team, so its first designer stays first.
      const wanted = value
        ? value.split(",").map((t): Assignee => {
            if (t.startsWith("@")) {
              const u = ctx.users.find((x) => x.id === t.slice(1));
              return { id: t.slice(1), name: u?.name ?? "" };
            }
            return { id: "", name: t.slice(1) };
          })
        : [];
      // A chip that fits several accounts still stands for the ones already on the request.
      const same = (d: Assignee, w: Assignee) => teamKey(ctx.users, d) === teamKey(ctx.users, w) || (!w.id && nameHas(d.name, w.name));
      const kept = designersOf(item).filter((d) => wanted.some((w) => same(d, w)));
      const added = wanted.filter((w) => !kept.some((d) => same(d, w)));
      return designersPatch(item, [...kept, ...added]);
    }
    case "social":
    case "pic": {
      const [idKey, nameKey] = NAME_KEYS[field];
      const u = staffByName(ctx.users, value);
      return { [idKey]: u?.id ?? "", [nameKey]: value.slice(0, 120) } as Partial<RequestItem>;
    }
    case "result":
      return { resultUrl: value };
    case "post":
      return { postUrl: value };
  }
}

/** The fields that make `list` the request's designers; nothing when they already are. */
function designersPatch(item: RequestItem, list: Assignee[]): Partial<RequestItem> {
  const r = withDesigners(item, list);
  if (JSON.stringify(designersOf(r)) === JSON.stringify(designersOf(item))) return {};
  return { designerId: r.designerId, designerName: r.designerName, designers: r.designers ?? [] };
}

function statusToApp(item: RequestItem, value: string, ctx: SyncContext): Partial<RequestItem> {
  const to = (status: Status, extra: Partial<RequestItem> = {}): Partial<RequestItem> =>
    status === item.status ? extra : { status, statusAt: ctx.now, ...extra };
  switch (value) {
    case "done":
      return to("done", item.publishedAt ? {} : { publishedAt: item.publishDate || ctx.today });
    case "reject":
      return item.status === "cancelled" ? {} : to("rejected");
    case "cancel":
      return to("cancelled");
    case "ongoing":
      return ACTIVE.includes(item.status) ? {} : to("in_progress");
    case "upload": {
      const service = item.kind === "content" ? { service: "upload_only" as const } : {};
      return ACTIVE.includes(item.status) ? service : to("ready", service);
    }
    case "":
      return to("submitted");
    default:
      return {};
  }
}

// ---------------------------------------------------------------------------
// Values to write into the matrix

export type CellValue = { t: "text"; v: string } | { t: "link"; v: string; url: string } | { t: "date"; iso: string } | { t: "clear" };

export interface CellWrite {
  tab: string;
  row: number;
  col: number;
  value: CellValue;
  /** With a clear: how many cells from `col` on, to empty a whole request row. */
  span?: number;
}

const STATUS_TEXT: Record<string, string> = { done: "Done", ongoing: "OnGoing", reject: "Reject", upload: "Upload Only", cancel: "Cancel" };
export const APP_LINK_TEXT = "Lihat di DCM Workspace";

/** What to write for a field, and how the matrix will read it back. `skip` explains a value the
 *  matrix can't take (a strict dropdown without that choice). */
function sheetValue(
  item: RequestItem,
  field: MatrixField,
  options: MatrixOptions | undefined,
  ctx: SyncContext,
): { value: CellValue; canon: string } | { skip: string } {
  const a = appCanon(item, field, ctx);
  const clear = { value: { t: "clear" } as CellValue, canon: "" };
  const pick = (match: (o: string) => boolean, fallback: string | null, canonOf: (s: string) => string) => {
    const hit = options?.values.find(match);
    if (hit) return { value: { t: "text", v: hit } as CellValue, canon: canonOf(hit) };
    if (options?.strict || fallback === null) return { skip: `pilihan "${fallback ?? a}" tidak ada di dropdown ${FIELD_NAME[field]}` };
    return { value: { t: "text", v: fallback } as CellValue, canon: canonOf(fallback) };
  };
  switch (field) {
    case "title":
    case "program":
    case "pj":
      return a ? { value: { t: "text", v: a }, canon: a } : clear;
    case "department":
      if (!a) return clear;
      return pick((o) => lower(ctx.resolveDept(o) ?? o) === lower(a), a, (s) => ctx.resolveDept(norm(s)) ?? norm(s));
    case "brief":
    case "result":
    case "post":
      if (!a) return clear;
      return { value: { t: "link", v: a === ctx.appUrl(item.id) ? APP_LINK_TEXT : a, url: a }, canon: a };
    case "format": {
      const info = FORMAT_BY_CODE[a];
      if (!info) return clear;
      const preferred = options?.values.find((o) => info.legacy.some((l) => lower(l) === lower(o)));
      if (preferred) return { value: { t: "text", v: preferred }, canon: a };
      return pick((o) => formatFromLegacy(o) === a, info.legacy[0] ?? info.label, (s) => formatFromLegacy(s) ?? `?${lower(s)}`);
    }
    case "submitted":
      return a ? { value: { t: "date", iso: a }, canon: a } : clear;
    case "publish": {
      if (!item.publishDate && !item.scheduleNote) return clear;
      // Keep the matrix's own wording ("27-29 November 2025") while it still says the same dates.
      if (item.scheduleNote) {
        const again = parseLooseDate(item.scheduleNote);
        if (!item.publishDate || (again.date === item.publishDate && (again.end ?? "") === item.publishEnd)) {
          return { value: { t: "text", v: item.scheduleNote }, canon: dateCanon({ v: item.scheduleNote }, false, true) };
        }
      }
      return { value: { t: "date", iso: item.publishDate }, canon: item.publishDate };
    }
    case "status": {
      if (!a) return clear;
      const hit = options?.values.find((o) => statusCanon(o) === a) ?? (a === "cancel" ? options?.values.find((o) => statusCanon(o) === "reject") : undefined);
      if (hit) return { value: { t: "text", v: hit }, canon: statusCanon(hit) };
      if (options?.strict) return { skip: `status "${STATUS_TEXT[a]}" tidak ada di dropdown status` };
      return { value: { t: "text", v: STATUS_TEXT[a] ?? a }, canon: a };
    }
    case "design_team": {
      const team = designersOf(item);
      if (!team.length) return clear;
      const written: string[] = [];
      for (const d of team) {
        const chip = chipFor(d, options);
        if (chip === null) return { skip: `"${d.name}" tidak ada di dropdown ${FIELD_NAME[field]}` };
        if (!written.includes(chip)) written.push(chip);
      }
      // The planner works out how the row reads back (sheetTeam), since PJ Desain counts too.
      return { value: { t: "text", v: written.join(", ") }, canon: a };
    }
    case "designer": {
      if (!a) return clear;
      const chip = chipFor({ id: item.designerId, name: a }, options);
      if (chip === null) return { skip: `pilihan "${a}" tidak ada di dropdown ${FIELD_NAME[field]}` };
      return { value: { t: "text", v: chip }, canon: norm(cleanName(chip)) };
    }
    case "social":
    case "pic": {
      if (!a) return clear;
      const first = lower(a).split(" ")[0];
      return pick((o) => lower(o) === lower(a) || lower(o) === first, a, (s) => norm(cleanName(s)));
    }
  }
}

// ---------------------------------------------------------------------------
// Planning

export type SyncEntryType = "pull" | "push" | "new_app" | "new_sheet" | "missing" | "removed" | "found" | "conflict" | "issue" | "program";

export interface SyncEntry {
  type: SyncEntryType;
  requestId?: string;
  code?: string;
  title: string;
  detail: string;
}

export interface RequestUpdate {
  id: string;
  /** Version the plan was made from. */
  version: number;
  /** New field values, applied only where the stored value still equals `expect`. */
  set: Partial<RequestItem>;
  expect: Partial<RequestItem>;
  matrix: MatrixLink;
}

export interface SyncPlan {
  writes: CellWrite[];
  updates: RequestUpdate[];
  /** New requests from the matrix; the store gives them a code. */
  creates: RequestItem[];
  programs: Program[];
  activity: Activity[];
  entries: SyncEntry[];
  counts: { linked: number; pulled: number; pushed: number; created: number; appended: number; missing: number; removed: number; conflicts: number };
}

export interface PlanInput {
  sheet: MatrixSheet;
  options: Record<string, MatrixOptions>;
  requests: RequestItem[];
  users: User[];
  programs: Program[];
  departments: { name: string; aliases: string[] }[];
  /** Activity of one request, oldest first. Read only for requests imported before the sync ran. */
  activityOf: (requestId: string) => Activity[];
  appUrl: (id: string) => string;
  newId: () => string;
  now?: string;
}

export const MATRIX_ACTOR = { id: "matrix", name: "Content Matrix" };

function act(requestId: string, now: string, type: Activity["type"], message: string, extra: Partial<Activity> = {}): Activity {
  return { id: "", requestId, at: now, actorId: MATRIX_ACTOR.id, actorName: MATRIX_ACTOR.name, type, fromStatus: "", toStatus: "", message, meta: {}, ...extra };
}

/** Fields the app changed after a request was imported, read from its activity. */
function editedInApp(acts: Activity[]): Set<MatrixField> {
  const out = new Set<MatrixField>();
  const labels: Array<[string, MatrixField]> = [
    ["judul", "title"],
    ["proker", "program"],
    ["divisi", "department"],
    ["format", "format"],
    ["tanggal tayang", "publish"],
    ["tanggal selesai", "publish"],
    ["catatan jadwal", "publish"],
    ["link brief", "brief"],
    ["hasil desain", "result"],
    ["link postingan", "post"],
  ];
  for (const a of acts) {
    if (a.actorId === MATRIX_ACTOR.id) continue;
    if (["status", "delivered", "published", "revision"].includes(a.type)) out.add("status");
    if (a.type === "delivered") out.add("result");
    if (a.type === "published") out.add("post");
    if (a.type === "assigned") {
      if (a.message.includes("PIC:")) out.add("pic");
      if (a.message.includes("Desainer:")) {
        out.add("designer");
        out.add("design_team");
      }
      if (a.message.includes("Sosmed:")) out.add("social");
    }
    if (a.type === "edited") for (const [label, f] of labels) if (a.message.includes(label)) out.add(f);
  }
  return out;
}

function sameValues(a: Partial<RequestItem>, b: Partial<RequestItem>): boolean {
  return Object.keys(a).every((k) => JSON.stringify(a[k as keyof RequestItem]) === JSON.stringify(b[k as keyof RequestItem]));
}

function pickKeys<T extends object>(item: T, keys: string[]): Partial<T> {
  return Object.fromEntries(keys.map((k) => [k, item[k as keyof T]])) as Partial<T>;
}

function linkEquals(a: MatrixLink | null | undefined, b: MatrixLink): boolean {
  if (!a) return false;
  const strip = (l: MatrixLink) => JSON.stringify([l.sid, l.tab, l.col, l.row, l.state, l.s, l.a ?? {}]);
  return strip(a) === strip(b);
}

export function planMatrixSync(input: PlanInput): SyncPlan {
  const now = input.now ?? new Date().toISOString();
  const ctx: SyncContext = {
    appUrl: input.appUrl,
    resolveDept: departmentResolver(input.departments),
    users: input.users,
    now,
    today: todayWIB(new Date(now)),
  };
  const { sheet } = input;
  const plan: SyncPlan = {
    writes: [],
    updates: [],
    creates: [],
    programs: [],
    activity: [],
    entries: [],
    counts: { linked: 0, pulled: 0, pushed: 0, created: 0, appended: 0, missing: 0, removed: 0, conflicts: 0 },
  };
  const blockOf = (r: MatrixRow) => sheet.blocks[r.block]!;
  // Google reports no dropdown for a multi-select column: Tim Desain takes PJ Desain's choices then.
  const optionsOf = (b: MatrixBlock, f: MatrixField) => {
    const at = (field: MatrixField) => (b.cols[field] === undefined ? undefined : input.options[optionKey(b.tab, b.cols[field]!)]);
    return at(f) ?? (f === "design_team" ? at("designer") : undefined);
  };
  const fieldsOf = (b: MatrixBlock) => SYNC_FIELDS.filter((f) => b.cols[f] !== undefined);
  const byKey = new Map(sheet.rows.map((r) => [rowKey(r.tab, r.col, r.row), r]));
  // Where a link points. A column added to an earlier block pushes the later ones aside, so a link
  // to a column where no block starts any more means the block that starts nearest to it.
  const rowAt = (m: MatrixLink) => {
    const starts = sheet.blocks.filter((b) => b.tab === m.tab).map((b) => b.start);
    const near = starts.filter((s) => Math.abs(s - m.col) <= 7).sort((x, y) => Math.abs(x - m.col) - Math.abs(y - m.col))[0];
    return byKey.get(rowKey(m.tab, starts.includes(m.col) ? m.col : (near ?? m.col), m.row));
  };
  const claimed = new Map<MatrixRow, RequestItem>();
  const pairs: Array<{ item: RequestItem; row: MatrixRow; first: boolean }> = [];
  const lost: RequestItem[] = [];
  // The matching passes compare the same few values of every row many times: read each once.
  const canonCache = new Map<MatrixRow, Partial<Record<MatrixField, string>>>();
  const canonOf = (r: MatrixRow, f: MatrixField) => {
    let row = canonCache.get(r);
    if (!row) canonCache.set(r, (row = {}));
    return (row[f] ??= sheetCanon(r, blockOf(r), f, ctx));
  };
  const titleOf = (r: MatrixRow) => canonOf(r, "title");
  const deptOf = (r: MatrixRow) => canonOf(r, "department");
  const briefOf = (r: MatrixRow) => cellUrl(r.cells.brief);

  const linked: RequestItem[] = [];
  const unlinked: RequestItem[] = [];
  const elsewhere: RequestItem[] = [];
  for (const item of input.requests) {
    // A row emptied for a cancel in the app is gone for good: never match a row typed there later.
    if (item.matrix?.sid === sheet.sid && item.matrix.cleared) lost.push(item);
    else (!item.matrix ? unlinked : item.matrix.sid === sheet.sid ? linked : elsewhere).push(item);
  }

  // 1. Linked requests still at their row, with the same title or app link.
  let rest: RequestItem[] = [];
  for (const item of linked) {
    const m = item.matrix!;
    const row = rowAt(m);
    const title = row ? titleOf(row) : "";
    if (row && !claimed.has(row) && (briefOf(row) === input.appUrl(item.id) || (!!title && title === m.s.title))) {
      claimed.set(row, item);
      pairs.push({ item, row, first: false });
    } else rest.push(item);
  }

  // 2. Linked requests whose row moved (a row deleted or inserted above it, a sort, cut and paste).
  const free = () => sheet.rows.filter((r) => !claimed.has(r));
  const moved: RequestItem[] = [];
  for (const item of rest) {
    const m = item.matrix!;
    const pool = free().filter((r) => r.tab === m.tab);
    const hit =
      pool.find((r) => briefOf(r) === input.appUrl(item.id)) ??
      pool.find((r) => !!m.s.title && titleOf(r) === m.s.title && deptOf(r) === (m.s.department ?? "")) ??
      single(pool.filter((r) => !!m.s.title && titleOf(r) === m.s.title));
    if (hit) {
      claimed.set(hit, item);
      pairs.push({ item, row: hit, first: false });
    } else moved.push(item);
  }

  // 3. A title edited in place: the row at the same spot still matches most other values. Runs
  //    after the moves so a row that slid up into this spot is already taken by its own request.
  rest = [];
  for (const item of moved) {
    const m = item.matrix!;
    const row = rowAt(m);
    if (row && !claimed.has(row)) {
      const b = blockOf(row);
      const others: MatrixField[] = ["program", "department", "pj", "submitted", "publish", "format"];
      const same = others.filter((f) => m.s[f] && canonOf(row, f) === m.s[f]).length;
      if (same >= 4) {
        claimed.set(row, item);
        pairs.push({ item, row, first: false });
        continue;
      }
    }
    lost.push(item);
  }

  // 4. Requests without a link: earlier imports (by their fingerprint, or by division, PJ and
  //    dates when the title changed since), and app requests someone already typed into the
  //    matrix (by app link, or title and division).
  const toAppend: RequestItem[] = [];
  for (const item of unlinked) {
    const pool = free().filter((r) => r.kind === item.kind);
    const title = lower(item.title);
    const dept = lower(item.department);
    const pj = norm(item.requesterName);
    const publish = appCanon(item, "publish", ctx);
    const submitted = appCanon(item, "submitted", ctx);
    const sameDates = (r: MatrixRow) =>
      lower(deptOf(r)) === dept && norm(cellText(r.cells.pj)) === pj && canonOf(r, "publish") === publish && canonOf(r, "submitted") === submitted;
    const hit =
      (item.sourceRef ? pool.find((r) => r.ref === item.sourceRef) : undefined) ??
      pool.find((r) => briefOf(r) === input.appUrl(item.id)) ??
      single(pool.filter((r) => lower(titleOf(r)) === title && lower(deptOf(r)) === dept)) ??
      (item.source === "import" ? single(pool.filter(sameDates)) : undefined);
    if (hit) {
      claimed.set(hit, item);
      pairs.push({ item, row: hit, first: true });
    } else if (item.source === "app" && item.status !== "cancelled") toAppend.push(item);
  }

  // Requests that belong to another matrix (an earlier one, before the link changed) stay out of
  // this one: a title like "Rekap Kegiatan Bulanan" comes back every year. Only a row carrying the
  // request's own app link is theirs, as in a copy of the old matrix.
  for (const item of elsewhere) {
    const url = input.appUrl(item.id);
    const hit = free().find((r) => r.kind === item.kind && briefOf(r) === url);
    if (hit) {
      // The old link's values are still the right base: the copy holds the same row.
      claimed.set(hit, item);
      pairs.push({ item, row: hit, first: false });
    }
  }

  // 5. Merge each pair field by field.
  for (const { item, row, first } of pairs) mergePair(item, row, first);

  // 6. A request whose row is gone from the matrix is cancelled, once. The link keeps the status
  //    it had, so the row coming back restores it. One an admin reopened since goes back into the
  //    matrix as a new row, as does one whose row the sync emptied for a cancel in the app.
  for (const item of lost) {
    const m = item.matrix!;
    const active = item.status !== "cancelled" && item.status !== "rejected";
    if (m.state === "missing" && active && (m.was !== undefined || m.cleared)) {
      toAppend.push(item);
      continue;
    }
    const cancels = m.was === undefined && !m.cleared && active;
    if (m.state === "missing" && !cancels) continue;
    const next: MatrixLink = { ...m, state: "missing", at: now, ...(cancels ? { was: item.status } : {}) };
    plan.updates.push({
      id: item.id,
      version: item.version,
      set: cancels ? { status: "cancelled" } : {},
      expect: cancels ? { status: item.status } : {},
      matrix: next,
    });
    plan.activity.push(
      cancels
        ? act(item.id, now, "status", "Baris request ini dihapus dari Content Matrix, jadi request dibatalkan.", { fromStatus: item.status, toStatus: "cancelled" })
        : act(item.id, now, "edited", "Baris request ini tidak ditemukan lagi di Content Matrix."),
    );
    plan.entries.push({ type: "missing", requestId: item.id, code: item.code, title: item.title, detail: `Tidak ada lagi di tab ${m.tab}, baris ${m.row}${cancels ? ", request dibatalkan" : ""}` });
    plan.counts.missing++;
  }

  // 7. App requests the matrix doesn't have yet: a new row at the end of their period's block.
  const nextRow = new Map<number, number>();
  for (const item of toAppend) {
    const b = targetBlock(item);
    if (b < 0) {
      plan.entries.push({ type: "issue", requestId: item.id, code: item.code, title: item.title, detail: "Tidak ada tab Request di matrix untuk jenis request ini" });
      continue;
    }
    const block = sheet.blocks[b]!;
    const row = (nextRow.get(b) ?? Math.max(block.lastRow, block.headerRow)) + 1;
    nextRow.set(b, row);
    const s: Partial<Record<MatrixField, string>> = {};
    const a: Partial<Record<MatrixField, string>> = {};
    const written = { designer: "", design_team: "" };
    for (const f of fieldsOf(block)) {
      const out = sheetValue(item, f, optionsOf(block, f), ctx);
      if (!("skip" in out) && out.value.t === "text" && (f === "designer" || f === "design_team")) written[f] = out.value.v;
      const appValue = appCanon(item, f, ctx);
      if ("skip" in out) {
        s[f] = "";
        plan.entries.push({ type: "issue", requestId: item.id, code: item.code, title: item.title, detail: `Tidak ditulis: ${out.skip}` });
      } else {
        if (out.value.t !== "clear") plan.writes.push({ tab: block.tab, row, col: block.cols[f]!, value: out.value });
        s[f] = out.canon;
      }
      if (f === "design_team") s[f] = sheetTeam(ctx.users, written.designer, written.design_team, designersOf(item));
      if (appValue !== s[f]) a[f] = appValue;
    }
    const link: MatrixLink = { sid: sheet.sid, tab: block.tab, col: block.start, row, state: "linked", s, ...(Object.keys(a).length ? { a } : {}), at: now };
    const again = item.matrix?.sid === sheet.sid;
    plan.updates.push({ id: item.id, version: item.version, set: {}, expect: {}, matrix: link });
    if (again) plan.activity.push(act(item.id, now, "edited", "Request dibuka lagi, jadi barisnya ditambahkan lagi ke Content Matrix."));
    plan.entries.push({ type: "new_sheet", requestId: item.id, code: item.code, title: item.title, detail: `${again ? "Ditambahkan lagi" : "Ditambahkan"} ke ${block.tab}, blok ${block.label}, baris ${row}` });
    plan.counts.appended++;
  }

  // 8. Rows nobody claimed are new requests made in the matrix.
  for (const row of free()) createFrom(row);

  // 9. Programs the app doesn't know yet.
  const known = new Set(input.programs.map((p) => lower(p.name)));
  for (const p of sheet.programs) {
    if (!p.name || known.has(lower(p.name))) continue;
    known.add(lower(p.name));
    plan.programs.push({ id: input.newId().slice(0, 12), name: p.name, department: p.department, kind: p.kind, formats: p.formats, active: true, notes: "" });
    plan.entries.push({ type: "program", title: p.name, detail: `Proker baru dari matrix (${p.department || "tanpa divisi"})` });
  }

  plan.counts.linked = claimed.size;
  for (const a of plan.activity) a.id ||= input.newId();
  return plan;

  // ---- helpers ------------------------------------------------------------

  function single<T>(list: T[]): T | undefined {
    return list.length === 1 ? list[0] : undefined;
  }

  function targetBlock(item: RequestItem): number {
    const blocks = sheet.blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === item.kind);
    if (!blocks.length) return -1;
    const month = (d: string) => (d ? Number(d.slice(5, 7)) : 0);
    for (const m of [month(wibDateOf(item.submittedAt) || ctx.today), month(item.publishDate)]) {
      const hit = blocks.find(({ b }) => m && b.months.includes(m));
      if (hit) return hit.i;
    }
    return blocks[blocks.length - 1]!.i;
  }

  function mergePair(item: RequestItem, row: MatrixRow, first: boolean) {
    const block = blockOf(row);
    // A row back in the matrix undoes the cancel its removal caused, unless the status moved since.
    const restore = item.matrix?.state === "missing" && item.matrix.was && item.status === "cancelled" ? item.matrix.was : null;
    let working: RequestItem = restore ? { ...item, status: restore } : { ...item };
    const base = first ? firstBase(item, row) : { s: item.matrix!.s, a: item.matrix!.a ?? {} };
    const s: Partial<Record<MatrixField, string>> = {};
    const a: Partial<Record<MatrixField, string>> = {};
    const pulled: MatrixField[] = [];
    const pushed: MatrixField[] = [];
    const conflicts: MatrixField[] = [];
    let statusFrom: Status | null = null;
    const writesBefore = plan.writes.length;
    const entriesBefore = plan.entries.length;
    let appCancelled = false;
    // What PJ Desain says once this run's writes are in.
    let leadText = cellText(row.cells.designer);

    for (const f of fieldsOf(block)) {
      if (f === "design_team") {
        mergeTeam();
        continue;
      }
      const sv = sheetCanon(row, block, f, ctx);
      const av = appCanon(working, f, ctx);
      const sb = base.s[f] ?? "";
      const ab = base.a[f] ?? sb;
      const sheetChanged = sv !== sb;
      const appChanged = av !== ab;
      if (sheetChanged && (!appChanged || sv !== av)) {
        // The matrix changed (and wins a clash): copy its value into the app.
        const patch = toApp(working, f, sv, ctx, block.cols.design_team !== undefined);
        if (!sameValues(patch, working)) {
          if (f === "status" && patch.status && patch.status !== working.status) statusFrom = working.status;
          working = { ...working, ...patch };
          pulled.push(f);
        }
        if (appChanged && sv !== av) conflicts.push(f);
        s[f] = sv;
        const after = appCanon(working, f, ctx);
        if (after !== sv) a[f] = after;
      } else if (appChanged && !sheetChanged) {
        if (f === "status" && av === "cancel") appCancelled = true;
        // The app changed: write its value into the matrix.
        const out = sheetValue(working, f, optionsOf(block, f), ctx);
        if ("skip" in out) {
          plan.entries.push({ type: "issue", requestId: item.id, code: item.code, title: item.title, detail: `Tidak ditulis ke matrix: ${out.skip}` });
          s[f] = sv;
        } else {
          plan.writes.push({ tab: block.tab, row: row.row, col: block.cols[f]!, value: out.value });
          if (f === "designer") leadText = out.value.t === "text" ? out.value.v : "";
          s[f] = out.canon;
          pushed.push(f);
        }
        if (av !== s[f]) a[f] = av;
      } else {
        s[f] = sv;
        if (av !== sv) a[f] = av;
      }
    }

    const changedKeys = Object.keys(working).filter((k) => JSON.stringify(working[k as keyof RequestItem]) !== JSON.stringify(item[k as keyof RequestItem]));

    // Cancelled in the app: its row leaves the matrix, as if someone had deleted it there. Only the
    // block's own cells are emptied: another period's block may share the sheet row.
    if (appCancelled && !first) {
      plan.writes.length = writesBefore;
      plan.entries.length = entriesBefore;
      plan.writes.push({ tab: row.tab, row: row.row, col: block.start, span: block.end - block.start, value: { t: "clear" } });
      const gone: MatrixLink = { sid: sheet.sid, tab: row.tab, col: row.col, row: row.row, state: "missing", cleared: true, s, at: now };
      plan.updates.push({ id: item.id, version: item.version, set: pickKeys(working, changedKeys), expect: pickKeys(item, changedKeys), matrix: gone });
      plan.activity.push(act(item.id, now, "edited", "Request dibatalkan di aplikasi, jadi barisnya dikosongkan dari Content Matrix."));
      plan.entries.push({ type: "removed", requestId: item.id, code: item.code, title: item.title, detail: `Dikosongkan dari ${row.tab}, baris ${row.row}` });
      plan.counts.removed++;
      return;
    }

    const link: MatrixLink = { sid: sheet.sid, tab: row.tab, col: row.col, row: row.row, state: "linked", s, ...(Object.keys(a).length ? { a } : {}), at: now };
    const relinked = !linkEquals(item.matrix, link);
    if (!changedKeys.length && !relinked) return;
    plan.updates.push({ id: item.id, version: item.version, set: pickKeys(working, changedKeys), expect: pickKeys(item, changedKeys), matrix: link });

    if (item.matrix?.state === "missing") {
      plan.entries.push({ type: "found", requestId: item.id, code: item.code, title: item.title, detail: `Ditemukan lagi di ${row.tab}, baris ${row.row}${restore ? ", request aktif lagi" : ""}` });
    }
    if (restore) {
      plan.activity.push(
        act(item.id, now, "status", "Baris request ini ada lagi di Content Matrix, jadi request diaktifkan lagi.", { fromStatus: "cancelled", toStatus: working.status }),
      );
      statusFrom = null;
    }
    if (statusFrom) {
      plan.activity.push(
        act(item.id, now, "status", `Status diubah dari Content Matrix.`, { fromStatus: statusFrom, toStatus: working.status }),
      );
    }
    const others = pulled.filter((f) => f !== "status" || (!statusFrom && !restore));
    if (others.length) plan.activity.push(act(item.id, now, "edited", `Diperbarui dari Content Matrix: ${others.map((f) => FIELD_NAME[f]).join(", ")}.`));
    if (conflicts.length) {
      plan.activity.push(act(item.id, now, "edited", `Diubah di aplikasi dan di matrix sekaligus: ${conflicts.map((f) => FIELD_NAME[f]).join(", ")}. Nilai dari matrix yang dipakai.`));
      plan.entries.push({ type: "conflict", requestId: item.id, code: item.code, title: item.title, detail: conflicts.map((f) => FIELD_NAME[f]).join(", ") });
      plan.counts.conflicts += conflicts.length;
    }
    if (pulled.length) {
      plan.entries.push({ type: "pull", requestId: item.id, code: item.code, title: item.title, detail: `Dari matrix: ${pulled.map((f) => FIELD_NAME[f]).join(", ")}` });
      plan.counts.pulled++;
    }
    if (pushed.length) {
      plan.entries.push({ type: "push", requestId: item.id, code: item.code, title: item.title, detail: `Ke matrix: ${pushed.map((f) => FIELD_NAME[f]).join(", ")}` });
      plan.counts.pushed++;
    }

    /**
     * The team is read from two cells, PJ Desain and Tim Desain, so it can't be merged like the
     * other fields: this run may already have pulled or written PJ Desain. Changes are judged
     * against the request as it was, and the new base is what both cells say after the writes.
     */
    function mergeTeam() {
      const f = "design_team";
      const cell = cellText(row.cells[f]);
      const known = [...designersOf(item), ...teamAccounts(ctx.users, base.s[f], base.a[f])];
      const read = (lead: string, team: string) => sheetTeam(ctx.users, lead, team, known);
      const sv = read(cellText(row.cells.designer), cell);
      const av = appCanon(item, f, ctx);
      let sb = base.s[f];
      let ab = base.a[f] ?? sb;
      if (sb === undefined) {
        // Linked before the matrix had this column: only a filled-in cell says something new.
        const fresh = chips(cell).length > 0 && sv !== av;
        sb = fresh ? "\u0000sheet" : sv;
        ab = fresh || sv === av ? av : "\u0000app";
      }
      let text = cell;
      if (sv !== sb) {
        const target = read(leadText, cell);
        const patch = toApp(working, f, target, ctx);
        if (!sameValues(patch, working)) {
          working = { ...working, ...patch };
          pulled.push(f);
        }
        if (av !== ab && target !== av) conflicts.push(f);
      } else if (av !== ab) {
        const out = sheetValue(working, f, optionsOf(block, f), ctx);
        if ("skip" in out) {
          plan.entries.push({ type: "issue", requestId: item.id, code: item.code, title: item.title, detail: `Tidak ditulis ke matrix: ${out.skip}` });
        } else {
          plan.writes.push({ tab: block.tab, row: row.row, col: block.cols[f]!, value: out.value });
          text = out.value.t === "text" ? out.value.v : "";
          pushed.push(f);
        }
      }
      known.push(...designersOf(working));
      s[f] = read(leadText, text);
      const after = appCanon(working, f, ctx);
      if (after !== s[f]) a[f] = after;
      // A team pulled in can bring a new first designer. That isn't an app edit to write to PJ Desain.
      if (pulled.includes(f) && s.designer !== undefined) {
        const first = appCanon(working, "designer", ctx);
        if (first !== s.designer) a.designer = first;
        else delete a.designer;
      }
    }
  }

  /**
   * The starting point for a request linked for the first time. Both sides count as in step,
   * except fields where one side moved on since the import: fields the app edited (by its
   * activity) go to the matrix, and fields where the matrix now says something else than the
   * app's copy (with no app edit) come to the app.
   */
  function firstBase(item: RequestItem, row: MatrixRow) {
    const block = blockOf(row);
    const edited = item.version > 1 ? editedInApp(input.activityOf(item.id)) : new Set<MatrixField>();
    const s: Partial<Record<MatrixField, string>> = {};
    const a: Partial<Record<MatrixField, string>> = {};
    for (const f of fieldsOf(block)) {
      const sv = f === "design_team" ? sheetTeam(ctx.users, cellText(row.cells.designer), cellText(row.cells[f]), designersOf(item)) : sheetCanon(row, block, f, ctx);
      const av = appCanon(item, f, ctx);
      s[f] = sv;
      a[f] = av;
      if (sv === av) continue;
      if (edited.has(f)) a[f] = "\u0000app";
      else if (!sameValues(toApp(item, f, sv, ctx), item)) s[f] = "\u0000sheet";
    }
    return { s, a };
  }

  function createFrom(row: MatrixRow) {
    const block = blockOf(row);
    const get = (f: MatrixField) => sheetCanon(row, block, f, ctx);
    const title = get("title");
    if (!title) return;
    const kind = row.kind;
    const deptRaw = norm(cellText(row.cells.department));
    const department = get("department") || deptRaw;
    const formatCode = get("format");
    const format = FORMAT_BY_CODE[formatCode]?.kind === kind ? formatCode : kind === "content" ? "ig_feed" : "other";
    const pjName = norm(cellText(row.cells.pj));
    // A PJ with this exact name in the same division owns it, so it shows up as theirs.
    const owners = input.users.filter((u) => u.role === "requester" && lower(u.name) === lower(pjName) && lower(u.department) === lower(department));
    const owner = owners.length === 1 ? owners[0] : undefined;
    const submitted = get("submitted");
    const item: RequestItem = {
      id: input.newId(),
      code: "",
      title: title.slice(0, 200),
      program: get("program").slice(0, 140),
      department: department.slice(0, 60),
      kind,
      service: "design",
      format,
      slidesCount: null,
      publishDate: "",
      publishEnd: "",
      publishTime: "",
      scheduleNote: "",
      briefUrl: get("brief"),
      briefText: "",
      slides: [],
      caption: "",
      assetsUrl: "",
      references: [],
      notes: "",
      status: "submitted",
      statusAt: now,
      requesterId: owner?.id ?? "",
      requesterName: (owner?.name ?? pjName).slice(0, 120),
      requesterEmail: owner?.email ?? "",
      picId: "",
      picName: "",
      designerId: "",
      designerName: "",
      designers: [],
      socialId: "",
      socialName: "",
      resultUrl: get("result"),
      resultNote: "",
      postUrl: get("post"),
      publishedAt: "",
      designRevisions: 0,
      copyRevisions: 0,
      policyFlags: [],
      submittedAt: /^\d{4}-\d{2}-\d{2}$/.test(submitted) ? `${submitted}T01:00:00.000Z` : now,
      createdAt: now,
      updatedAt: now,
      version: 1,
      source: "matrix",
      sourceRef: row.ref,
      matrix: null,
    };
    let working = { ...item, ...toApp(item, "publish", get("publish"), ctx) };
    working = { ...working, ...toApp(working, "status", get("status"), ctx) };
    for (const f of ["designer", "design_team", "social", "pic"] as const) if (get(f)) working = { ...working, ...toApp(working, f, get(f), ctx) };
    working.statusAt = now;

    const s: Partial<Record<MatrixField, string>> = {};
    const a: Partial<Record<MatrixField, string>> = {};
    for (const f of fieldsOf(block)) {
      s[f] = get(f);
      const av = appCanon(working, f, ctx);
      if (av !== s[f]) a[f] = av;
    }
    working.matrix = { sid: sheet.sid, tab: row.tab, col: row.col, row: row.row, state: "linked", s, ...(Object.keys(a).length ? { a } : {}), at: now };
    plan.creates.push(working);
    plan.activity.push(act(working.id, now, "imported", "Masuk dari Content Matrix.", { toStatus: working.status }));
    plan.entries.push({ type: "new_app", requestId: working.id, title: working.title, detail: `Baru dari ${row.tab}, baris ${row.row}` });
    plan.counts.created++;
  }
}

export interface SyncSettings {
  enabled: boolean;
  at: string;
  by: string;
}

/** The outcome of one sync run, kept in settings for the admin page. */
export interface SyncStatus {
  at: string;
  ok: boolean;
  dryRun: boolean;
  manual: boolean;
  title: string;
  error?: string;
  /** Set when an automatic run stopped because it would change a lot at once. */
  needsConfirm?: string;
  counts: SyncPlan["counts"];
  writes: number;
  entries: SyncEntry[];
}

/** How each kind of change reads in the sync report. */
export const SYNC_ENTRY_LABEL: Record<SyncEntryType, string> = {
  pull: "Dari matrix",
  push: "Ke matrix",
  new_app: "Request baru dari matrix",
  new_sheet: "Ditambahkan ke matrix",
  missing: "Hilang dari matrix",
  removed: "Dihapus dari matrix",
  found: "Ditemukan lagi",
  conflict: "Bentrok, matrix dipakai",
  issue: "Perlu dicek",
  program: "Proker baru",
};

