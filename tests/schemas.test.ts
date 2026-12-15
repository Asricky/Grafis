import { describe, expect, it } from "vitest";
import { fieldErrors, requestFields, slideSchema, SLIDES_MAX_CHARS } from "../shared/schemas";

const brief = requestFields.pick({ slides: true });

describe("slides", () => {
  it("puts no cap of its own on visual notes", () => {
    expect(slideSchema.safeParse({ copy: "Judul", notes: "a".repeat(10_000), ref: "" }).success).toBe(true);
    expect(brief.safeParse({ slides: [{ copy: "Judul", notes: "a".repeat(30_000), ref: "" }] }).success).toBe(true);
  });

  it("refuses a brief whose parts together do not fit one Sheets cell, on the slides field", () => {
    const slides = Array.from({ length: 3 }, () => ({ copy: "Judul", notes: "a".repeat(SLIDES_MAX_CHARS / 3), ref: "" }));
    const res = brief.safeParse({ slides });
    expect(res.success).toBe(false);
    expect(fieldErrors(res.error!).slides).toMatch(/^Isi desain terlalu panjang/);
  });
});
