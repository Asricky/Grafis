import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, blocking, checkRevision, checkSubmission, earliestPublishDate, isEscalated, isOverdue, normalizePolicy } from "../shared/policy";

const today = "2026-12-09"; // Wednesday
const base = {
  kind: "content" as const,
  service: "design" as const,
  format: "ig_feed",
  department: "Ekraf",
  publishDate: "2026-12-28",
  slidesCount: 3,
};
const ctx = { today, policy: DEFAULT_POLICY, existing: [] };

describe("submission rules", () => {
  it("passes a request that follows the rules", () => {
    expect(checkSubmission(base, ctx)).toEqual([]);
  });

  it("warns when the schedule leaves fewer than 7 working days", () => {
    expect(earliestPublishDate(today, DEFAULT_POLICY)).toBe("2026-12-18");
    const issues = checkSubmission({ ...base, publishDate: "2026-12-14" }, ctx);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ rule: "lead", mode: "warn" });
    expect(issues[0]!.message).toContain("18 Des 2026");
    expect(blocking(issues)).toEqual([]);
  });

  it("skips the lead rule for upload-only requests", () => {
    expect(checkSubmission({ ...base, service: "upload_only", publishDate: "2026-12-10" }, ctx)).toEqual([]);
  });

  it("blocks a feed above the slide cap", () => {
    const issues = checkSubmission({ ...base, slidesCount: 8 }, ctx);
    expect(blocking(issues).map((i) => i.rule)).toEqual(["slides"]);
  });

  it("asks for H-7 notice on live reports instead of the lead rule", () => {
    const issues = checkSubmission({ ...base, format: "live_report", publishDate: "2026-12-12", slidesCount: null }, ctx);
    expect(issues.map((i) => i.rule)).toEqual(["live"]);
  });

  it("counts the department's content requests this week", () => {
    const existing = Array.from({ length: 4 }, (_, i) => ({
      id: `r${i}`,
      kind: "content" as const,
      department: "Ekraf",
      status: "submitted" as const,
      submittedAt: "2026-12-08T03:00:00.000Z",
    }));
    const cancelled = { ...existing[0]!, id: "x", status: "cancelled" as const };
    expect(checkSubmission(base, { ...ctx, existing: existing.slice(0, 3).concat(cancelled) })).toEqual([]);
    const issues = checkSubmission(base, { ...ctx, existing });
    expect(issues.map((i) => i.rule)).toEqual(["weekly"]);
    // Editing one of the four does not count itself.
    expect(checkSubmission(base, { ...ctx, existing, excludeId: "r0" })).toEqual([]);
  });

  it("turns rules off", () => {
    const policy = { ...DEFAULT_POLICY, leadMode: "off" as const, slideMode: "off" as const };
    expect(checkSubmission({ ...base, publishDate: "2026-12-10", slidesCount: 12 }, { ...ctx, policy })).toEqual([]);
  });
});

describe("revision rules", () => {
  const req = { publishDate: "2026-12-28", designRevisions: 0, copyRevisions: 0 };

  it("allows revisions inside the cap", () => {
    expect(checkRevision(req, "design", { today, policy: DEFAULT_POLICY })).toEqual([]);
  });

  it("blocks the third design revision and counts copy separately", () => {
    const used = { ...req, designRevisions: 2 };
    expect(blocking(checkRevision(used, "design", { today, policy: DEFAULT_POLICY })).map((i) => i.rule)).toEqual(["revision_cap"]);
    expect(checkRevision(used, "copy", { today, policy: DEFAULT_POLICY })).toEqual([]);
  });

  it("warns after the H-2 cutoff", () => {
    const issues = checkRevision({ ...req, publishDate: "2026-12-10" }, "design", { today, policy: DEFAULT_POLICY });
    expect(issues).toMatchObject([{ rule: "revision_cutoff", mode: "warn" }]);
  });
});

describe("queue flags", () => {
  it("escalates briefs untouched for two days", () => {
    const req = { status: "submitted" as const, submittedAt: "2026-12-07T02:00:00.000Z", statusAt: "" };
    expect(isEscalated(req, today, DEFAULT_POLICY)).toBe(true);
    expect(isEscalated({ ...req, submittedAt: "2026-12-08T02:00:00.000Z" }, today, DEFAULT_POLICY)).toBe(false);
    expect(isEscalated({ ...req, status: "in_progress" }, today, DEFAULT_POLICY)).toBe(false);
  });

  it("marks open requests past their date as overdue", () => {
    expect(isOverdue({ status: "in_progress", publishDate: "2026-12-08", publishEnd: "" }, today)).toBe(true);
    expect(isOverdue({ status: "in_progress", publishDate: "2026-12-08", publishEnd: "2026-12-10" }, today)).toBe(false);
    expect(isOverdue({ status: "done", publishDate: "2026-12-01", publishEnd: "" }, today)).toBe(false);
  });
});

describe("stored policy", () => {
  it("falls back to defaults for missing or broken values", () => {
    const p = normalizePolicy({ leadWorkdays: "abc", feedSlideCap: 5, leadMode: "nonsense" });
    expect(p.leadWorkdays).toBe(DEFAULT_POLICY.leadWorkdays);
    expect(p.feedSlideCap).toBe(5);
    expect(p.leadMode).toBe(DEFAULT_POLICY.leadMode);
    expect(normalizePolicy(null)).toEqual(DEFAULT_POLICY);
  });
});
