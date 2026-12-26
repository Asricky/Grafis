// Content Matrix importer. Works on a plain cell grid, so the same code handles an uploaded .xlsx
// (parsed in the browser) and a Google Sheet read through the Sheets API.
//
// Layout of the "Request Design" tabs: row 2 holds period labels ("NOV - DES"), row 6 the headers,
// data starts on row 7, and five two-month blocks sit side by side. Header names locate the columns,
// so inserted or reordered columns still import. Phone-number columns are never read.

import { DEFAULT_DEPARTMENTS, FORMATS, type Kind, type Status } from "./constants";
import { parseLooseDate } from "./dates";
import { isHttpsUrl } from "./links";
import type { ImportRow } from "./schemas";

export interface GridCell {
  v: string | number | boolean | null;
  link?: string;
}
export interface GridSheet {
  name: string;
  rows: GridCell[][];
}

export interface ImportCandidate extends ImportRow {
  sheet: string;
  period: string;
  rowNumber: number;
  /** 0-based column where the row's block starts: several blocks share a sheet row. */
  blockStart: number;
  statusRaw: string;
  formatRaw: string;
  departmentRaw: string;
  issues: string[];
}

export interface ProgramCandidate {
  name: string;
  department: string;
  kind: "routine" | "event";
  formats: string;
}

export interface ImportResult {
  candidates: ImportCandidate[];
  programs: ProgramCandidate[];
  sheets: string[];
  skippedExamples: number;
  warnings: string[];
}

export const cellText = (c: GridCell | undefined): string => (c?.v == null ? "" : String(c.v).trim());

export function cellUrl(c: GridCell | undefined): string {
  if (!c) return "";
  if (c.link && isHttpsUrl(c.link)) return c.link;
  const t = cellText(c);
  if (isHttpsUrl(t)) return t;
  const embedded = t.match(/https:\/\/\S+/)?.[0];
  return embedded && isHttpsUrl(embedded) ? embedded : "";
}

/** FNV-1a, enough to fingerprint rows for duplicate detection. */
export function fingerprint(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function departmentResolver(departments: { name: string; aliases: string[] }[] = []) {
  const map = new Map<string, string>();
  for (const d of [...DEFAULT_DEPARTMENTS, ...departments]) {
    map.set(d.name.toLowerCase(), d.name);
    for (const a of d.aliases) map.set(a.toLowerCase(), d.name);
  }
  return (raw: string): string | null => map.get(raw.trim().toLowerCase()) ?? null;
}

export function formatFromLegacy(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  for (const f of FORMATS) {
    if (f.legacy.some((l) => l.toLowerCase() === t) || f.label.toLowerCase() === t || f.code === t) return f.code;
  }
  if (t.includes("carousel") || t.includes("feed")) return "ig_feed";
  if (t.includes("story")) return "ig_story";
  if (t.includes("reel")) return "ig_reels";
  if (t.includes("live")) return "live_report";
  if (t.includes("sertif")) return "certificate";
  return null;
}

function mapStatus(raw: string): { status: Status; uploadOnly: boolean; known: boolean } {
  const t = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (t === "done") return { status: "done", uploadOnly: false, known: true };
  if (t === "ongoing") return { status: "in_progress", uploadOnly: false, known: true };
  if (t === "reject" || t === "rejected") return { status: "rejected", uploadOnly: false, known: true };
  if (t === "uploadonly") return { status: "ready", uploadOnly: true, known: true };
  return { status: "submitted", uploadOnly: false, known: false };
}

export type MatrixField =
  | "title"
  | "program"
  | "department"
  | "pj"
  | "brief"
  | "format"
  | "submitted"
  | "publish"
  | "status"
  | "designer"
  /** "Tim Desain": every designer, a multi-select dropdown ("Bima, Dwi Laras"). */
  | "design_team"
  | "social"
  | "result"
  | "post"
  | "pic";

export function headerField(header: string, isFirst: boolean): MatrixField | null {
  const h = header.toLowerCase();
  if (isFirst) return "title";
  if (/phone|nomor|no\.? ?hp|whatsapp/.test(h)) return null;
  if (h.startsWith("judul")) return "title";
  if (h.startsWith("nama proker")) return "program";
  if (h.startsWith("nama departemen") || h === "departemen") return "department";
  if (h.startsWith("nama pj")) return "pj";
  if (h.includes("link brief") || h.includes("copywriting")) return "brief";
  if (h.startsWith("jenis konten") || h === "format") return "format";
  if (h.includes("tanggal pengajuan")) return "submitted";
  if (h.includes("tanggal posting") || h.includes("tanggal upload")) return "publish";
  if (h.startsWith("status")) return "status";
  if (h.includes("tim desain")) return "design_team";
  if (h.includes("pj desain")) return "designer";
  if (h.includes("pj sosmed")) return "social";
  if (h.includes("hasil desain")) return "result";
  if (h.includes("link postingan")) return "post";
  if (h.includes("pj content")) return "pic";
  return null;
}

export function findHeaderRow(sheet: GridSheet): number {
  for (let r = 0; r < Math.min(sheet.rows.length, 15); r++) {
    const row = sheet.rows[r] ?? [];
    const hits = row.filter((c) => /^(judul konten|nama proker|nama departemen|status)/i.test(cellText(c))).length;
    if (hits >= 3) return r;
  }
  return -1;
}

export function blockStarts(header: GridCell[]): number[] {
  const starts: number[] = [];
  for (let c = 0; c < header.length; c++) {
    const t = cellText(header[c]).toLowerCase();
    const next = cellText(header[c + 1]).toLowerCase();
    if (t.startsWith("judul konten") || (t.startsWith("nama proker") && next.startsWith("nama departemen"))) {
      if (!starts.length || c - starts[starts.length - 1]! > 3) starts.push(c);
    }
  }
  return starts;
}

/**
 * Tabs worth reading: the request tabs and the program list. "Rules Request Content" and
 * "Flow Request Content" describe the process and hold no rows, so they are left out.
 */
export function isImportTab(name: string): boolean {
  return /request|list program/i.test(name) && !/\b(rules?|flow|aturan|alur)\b/i.test(name);
}

export const PLACEHOLDER = /^(>+\s*link\s*<+|link|here|klik here!?|-+|—)$/i;

export function parseContentMatrix(
  sheets: GridSheet[],
  opts: { departments?: { name: string; aliases: string[] }[]; existingRefs?: Set<string> } = {},
): ImportResult {
  const resolveDept = departmentResolver(opts.departments);
  const result: ImportResult = { candidates: [], programs: [], sheets: sheets.map((s) => s.name), skippedExamples: 0, warnings: [] };
  const seen = new Set<string>();

  for (const sheet of sheets) {
    if (!isImportTab(sheet.name)) continue;
    const lower = sheet.name.toLowerCase();
    if (lower.includes("list program")) {
      result.programs.push(...parsePrograms(sheet, resolveDept));
      continue;
    }
    if (!lower.includes("request")) continue;
    const kind: Kind = /non\s*content/i.test(sheet.name) ? "non_content" : "content";
    const headerRow = findHeaderRow(sheet);
    if (headerRow < 0) {
      result.warnings.push(`Header tidak ditemukan di tab "${sheet.name}".`);
      continue;
    }
    const header = sheet.rows[headerRow] ?? [];
    const starts = blockStarts(header);
    starts.forEach((start, b) => {
      const end = Math.min(starts[b + 1] ?? header.length, start + 18);
      const cols = new Map<MatrixField, number>();
      let monthFirst = false;
      for (let c = start; c < end; c++) {
        const h = cellText(header[c]);
        if (!h) continue;
        const f = headerField(h, c === start);
        if (f && !cols.has(f)) cols.set(f, c);
        if (f === "publish" && /mm\/dd/i.test(h)) monthFirst = true;
      }
      const period = cellText(sheet.rows[1]?.[start]) || `Blok ${b + 1}`;
      for (let r = headerRow + 1; r < sheet.rows.length; r++) {
        const row = sheet.rows[r] ?? [];
        const get = (f: MatrixField) => (cols.has(f) ? row[cols.get(f)!] : undefined);
        const title = cellText(get("title"));
        if (!title || PLACEHOLDER.test(title)) continue;
        if (/^\[example\]/i.test(title)) {
          result.skippedExamples++;
          continue;
        }
        const issues: string[] = [];
        const departmentRaw = cellText(get("department"));
        const department = resolveDept(departmentRaw);
        if (!department) issues.push(departmentRaw ? `Departemen "${departmentRaw}" tidak dikenal` : "Departemen kosong");

        const formatRaw = cellText(get("format"));
        let format = formatFromLegacy(formatRaw);
        if (!format) {
          issues.push(formatRaw ? `Format "${formatRaw}" tidak dikenal` : "Format kosong");
          format = kind === "content" ? "ig_feed" : "other";
        } else if (FORMATS.find((f) => f.code === format)?.kind !== kind) {
          format = kind === "content" ? "ig_feed" : "other";
          issues.push(`Format "${formatRaw}" tidak cocok dengan tab`);
        }

        const statusRaw = cellText(get("status"));
        const st = mapStatus(statusRaw);
        if (!st.known) issues.push(statusRaw ? `Status "${statusRaw}" tidak dikenal` : "Status kosong");

        const submitted = parseLooseDate(get("submitted")?.v ?? null);
        const publish = parseLooseDate(get("publish")?.v ?? null, { monthFirst });
        if (!publish.date) issues.push(publish.raw ? `Tanggal tayang "${publish.raw}" tidak terbaca` : "Tanggal tayang kosong");
        if (publish.precision === "ambiguous") issues.push("Tanggal tayang bisa DD/MM atau MM/DD");
        if (submitted.precision === "ambiguous") issues.push("Tanggal pengajuan bisa DD/MM atau MM/DD");
        if (publish.date && submitted.date && publish.date < submitted.date) issues.push("Tanggal tayang sebelum tanggal pengajuan");

        const scheduleNote =
          publish.precision === "multi" || publish.precision === "range" || publish.precision === "unknown"
            ? publish.raw.slice(0, 200)
            : "";

        const ref = "cm:" + fingerprint([kind, title.toLowerCase().replace(/\s+/g, " "), (department ?? departmentRaw).toLowerCase(), publish.raw].join("|"));
        if (seen.has(ref)) issues.push("Duplikat di file ini");
        if (opts.existingRefs?.has(ref)) issues.push("Sudah pernah diimpor");
        seen.add(ref);

        const uploadOnly = st.uploadOnly || /desain sendiri/i.test(title);
        result.candidates.push({
          sourceRef: ref,
          kind,
          service: uploadOnly && kind === "content" ? "upload_only" : "design",
          format,
          title: title.slice(0, 200),
          program: cellText(get("program")).slice(0, 140),
          department: department ?? departmentRaw.slice(0, 60),
          requesterName: cellText(get("pj")).slice(0, 120),
          briefUrl: cellUrl(get("brief")),
          submittedAt: submitted.date ?? "",
          publishDate: publish.date ?? "",
          publishEnd: publish.end ?? "",
          scheduleNote,
          status: st.status,
          designerName: cleanName(cellText(get("designer"))),
          socialName: cleanName(cellText(get("social"))),
          picName: cleanName(cellText(get("pic"))),
          resultUrl: cellUrl(get("result")),
          postUrl: cellUrl(get("post")),
          sheet: sheet.name,
          period,
          rowNumber: r + 1,
          blockStart: start,
          statusRaw,
          formatRaw,
          departmentRaw,
          issues,
        });
      }
    });
  }
  return result;
}

export function cleanName(name: string): string {
  if (/^none/i.test(name) || name === "-") return "";
  return name.slice(0, 120);
}

export function parsePrograms(sheet: GridSheet, resolveDept: (raw: string) => string | null): ProgramCandidate[] {
  const out: ProgramCandidate[] = [];
  let section: "routine" | "event" | null = null;
  let nameCol = -1;
  let deptCol = -1;
  let formatCol = -1;
  for (const row of sheet.rows) {
    const texts = row.map((c) => cellText(c));
    const nameIdx = texts.findIndex((t) => /^nama proker$/i.test(t));
    if (nameIdx >= 0) {
      const label = texts.slice(0, nameIdx).join(" ").toLowerCase();
      section = label.includes("tidak rutin") ? "event" : "routine";
      nameCol = nameIdx;
      deptCol = texts.findIndex((t) => /^departemen$/i.test(t));
      formatCol = texts.findIndex((t) => /^jenis konten$/i.test(t));
      continue;
    }
    if (!section || nameCol < 0) continue;
    const name = texts[nameCol] ?? "";
    if (!name) continue;
    const deptRaw = deptCol >= 0 ? (texts[deptCol] ?? "") : "";
    out.push({
      name: name.slice(0, 120),
      department: resolveDept(deptRaw) ?? deptRaw,
      kind: section,
      formats: formatCol >= 0 ? (texts[formatCol] ?? "").slice(0, 120) : "",
    });
  }
  return out;
}

/** Converts the JSON of `spreadsheets.get?includeGridData=true` into grid sheets. */
export function gridFromSheetsApi(payload: unknown): GridSheet[] {
  const sheets = (payload as { sheets?: unknown[] })?.sheets ?? [];
  return sheets.map((s) => {
    const sheet = s as {
      properties?: { title?: string };
      data?: Array<{
        startRow?: number;
        startColumn?: number;
        rowData?: Array<{
          values?: Array<{
            formattedValue?: string;
            effectiveValue?: { numberValue?: number; stringValue?: string; boolValue?: boolean };
            effectiveFormat?: { numberFormat?: { type?: string } };
            hyperlink?: string;
            textFormatRuns?: Array<{ format?: { link?: { uri?: string } } }>;
            chipRuns?: Array<{ chip?: { richLinkProperties?: { uri?: string } } }>;
          }>;
        }>;
      }>;
    };
    const rows: GridCell[][] = [];
    for (const block of sheet.data ?? []) {
      const r0 = block.startRow ?? 0;
      const c0 = block.startColumn ?? 0;
      (block.rowData ?? []).forEach((rd, i) => {
        const row = (rows[r0 + i] ??= []);
        (rd.values ?? []).forEach((cell, j) => {
          const type = cell.effectiveFormat?.numberFormat?.type;
          const isDateCell = type === "DATE" || type === "DATE_TIME";
          const num = cell.effectiveValue?.numberValue;
          const v: GridCell["v"] =
            isDateCell && typeof num === "number" ? num : (cell.formattedValue ?? null);
          // A link typed as text, a link on part of the text, or a smart chip (a Docs or Drive file).
          const link =
            cell.hyperlink ??
            cell.textFormatRuns?.find((t) => t.format?.link?.uri)?.format?.link?.uri ??
            cell.chipRuns?.find((c) => c.chip?.richLinkProperties?.uri)?.chip?.richLinkProperties?.uri;
          row[c0 + j] = link ? { v, link } : { v };
        });
      });
    }
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];
    return { name: sheet.properties?.title ?? "Sheet", rows };
  });
}
