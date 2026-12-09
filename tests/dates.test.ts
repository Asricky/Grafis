import { describe, expect, it } from "vitest";
import { addMonths, addWorkdays, parseLooseDate, relativeDay, serialToDate, shortDate, weekStart, workdaysBetween } from "../shared/dates";

const rules = { saturdayWorkday: false, holidays: [] as string[] };

describe("working days", () => {
  it("skips weekends (Wed 9 Dec 2026 + 7 working days)", () => {
    expect(addWorkdays("2026-12-09", 7, rules)).toBe("2026-12-18");
  });

  it("skips holidays", () => {
    expect(addWorkdays("2026-12-09", 7, { ...rules, holidays: ["2026-12-14"] })).toBe("2026-12-21");
  });

  it("counts Saturday when the policy says so", () => {
    expect(addWorkdays("2026-12-09", 7, { saturdayWorkday: true, holidays: [] })).toBe("2026-12-17");
  });

  it("counts the working days between two dates", () => {
    expect(workdaysBetween("2026-12-09", "2026-12-14", rules)).toBe(3);
    expect(workdaysBetween("2026-12-09", "2026-12-09", rules)).toBe(0);
  });
});

describe("calendar helpers", () => {
  it("starts weeks on Monday", () => {
    expect(weekStart("2026-12-09")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });

  it("moves across years by month", () => {
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  });

  it("writes deadlines the way the team does", () => {
    expect(relativeDay("2026-12-14", "2026-12-09")).toBe("H-5");
    expect(relativeDay("2026-12-09", "2026-12-09")).toBe("Hari ini");
    expect(relativeDay("2026-12-10", "2026-12-09")).toBe("Besok");
    expect(relativeDay("2026-12-07", "2026-12-09")).toBe("H+2");
  });

  it("formats short Indonesian dates", () => {
    expect(shortDate("2026-12-18")).toBe("18 Des 2026");
    expect(shortDate("2027-08-05")).toBe("5 Agu 2027");
  });
});

describe("loose dates from the Content Matrix", () => {
  it("reads spreadsheet serial numbers", () => {
    expect(serialToDate(45658)).toBe("2025-01-01");
    expect(parseLooseDate(46000).date).toBe("2025-12-09");
  });

  it("reads ISO dates", () => {
    expect(parseLooseDate("2026-12-14")).toMatchObject({ date: "2026-12-14", precision: "exact" });
  });

  it("reads day-first slash dates and flags ambiguous ones", () => {
    expect(parseLooseDate("13/07/2026")).toMatchObject({ date: "2026-07-13", precision: "exact" });
    expect(parseLooseDate("1/3/2026").precision).toBe("ambiguous");
  });

  it("honours a MM/DD header", () => {
    expect(parseLooseDate("07/13/2026", { monthFirst: true }).date).toBe("2026-07-13");
  });

  it("reads Indonesian month names, ranges and lists", () => {
    expect(parseLooseDate("27-29 November 2025")).toMatchObject({ date: "2025-11-27", end: "2025-11-29", precision: "range" });
    const multi = parseLooseDate("5,7,9 Desember 2025");
    expect(multi.date).toBe("2025-12-05");
    expect(multi.precision).toBe("multi");
    expect(multi.extra).toEqual(["2025-12-07", "2025-12-09"]);
  });

  it("returns empty for blanks", () => {
    expect(parseLooseDate("").precision).toBe("empty");
    expect(parseLooseDate(null).date).toBeNull();
  });
});
