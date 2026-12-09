import { describe, expect, it } from "vitest";
import { type GridCell, type GridSheet, formatFromLegacy, gridFromSheetsApi, isImportTab, parseContentMatrix } from "../shared/importer";

// Synthetic Content Matrix: same layout as the real "Request Design" tabs, made-up content.
const HEADERS = [
  "Judul Konten",
  "Nama Proker",
  "Nama Departemen",
  "Nama PJ",
  "Nomor HP PJ",
  "Link Brief/Copywriting",
  "Jenis Konten",
  "Tanggal Pengajuan",
  "Tanggal Posting (MM/DD/YYYY)",
  "Status",
  "PJ Desain",
  "PJ Sosmed",
  "Hasil Desain",
  "Link Postingan",
  "PJ Content",
];
const FAKE_PHONE = "0800 0000 0000";
const BLOCK2 = 16;

const cell = (v: GridCell["v"], link?: string): GridCell => (link ? { v, link } : { v });

function row(values: Array<GridCell["v"] | GridCell>, at = 0): GridCell[] {
  const out: GridCell[] = [];
  values.forEach((v, i) => {
    out[at + i] = v !== null && typeof v === "object" ? v : cell(v);
  });
  return out;
}

function merge(...rows: GridCell[][]): GridCell[] {
  const out: GridCell[] = [];
  for (const r of rows) r.forEach((c, i) => (out[i] = c));
  return out;
}

const first = [
  "Rekap Kegiatan Bulanan",
  "Program Rutin",
  "Humas",
  "Anggota A",
  FAKE_PHONE,
  cell("Link", "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp"),
  "Carousel",
  "2025-11-01",
  "11/14/2025",
  "Done",
  "None",
  "Anggota B",
  "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view",
  "https://www.instagram.com/p/abc123",
  "Anggota C",
];

const design: GridSheet = {
  name: "Request Design",
  rows: [
    [],
    merge(row(["NOV - DES"]), row(["JAN - FEB"], BLOCK2)),
    [],
    [],
    [],
    merge(row(HEADERS), row(HEADERS, BLOCK2)),
    row(["[EXAMPLE] Contoh pengisian", "", "Inti", "", "", "", "Feed", "", "", "Done"]),
    merge(row(first), row(["Poster Desain Sendiri", "", "Ekraf", "", FAKE_PHONE, "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp", "Story", "", "2026-01-10", "Upload Only"], BLOCK2)),
    row(["Ucapan Hari Besar", "", "Divisi Rahasia", "", "", "", "", "", "5,7,9 Desember 2025", "Ongoing"]),
    row(first),
    row([">> link <<", "", "Inti"]),
  ],
};

const nonContent: GridSheet = {
  name: "Request Non Content",
  rows: [[], row(["NOV - DES"]), [], [], [], row(HEADERS), row(["Sertifikat Peserta", "", "Risdik", "", "", "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp", "Sertifikat", "", "2025-12-20", "Reject"])],
};

const programs: GridSheet = {
  name: "LIST PROGRAM",
  rows: [
    row(["PROKER RUTIN", "Nama Proker", "Departemen", "Jenis Konten"]),
    row(["", "Kajian Bulanan", "Risdik", "Feed"]),
    row(["PROKER TIDAK RUTIN", "Nama Proker", "Departemen", "Jenis Konten"]),
    row(["", "Festival Ekonomi", "Ekonomi Kreatif", "Feed, Reels"]),
  ],
};

describe("Content Matrix import", () => {
  const result = parseContentMatrix([design, nonContent, programs, { name: "Rules Request Content", rows: [] }, { name: "Flow Request Content", rows: [] }]);
  const byTitle = (t: string) => result.candidates.filter((c) => c.title === t);

  it("reads every block and skips examples and placeholders", () => {
    expect(result.skippedExamples).toBe(1);
    expect(result.candidates.map((c) => c.title)).toEqual([
      "Rekap Kegiatan Bulanan",
      "Ucapan Hari Besar",
      "Rekap Kegiatan Bulanan",
      "Poster Desain Sendiri",
      "Sertifikat Peserta",
    ]);
  });

  it("maps a complete row", () => {
    const [row1] = byTitle("Rekap Kegiatan Bulanan");
    expect(row1).toMatchObject({
      kind: "content",
      service: "design",
      format: "ig_feed",
      department: "Exconn",
      requesterName: "Anggota A",
      briefUrl: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp",
      submittedAt: "2025-11-01",
      publishDate: "2025-11-14",
      status: "done",
      designerName: "",
      socialName: "Anggota B",
      picName: "Anggota C",
      postUrl: "https://www.instagram.com/p/abc123",
      period: "NOV - DES",
      rowNumber: 8,
      issues: [],
    });
  });

  it("never reads the phone column", () => {
    expect(JSON.stringify(result)).not.toContain(FAKE_PHONE);
  });

  it("flags rows that need a look", () => {
    const [odd] = byTitle("Ucapan Hari Besar");
    expect(odd!.issues).toEqual(expect.arrayContaining(['Departemen "Divisi Rahasia" tidak dikenal', "Format kosong"]));
    expect(odd!.status).toBe("in_progress");
    expect(odd!.publishDate).toBe("2025-12-05");
    expect(odd!.scheduleNote).toBe("5,7,9 Desember 2025");
    const [, dup] = byTitle("Rekap Kegiatan Bulanan");
    expect(dup!.issues).toContain("Duplikat di file ini");
  });

  it("reads the second block and upload-only rows", () => {
    const [poster] = byTitle("Poster Desain Sendiri");
    expect(poster).toMatchObject({ period: "JAN - FEB", service: "upload_only", status: "ready", format: "ig_story", department: "Ekraf" });
  });

  it("reads the non-content tab", () => {
    const [cert] = byTitle("Sertifikat Peserta");
    expect(cert).toMatchObject({ kind: "non_content", format: "certificate", status: "rejected", service: "design" });
  });

  it("marks rows imported before", () => {
    const ref = byTitle("Rekap Kegiatan Bulanan")[0]!.sourceRef;
    const again = parseContentMatrix([design], { existingRefs: new Set([ref]) });
    expect(again.candidates[0]!.issues).toContain("Sudah pernah diimpor");
  });

  it("reads the program list", () => {
    expect(result.programs).toEqual([
      { name: "Kajian Bulanan", department: "Risdik", kind: "routine", formats: "Feed" },
      { name: "Festival Ekonomi", department: "Ekraf", kind: "event", formats: "Feed, Reels" },
    ]);
  });

  it("leaves the rules and flow tabs alone", () => {
    expect(result.warnings).toEqual([]);
    expect(isImportTab("Request Design")).toBe(true);
    expect(isImportTab("LIST PROGRAM")).toBe(true);
    expect(isImportTab("Rules Request Content")).toBe(false);
    expect(isImportTab("Flow Request Content")).toBe(false);
    expect(isImportTab("Dashboard")).toBe(false);
  });

  it("knows the legacy format names", () => {
    expect(formatFromLegacy("[IG] Feed - Carousel")).toBe("ig_feed");
    expect(formatFromLegacy("Cue Card/Poster")).toBe("poster");
    expect(formatFromLegacy("Etc (Detailin di Content Brief)")).toBe("other");
    expect(formatFromLegacy("")).toBeNull();
  });
});

describe("Sheets API grid", () => {
  it("keeps date serials and hyperlinks", () => {
    const [sheet] = gridFromSheetsApi({
      sheets: [
        {
          properties: { title: "Request Design" },
          data: [
            {
              startRow: 1,
              startColumn: 2,
              rowData: [
                {
                  values: [
                    { formattedValue: "Judul" },
                    { formattedValue: "12/09/2025", effectiveValue: { numberValue: 46000 }, effectiveFormat: { numberFormat: { type: "DATE" } } },
                    { formattedValue: "Brief", textFormatRuns: [{ format: {} }, { format: { link: { uri: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp" } } }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(sheet!.name).toBe("Request Design");
    expect(sheet!.rows[0]).toEqual([]);
    expect(sheet!.rows[1]![2]).toEqual({ v: "Judul" });
    expect(sheet!.rows[1]![3]).toEqual({ v: 46000 });
    expect(sheet!.rows[1]![4]).toEqual({ v: "Brief", link: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp" });
  });
});
