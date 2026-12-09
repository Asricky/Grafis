import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { listXlsxSheets, readXlsx } from "../src/lib/xlsx";

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

function workbook(): ArrayBuffer {
  const zip = zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook ${NS}><sheets><sheet name="Request Design" sheetId="1" r:id="rId1"/><sheet name="Catatan" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships ${REL}><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
    ),
    "xl/sharedStrings.xml": strToU8(`<sst ${NS}><si><t>Judul Konten</t></si><si><r><t>Teks </t></r><r><t>kaya</t></r></si></sst>`),
    "xl/worksheets/sheet1.xml": strToU8(
      `<worksheet ${NS}><sheetData>` +
        `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Sebaris</t></is></c></row>` +
        `<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><v>46000</v></c><c r="C3" t="b"><v>1</v></c>` +
        `<c r="D3" t="str"><f>HYPERLINK("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp","Brief")</f><v>Brief</v></c>` +
        `<c r="E3" t="s"><v>0</v></c></row>` +
        `</sheetData><hyperlinks><hyperlink ref="E3" r:id="rId9"/></hyperlinks></worksheet>`,
    ),
    "xl/worksheets/_rels/sheet1.xml.rels": strToU8(
      `<Relationships ${REL}><Relationship Id="rId9" Target="https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view" TargetMode="External"/></Relationships>`,
    ),
    "xl/worksheets/sheet2.xml": strToU8(`<worksheet ${NS}><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>`),
  });
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
}

describe("xlsx reader", () => {
  it("lists sheet names", () => {
    expect(listXlsxSheets(workbook())).toEqual(["Request Design", "Catatan"]);
  });

  it("reads only the wanted sheets with values and links", () => {
    const sheets = readXlsx(workbook(), (name) => /request/i.test(name));
    expect(sheets.map((s) => s.name)).toEqual(["Request Design"]);
    const rows = sheets[0]!.rows;
    expect(rows[0]![0]).toEqual({ v: "Judul Konten" });
    expect(rows[0]![2]).toEqual({ v: "Sebaris" });
    expect(rows[1]).toEqual([]);
    expect(rows[2]![0]).toEqual({ v: "Teks kaya" });
    expect(rows[2]![1]).toEqual({ v: 46000 });
    expect(rows[2]![2]).toEqual({ v: true });
    expect(rows[2]![3]).toEqual({ v: "Brief", link: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp" });
    expect(rows[2]![4]).toEqual({ v: "Judul Konten", link: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view" });
  });

  it("resolves absolute sheet targets", () => {
    const [notes] = readXlsx(workbook(), (name) => name === "Catatan");
    expect(notes!.rows[0]![0]).toEqual({ v: 1 });
  });

  it("explains files that are not xlsx", () => {
    expect(() => readXlsx(new Uint8Array([1, 2, 3]).buffer, () => true)).toThrow(/bukan .xlsx/);
  });
});
