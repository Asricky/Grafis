import { test } from "node:test";
import assert from "node:assert/strict";
import {
  briefSchema,
  validateSubmission,
  options,
  validateRich,
  duplicateUnit,
  plain,
  fromWib,
  toWib,
  csvCell,
  driveUrl,
} from "../lib/domain";
import { validateFile } from "../lib/files";
import { sevenSlide, physical, reels } from "./fixtures";
test("UAT-17 exact source dropdown choices and false Ads", () => {
  assert.deepEqual(
    options.request_type_code.map((x) => x[1]),
    ["Feeds", "Reels", "Story", "VBG", "Cue Card/Poster", "Physical", "Others"],
  );
  assert.deepEqual(
    options.channel_code.map((x) => x[1]),
    ["IG genbi_telU", "Website", "Physical"],
  );
  assert.deepEqual(
    options.content_kind_code.map((x) => x[1]),
    ["Content", "Non-Content"],
  );
  assert.deepEqual(
    options.orientation_code.map((x) => x[1]),
    ["Portrait", "Landscape"],
  );
  assert.equal(briefSchema.parse(sevenSlide()).is_ads, false);
});
test("UAT-18 seven-slide rich roundtrip and reference associations", () => {
  const b = sevenSlide();
  const parsed = briefSchema.parse(JSON.parse(JSON.stringify(b)));
  assert.equal(parsed.units.length, 7);
  assert.deepEqual(parsed, b);
  assert.equal(parsed.units[1].references.length, 2);
  assert.match(plain(parsed.units[2].copy_doc), /🌱/);
  const copy = duplicateUnit(b.units[1]);
  assert.notEqual(copy.id, b.units[1].id);
  assert.notEqual(copy.references[0].id, b.units[1].references[0].id);
  assert.equal(
    copy.references[0].external_url,
    b.units[1].references[0].external_url,
  );
  const reversed = [...b.units].reverse();
  assert.equal(reversed[5].references[0].label, "Contoh layout");
});
test("UAT-19 Physical/Others/non-copywriting and Reels", () => {
  assert.deepEqual(validateSubmission(physical()), []);
  const b = physical();
  b.size_text = "-";
  assert.match(validateSubmission(b).join(" "), /Physical/);
  b.size_text = "60 cm";
  b.request_type_code = "others";
  assert.match(validateSubmission(b).join(" "), /Others/);
  assert.deepEqual(validateSubmission(reels()), []);
  const r = reels();
  r.units[0].no_copywriting = true;
  r.units[0].notes_doc = { type: "doc", content: [] };
  assert.match(validateSubmission(r).join(" "), /unit 1/);
});
test("UAT-20 deadlines are independent, WIB UTC and elapsed unchanged", () => {
  const b = sevenSlide();
  assert.equal(fromWib("2027-01-01T16:00"), "2027-01-01T09:00:00.000Z");
  assert.equal(toWib("2027-01-01T09:00:00Z"), "2027-01-01T16:00");
  b.requested_due_at = new Date(
    Date.parse(b.upload_at!) + 3600000,
  ).toISOString();
  assert.match(validateSubmission(b).join(" "), /upload/);
  const old = sevenSlide(new Date("2020-01-01"));
  assert.equal(validateSubmission(old, new Date(), old).length, 0);
  assert.match(validateSubmission(old).join(" "), /masa depan/);
});
test("UAT-23 unsafe rich text, unsafe links and files rejected", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,hi",
    "file:///etc/passwd",
    "https://user:pass@example.com",
  ])
    assert.throws(() =>
      validateRich({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "klik",
                marks: [{ type: "link", attrs: { href: url } }],
              },
            ],
          },
        ],
      }),
    );
  assert.throws(() =>
    validateRich({ type: "doc", content: [{ type: "image" }] }),
  );
  assert.throws(() =>
    validateFile(Buffer.from("<script>hi</script>"), "image/png"),
  );
  assert.throws(() => validateFile(new Uint8Array(1), "image/svg+xml"));
  assert.ok(
    driveUrl.safeParse("https://drive.google.com/file/d/synthetic/view")
      .success,
  );
  assert.ok(
    !driveUrl.safeParse("https://drive.google.com.evil.test/file/d/x").success,
  );
  assert.match(csvCell('=HYPERLINK("x")'), /^"'/);
});
