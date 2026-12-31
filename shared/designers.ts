// Tracker Designer: who is working on what, from the requests themselves. Used by the Kalender
// view (src/pages/designer/DesignerTracker.tsx) and the "Salin untuk Sheets" rows, whose column
// order matches the Tracker Designer sheet from its column B on.
// Shared by the browser and the Worker, so no DOM and no Node APIs.

import { STATUS_INFO, formatLabel, type Status } from "./constants";
import { diffDays } from "./dates";
import type { RequestItem } from "./types";
import { designersOf } from "./workflow";

/** The steps where a designer is on the hook: designing, waiting for the PJ, ready to post. */
export const DESIGN_STEPS = ["in_progress", "in_review", "ready"] as const satisfies readonly Status[];
export type Step = (typeof DESIGN_STEPS)[number];

export const STEP_LABEL: Record<Step, string> = { in_progress: "Dikerjakan", in_review: "Direview PJ", ready: "Siap tayang" };

export interface Assignment {
  req: RequestItem;
  /** First designer (PJ Desain) or part of the team. */
  lead: boolean;
  /** Days until it goes out; null without a date. */
  left: number | null;
}

export interface DesignerLoad {
  /** User id, or "name:<name>" for a designer known only by name from the Content Matrix. */
  key: string;
  name: string;
  hasAccount: boolean;
  /** Has an id, but isn't an active DCM admin any more: demoted, blocked or deleted. */
  former: boolean;
  items: Assignment[];
}

/**
 * Who works on what: every designer on the team (an empty card says they're free), and anyone a
 * live request names. Busiest first, the most urgent work first inside each card.
 */
export function designerLoads(requests: RequestItem[], team: Array<{ id: string; name: string; teamRoles: string[] }>, today: string): { loads: DesignerLoad[]; unassigned: RequestItem[] } {
  const byKey = new Map<string, DesignerLoad>();
  for (const u of team) if (u.teamRoles.includes("design")) byKey.set(u.id, { key: u.id, name: u.name, hasAccount: true, former: false, items: [] });
  const unassigned: RequestItem[] = [];
  for (const r of requests) {
    if (r.service !== "design" || !(DESIGN_STEPS as readonly string[]).includes(r.status)) continue;
    const list = designersOf(r);
    if (!list.length) {
      if (r.status === "in_progress") unassigned.push(r);
      continue;
    }
    const left = r.publishDate ? diffDays(today, r.publishDate) : null;
    list.forEach((d, i) => {
      const key = d.id || `name:${d.name.trim().toLowerCase()}`;
      const member = team.find((u) => u.id === d.id);
      const load = byKey.get(key) ?? { key, name: member?.name || d.name || "Tanpa nama", hasAccount: !!member, former: !!d.id && !member, items: [] };
      byKey.set(key, load);
      load.items.push({ req: r, lead: i === 0, left });
    });
  }
  const soon = (a: Assignment) => (a.left === null ? 1000 : a.left);
  for (const l of byKey.values()) l.items.sort((a, b) => soon(a) - soon(b));
  const loads = [...byKey.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, "id"));
  return { loads, unassigned: unassigned.sort((a, b) => (a.publishDate || "9999").localeCompare(b.publishDate || "9999")) };
}

/**
 * One pasted cell. A PJ writes the titles, and a sheet runs whatever starts like a formula, such as
 * an IMPORTXML that sends other cells to a stranger. The leading apostrophe makes it plain text.
 * A cell that opens with a quote gets one too, or the paste would swallow the cells after it.
 */
function sheetCell(value: string): string {
  const s = value.replace(/[\p{Cc}\p{Cf}\p{Z}]+/gu, " ").trim();
  return /^[=+\-@"']/.test(s) ? `'${s}` : s;
}

/** The rows of the Tracker Designer sheet, tab-separated, from its column B on. */
export function sheetRows(loads: DesignerLoad[]): string {
  return loads
    .flatMap((l) =>
      l.items.map((a) =>
        [l.name, a.lead ? "Utama" : "Tim", a.req.code, a.req.title, a.req.department, formatLabel(a.req.format), STATUS_INFO[a.req.status].label, a.req.publishDate, a.req.resultUrl].map(sheetCell).join("\t"),
      ),
    )
    .join("\n");
}
