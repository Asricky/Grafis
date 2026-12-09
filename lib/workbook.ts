import { unzipSync } from "fflate";
import { XMLParser } from "fast-xml-parser";
import { createHash } from "node:crypto";
type Cell = { value: string; formula: boolean; style: number };
export type ImportCandidate = {
  key: string;
  sheet: string;
  block: number;
  row: number;
  fingerprint: string;
  kind: string;
  format: string;
  rawStatus: string;
  rawDate: string;
  datePrecision: string;
  issues: string[];
};
export type WorkbookReport = {
  hash: string;
  parserVersion: 1;
  dateSystem: "1900" | "1904";
  validations: {
    sheet: string;
    range: string;
    choices: string[];
    resolved: boolean;
  }[];
  candidateCount: number;
  content: number;
  nonContent: number;
  examplesExcluded: number;
  sheets: string[];
  candidates: ImportCandidate[];
  warnings: string[];
};
const array = (v: unknown): Record<string, unknown>[] =>
  v === undefined
    ? []
    : ((Array.isArray(v) ? v : [v]) as Record<string, unknown>[]);
const str = (v: unknown): string =>
  typeof v === "object" && v !== null
    ? str((v as Record<string, unknown>)["#text"])
    : String(v ?? "");
function text(v: Record<string, unknown>) {
  return v.t
    ? str(v.t)
    : array(v.r)
        .map((r) => str(r.t))
        .join("");
}
function column(n: number) {
  let s = "";
  for (; n; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
export function inspectWorkbook(bytes: Uint8Array): WorkbookReport {
  if (bytes.length > 10 * 1024 * 1024 || bytes[0] !== 80 || bytes[1] !== 75)
    throw Error("Workbook harus XLSX, maksimal 10 MiB.");
  let total = 0,
    entries = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      entries++;
      total += file.originalSize;
      if (
        entries > 256 ||
        total > 64 * 1024 * 1024 ||
        file.originalSize > 12 * 1024 * 1024 ||
        file.name.includes("..") ||
        /vbaProject/i.test(file.name)
      )
        throw Error("Batas paket workbook terlampaui atau makro terdeteksi.");
      return /^(xl\/(workbook.xml|_rels\/workbook.xml.rels|sharedStrings.xml|styles.xml|worksheets\/sheet\d+.xml|worksheets\/_rels\/sheet\d+.xml.rels))$/.test(
        file.name,
      );
    },
  });
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    processEntities: false,
    trimValues: false,
  });
  function xml(path: string): Record<string, unknown> {
    const value = files[path];
    if (!value) return {};
    const s = new TextDecoder().decode(value);
    if (/<!DOCTYPE|<!ENTITY/i.test(s))
      throw Error("DTD / entity workbook tidak diizinkan.");
    return parser.parse(s) as Record<string, unknown>;
  }
  const wb = xml("xl/workbook.xml").workbook as
    Record<string, unknown> | undefined;
  if (!wb) throw Error("Struktur workbook tidak valid.");
  const sheets = array((wb.sheets as Record<string, unknown>)?.sheet);
  if (sheets.length > 20) throw Error("Maksimal 20 worksheet.");
  const relations = array(
    (xml("xl/_rels/workbook.xml.rels").Relationships as Record<string, unknown>)
      ?.Relationship,
  );
  const shared = array(
    (xml("xl/sharedStrings.xml").sst as Record<string, unknown>)?.si,
  ).map(text);
  if (shared.length > 50000) throw Error("Teks workbook terlalu banyak.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const report: WorkbookReport = {
    hash,
    parserVersion: 1,
    dateSystem: ["1", "true"].includes(
      str((wb.workbookPr as Record<string, unknown>)?.["@_date1904"]),
    )
      ? "1904"
      : "1900",
    validations: [],
    candidateCount: 0,
    content: 0,
    nonContent: 0,
    examplesExcluded: 0,
    sheets: sheets.map((s) => str(s["@_name"])),
    candidates: [],
    warnings: [
      "Dry-run saja; tidak menulis request, akun, acceptance atau KPI.",
      "Identitas, alias departemen, akses tautan, dan tahun perlu pemeriksaan manusia.",
    ],
  };
  const fingerprints = new Set<string>();
  for (const sheet of sheets) {
    const name = str(sheet["@_name"]);
    if (!name.includes("Request Design")) continue;
    const kind = name.includes("Non CONTENT") ? "non_content" : "content";
    const blocks =
      kind === "content" ? [2, 18, 34, 50, 66] : [2, 15, 28, 41, 54];
    const rel = relations.find((r) => r["@_Id"] === sheet["@_r:id"]);
    let path = str(rel?.["@_Target"]);
    path = path.startsWith("/")
      ? path.slice(1)
      : path.startsWith("xl/")
        ? path
        : "xl/" + path;
    const ws = xml(path).worksheet as Record<string, unknown> | undefined;
    if (!ws) throw Error("Worksheet request tidak ditemukan.");
    const rows = array((ws.sheetData as Record<string, unknown>)?.row);
    if (rows.length > 10000) throw Error("Worksheet melebihi 10.000 baris.");
    const cells = new Map<string, Cell>();
    for (const row of rows) {
      for (const c of array(row.c)) {
        const type = str(c["@_t"]);
        let value =
          type === "s"
            ? (shared[Number(str(c.v))] ?? "")
            : type === "inlineStr"
              ? text(c.is as Record<string, unknown>)
              : str(c.v);
        if (value.length > 4000) value = value.slice(0, 4000);
        cells.set(str(c["@_r"]), {
          value,
          formula: c.f !== undefined,
          style: Number(c["@_s"] ?? 0),
        });
      }
    }
    const hyperlinks = array(
      (ws.hyperlinks as Record<string, unknown>)?.hyperlink,
    );
    const linksPath =
      path.replace("worksheets/", "worksheets/_rels/") + ".rels";
    const hyperlinkRels = array(
      (xml(linksPath).Relationships as Record<string, unknown>)?.Relationship,
    );
    // Only format/status lists may enter a report. Historical name/contact validations stay private.
    const permitted = new Set([
      "[IG] Reels",
      "[IG] Story",
      "[IG] Feed - Carousel",
      "[IG] Single Feed",
      "Tiktok",
      "Live Report",
      "Template Live Report",
      "VBG",
      "Banner",
      "Sertifikat",
      "Video Vertikal",
      "Poster",
      "Etc (Detailin di Content Brief)",
      "Done",
      "OnGoing",
      "Reject",
      "Upload Only",
    ]);
    const safeColumns = new Set(
      blocks.flatMap((start) => [
        column(start + (kind === "content" ? 5 : 4)),
        column(start + (kind === "content" ? 8 : 7)),
      ]),
    );
    for (const validation of array(
      (ws.dataValidations as Record<string, unknown>)?.dataValidation,
    )) {
      const range = str(validation["@_sqref"]);
      const columns =
        range
          .match(/\$?([A-Z]+)\$?\d+/g)
          ?.map((address) => address.replace(/[^A-Z]/g, "")) ?? [];
      if (!columns.length || columns.some((c) => !safeColumns.has(c))) continue;
      const formula = str(validation.formula1).trim().replaceAll("&quot;", '"');
      const values =
        formula.startsWith('"') && formula.endsWith('"')
          ? formula
              .slice(1, -1)
              .split(",")
              .map((v) => v.trim())
          : [];
      const resolved =
        values.length > 0 && values.every((v) => permitted.has(v));
      report.validations.push({
        sheet: name,
        range,
        choices: resolved ? values : [],
        resolved,
      });
    }
    blocks.forEach((start, block) => {
      const header = cells.get(column(start) + "6")?.value ?? "";
      if (!/Judul|Nama Proker/i.test(header)) {
        report.warnings.push(
          `Header tidak dikenal: ${name}, blok ${block + 1}.`,
        );
        return;
      }
      for (
        let row = 7;
        row <=
        Math.min(10000, Math.max(...rows.map((r) => Number(r["@_r"] ?? 0)), 7));
        row++
      ) {
        const title = cells.get(column(start) + row)?.value.trim() ?? "";
        if (!title || /^[-—]|^\s*>>|^\s*here\s*$/i.test(title)) continue;
        if (/^\[Example\]/i.test(title)) {
          report.examplesExcluded++;
          continue;
        }
        const cell = (offset: number) =>
          cells.get(column(start + offset) + row);
        const format = cell(kind === "content" ? 5 : 4)?.value ?? "";
        const rawDate = cell(kind === "content" ? 7 : 6)?.value ?? "";
        const rawStatus = cell(kind === "content" ? 8 : 7)?.value ?? "";
        const fingerprint = createHash("sha256")
          .update(
            title.toLocaleLowerCase().replace(/\s+/g, " ") + "|" + rawDate,
          )
          .digest("hex");
        const issues: string[] = ["unresolved_identity", "acceptance_unknown"];
        if (fingerprints.has(fingerprint)) issues.push("duplicate_candidate");
        fingerprints.add(fingerprint);
        let datePrecision = "unknown";
        if (!rawDate) issues.push("missing_date");
        else if (/^\d+(\.\d+)?$/.test(rawDate)) {
          datePrecision = rawDate.includes(".")
            ? "excel_serial_datetime"
            : "excel_serial_date";
          issues.push("verify_excel_date_style_and_year");
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate))
          datePrecision = "date_only";
        else {
          datePrecision = "raw_text";
          issues.push("ambiguous_or_multiple_dates");
        }
        if (!rawStatus) issues.push("unknown_status");
        if (rawStatus === "Done") issues.push("done_is_not_owner_approval");
        if (rawStatus === "Upload Only")
          issues.push("legacy_upload_only_no_bypass");
        const briefAddress = column(start + (kind === "content" ? 4 : 3)) + row;
        const hyperlink = hyperlinks.find(
          (h) => str(h["@_ref"]) === briefAddress,
        );
        const target = hyperlinkRels.find(
          (r) => r["@_Id"] === hyperlink?.["@_r:id"],
        )?.["@_Target"];
        if (target) {
          try {
            const u = new URL(str(target));
            if (u.protocol !== "https:" || u.username || u.password)
              issues.push("unsafe_external_url");
            else issues.push("external_access_unverified");
          } catch {
            issues.push("unsafe_external_url");
          }
        }
        if (cell(kind === "content" ? 4 : 3)?.formula)
          issues.push("formula_cached_only");
        report.candidates.push({
          key: `${hash}:${name}:${block + 1}:${row}`,
          sheet: name,
          block: block + 1,
          row,
          fingerprint,
          kind,
          format,
          rawStatus,
          rawDate,
          datePrecision,
          issues,
        });
      }
    });
  }
  report.content = report.candidates.filter((r) => r.kind === "content").length;
  report.nonContent = report.candidates.length - report.content;
  report.candidateCount = report.candidates.length;
  if (!report.sheets.some((s) => s.includes("Request Design")))
    throw Error("Header/sheet Content Matrix tidak ditemukan.");
  return report;
}
