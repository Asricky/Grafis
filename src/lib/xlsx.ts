// Minimal .xlsx reader for the Content Matrix import. Runs in the browser so the Worker never
// spends CPU on spreadsheets. Reads cell values, shared strings, and hyperlinks (both the
// hyperlink table and =HYPERLINK() formulas). Phone numbers are never needed, so nothing here
// tries to keep number formatting.

import { strFromU8, unzipSync } from "fflate";
import { XMLParser } from "fast-xml-parser";
import type { GridCell, GridSheet } from "../../shared/importer";

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  isArray: (name) => ["sheet", "Relationship", "si", "r", "row", "c", "hyperlink"].includes(name),
});

function text(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  const n = node as Node;
  if ("#text" in n) return String(n["#text"] ?? "");
  return "";
}

function sharedString(si: Node): string {
  if (si.t !== undefined) return text(si.t);
  const runs = (si.r as Node[] | undefined) ?? [];
  return runs.map((r) => text(r.t)).join("");
}

function colIndex(ref: string): number {
  let n = 0;
  for (const ch of ref) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

function rowIndex(ref: string): number {
  const m = ref.match(/\d+$/);
  return m ? Number(m[0]) - 1 : -1;
}

function resolveTarget(base: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

export function listXlsxSheets(buf: ArrayBuffer): string[] {
  const files = unzipSync(new Uint8Array(buf), { filter: (f) => f.name === "xl/workbook.xml" });
  const wb = parser.parse(strFromU8(files["xl/workbook.xml"]!)) as Node;
  const sheets = ((wb.workbook as Node)?.sheets as Node)?.sheet as Node[] | undefined;
  return (sheets ?? []).map((s) => String(s["@_name"] ?? ""));
}

export function readXlsx(buf: ArrayBuffer, wanted: (sheetName: string) => boolean): GridSheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(buf), { filter: (f) => f.name.startsWith("xl/") && (f.name.endsWith(".xml") || f.name.endsWith(".rels")) });
  } catch {
    throw new Error("File ini bukan .xlsx yang valid. Unduh ulang dari Google Sheets lewat File, Download, Microsoft Excel.");
  }
  const xml = (path: string): Node | null => (files[path] ? (parser.parse(strFromU8(files[path]!)) as Node) : null);

  const wb = xml("xl/workbook.xml");
  if (!wb) throw new Error("Workbook tidak ditemukan di file ini.");
  const relsDoc = xml("xl/_rels/workbook.xml.rels");
  const rels = new Map<string, string>();
  for (const r of (((relsDoc?.Relationships as Node)?.Relationship as Node[]) ?? [])) rels.set(String(r["@_Id"]), String(r["@_Target"]));

  const sst = ((xml("xl/sharedStrings.xml")?.sst as Node)?.si as Node[] | undefined)?.map(sharedString) ?? [];

  const out: GridSheet[] = [];
  const sheetNodes = (((wb.workbook as Node)?.sheets as Node)?.sheet as Node[]) ?? [];
  for (const s of sheetNodes) {
    const name = String(s["@_name"] ?? "");
    if (!wanted(name)) continue;
    const target = rels.get(String(s["@_id"] ?? ""));
    if (!target) continue;
    const path = resolveTarget("xl/workbook.xml", target);
    const doc = xml(path);
    if (!doc) continue;
    const ws = doc.worksheet as Node;

    // Hyperlinks stored outside the cells.
    const links = new Map<string, string>();
    const sheetRels = xml(path.replace(/([^/]+)$/, "_rels/$1.rels"));
    const sheetRelMap = new Map<string, string>();
    for (const r of (((sheetRels?.Relationships as Node)?.Relationship as Node[]) ?? [])) sheetRelMap.set(String(r["@_Id"]), String(r["@_Target"]));
    for (const h of (((ws.hyperlinks as Node)?.hyperlink as Node[]) ?? [])) {
      const url = sheetRelMap.get(String(h["@_id"] ?? ""));
      const ref = String(h["@_ref"] ?? "").split(":")[0]!;
      if (url && ref) links.set(ref, url);
    }

    const rows: GridCell[][] = [];
    for (const row of (((ws.sheetData as Node)?.row as Node[]) ?? [])) {
      const r = Number(row["@_r"] ?? rows.length + 1) - 1;
      const cells: GridCell[] = (rows[r] ??= []);
      for (const c of ((row.c as Node[]) ?? [])) {
        const ref = String(c["@_r"] ?? "");
        const ci = colIndex(ref);
        if (ci < 0 || rowIndex(ref) !== r) continue;
        const t = String(c["@_t"] ?? "n");
        const raw = text(c.v);
        let v: GridCell["v"] = null;
        if (t === "s") v = sst[Number(raw)] ?? "";
        else if (t === "inlineStr") v = sharedString((c.is as Node) ?? {});
        else if (t === "str" || t === "e") v = raw;
        else if (t === "b") v = raw === "1";
        else if (raw !== "") v = Number(raw);
        const formula = text(c.f);
        const link = links.get(ref) ?? formula.match(/HYPERLINK\(\s*"([^"]+)"/i)?.[1];
        cells[ci] = link ? { v, link } : { v };
      }
    }
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];
    out.push({ name, rows });
  }
  return out;
}
