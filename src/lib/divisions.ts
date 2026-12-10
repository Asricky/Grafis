import type { Department, RequestItem } from "../../shared/types";

export interface DivisionCount {
  name: string;
  content: number;
  nonContent: number;
  total: number;
}

/**
 * Requests per division, split into content and non-content, as the Content Matrix's live counter
 * lists them: every period and every status. Active divisions with nothing yet still get a row;
 * an inactive division only shows when it has requests. Busiest first.
 */
export function divisionCounts(items: RequestItem[], departments: Pick<Department, "name" | "active" | "sort">[]): DivisionCount[] {
  const order = new Map(departments.map((d) => [d.name, d.sort]));
  const rows = new Map<string, DivisionCount>();
  for (const d of departments) if (d.active) rows.set(d.name, { name: d.name, content: 0, nonContent: 0, total: 0 });
  for (const r of items) {
    if (!r.department) continue;
    let row = rows.get(r.department);
    if (!row) {
      row = { name: r.department, content: 0, nonContent: 0, total: 0 };
      rows.set(r.department, row);
    }
    if (r.kind === "non_content") row.nonContent++;
    else row.content++;
    row.total++;
  }
  return [...rows.values()].sort(
    (a, b) => b.total - a.total || (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999) || a.name.localeCompare(b.name, "id"),
  );
}
