import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { inspectWorkbook } from "../lib/workbook";
function fixture() {
  const sheet = (kind: string) =>
    `<worksheet><sheetData><row r="6"><c r="B6" t="inlineStr"><is><t>Judul Konten</t></is></c></row><row r="7"><c r="B7" t="inlineStr"><is><t>[Example] synthetic</t></is></c></row><row r="8"><c r="B8" t="inlineStr"><is><t>Synthetic fixture ${kind}</t></is></c><c r="${kind === "content" ? "G" : "F"}8" t="inlineStr"><is><t>${kind === "content" ? "[IG] Single Feed" : "Poster"}</t></is></c><c r="${kind === "content" ? "I" : "H"}8"><v>46000</v></c><c r="${kind === "content" ? "J" : "I"}8" t="inlineStr"><is><t>Done</t></is></c></row></sheetData></worksheet>`;
  return zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="Request Design CONTENT" r:id="r1"/><sheet name="Request Design Non CONTENT" r:id="r2"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(sheet("content")),
    "xl/worksheets/sheet2.xml": strToU8(sheet("non_content")),
  });
}
test("UAT-30 dry-run preserves unknown approval/date precision, excludes examples and has deterministic provenance", () => {
  const bytes = fixture();
  const report = inspectWorkbook(bytes);
  assert.equal(report.content, 1);
  assert.equal(report.nonContent, 1);
  assert.equal(report.examplesExcluded, 2);
  assert.ok(report.candidates[0].issues.includes("done_is_not_owner_approval"));
  assert.equal(report.candidates[0].datePrecision, "excel_serial_date");
  assert.equal(
    report.candidates[0].key,
    inspectWorkbook(bytes).candidates[0].key,
  );
  assert.ok(!JSON.stringify(report).includes("Synthetic fixture"));
});
test("unsafe workbook inputs and XML entities rejected", () => {
  assert.throws(() => inspectWorkbook(new Uint8Array(11 * 1024 * 1024)));
  assert.throws(() =>
    inspectWorkbook(
      zipSync({
        "xl/workbook.xml": strToU8(
          '<!DOCTYPE workbook [<!ENTITY x "x">]><workbook/>',
        ),
      }),
    ),
  );
  assert.throws(() =>
    inspectWorkbook(zipSync({ "../escape.xml": strToU8("x") })),
  );
});

test("only source format/status validation choices enter the dry-run; identity lists stay private", () => {
  const file = zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook xmlns:r="r"><workbookPr date1904="1"/><sheets><sheet name="Request Design CONTENT" r:id="r1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet><sheetData/><dataValidations><dataValidation sqref="G7:G28"><formula1>&quot;[IG] Reels,[IG] Story&quot;</formula1></dataValidation><dataValidation sqref="E7:E28"><formula1>"Synthetic Private Identity"</formula1></dataValidation></dataValidations></worksheet>',
    ),
  });
  const report = inspectWorkbook(file);
  assert.equal(report.dateSystem, "1904");
  assert.deepEqual(report.validations[0].choices, ["[IG] Reels", "[IG] Story"]);
  assert.ok(!JSON.stringify(report).includes("Private Identity"));
});
