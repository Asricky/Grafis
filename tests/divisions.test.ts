import { describe, expect, it } from "vitest";
import type { RequestItem } from "../shared/types";
import { divisionCounts } from "../src/lib/divisions";

const req = (department: string, kind: RequestItem["kind"], status: RequestItem["status"] = "done") =>
  ({ department, kind, status }) as RequestItem;

const departments = [
  { name: "Inti", active: true, sort: 1 },
  { name: "Risdik", active: true, sort: 2 },
  { name: "Humas", active: true, sort: 3 },
  { name: "Lama", active: false, sort: 4 },
];

describe("divisionCounts", () => {
  it("splits each division into content and non-content and counts every status", () => {
    const rows = divisionCounts(
      [req("Risdik", "content"), req("Risdik", "non_content", "rejected"), req("Risdik", "content", "cancelled"), req("Inti", "content", "submitted")],
      departments,
    );
    expect(rows[0]).toEqual({ name: "Risdik", content: 2, nonContent: 1, total: 3 });
    expect(rows[1]).toEqual({ name: "Inti", content: 1, nonContent: 0, total: 1 });
  });

  it("keeps active divisions with no requests, in the configured order after the busy ones", () => {
    const rows = divisionCounts([req("Humas", "content")], departments);
    expect(rows.map((r) => r.name)).toEqual(["Humas", "Inti", "Risdik"]);
    expect(rows[2]!.total).toBe(0);
  });

  it("shows an inactive or unknown division only when it has requests", () => {
    const rows = divisionCounts([req("Lama", "content"), req("Exconn", "non_content")], departments);
    expect(rows.map((r) => r.name)).toContain("Lama");
    expect(rows.map((r) => r.name)).toContain("Exconn");
    expect(divisionCounts([], departments).map((r) => r.name)).not.toContain("Lama");
  });

  it("adds up to the number of requests that name a division", () => {
    const items = [req("Inti", "content"), req("Risdik", "non_content"), req("", "content")];
    const rows = divisionCounts(items, departments);
    expect(rows.reduce((a, r) => a + r.total, 0)).toBe(2);
  });
});
