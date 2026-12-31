// Who has to act on a request now, and what reminds them. One rule for both sides: the daily push
// reminder (server/push/notify.ts) and the "Perlu kamu tindak lanjuti" list in the bell.
// Shared by the browser and the Worker, so no DOM and no Node APIs.

import { addDays, diffDays, shortDate, wibDateOf } from "./dates";
import type { RequestItem, User } from "./types";
import { designerIdsOf, designersOf, withDesigners } from "./workflow";

/** The parts of an account these rules read. The browser has them for the team it was sent. */
export type Staff = Pick<User, "id" | "role" | "status" | "teamRoles" | "picDepartments">;

/** The PIC konten for a division; with none set, every PIC; with no PIC at all, every admin. */
export function picsFor(department: string, users: Staff[]): string[] {
  const admins = users.filter((u) => u.role === "admin" && u.status === "active");
  const pics = admins.filter((u) => u.teamRoles.includes("pic"));
  const dept = department.trim().toLowerCase();
  const theirs = pics.filter((u) => u.picDepartments.some((d) => d.trim().toLowerCase() === dept));
  return (theirs.length ? theirs : pics.length ? pics : admins).map((u) => u.id);
}

/**
 * The request with only current DCM admins assigned. Someone demoted, blocked or deleted since
 * counts as nobody: they no longer hear about it, and the division's PIC does instead.
 */
export function withCurrentStaff(r: RequestItem, users: Staff[]): RequestItem {
  const staff = new Set(users.filter((u) => u.role === "admin" && u.status === "active").map((u) => u.id));
  const keep = (id: string) => (staff.has(id) ? id : "");
  const designers = designersOf(r).filter((d) => staff.has(d.id));
  return withDesigners({ ...r, picId: keep(r.picId), socialId: keep(r.socialId) }, designers);
}

/**
 * What a request waits for: the PIC to check a brief, the PJ to fix one or review a design, ...
 * "assign" and "follow" are designs no current admin is working on: nobody is set, or only a name
 * from the Content Matrix without an account.
 */
export type WaitKind = "check" | "brief" | "assign" | "follow" | "design" | "review" | "upload";

export const WAIT_LABEL: Record<WaitKind, string> = {
  check: "Cek brief",
  brief: "Lengkapi brief",
  assign: "Atur desainer",
  follow: "Pantau desain",
  design: "Kerjakan desain",
  review: "Cek hasil desain",
  upload: "Unggah konten",
};

export interface Waiting {
  kind: WaitKind;
  /** Who can move it on. Without someone assigned, the division's PIC. */
  userIds: string[];
  req: RequestItem;
  /** Days since the request reached this step, by WIB dates. */
  waited: number;
  /** Days until it goes out; null without a publish date. Negative once the date has passed. */
  left: number | null;
}

/** Who has to act on a request today, or null when nobody does (finished, cancelled). */
export function waitingOn(req: RequestItem, users: Staff[], today: string): Waiting | null {
  const r = withCurrentStaff(req, users);
  const team = r.picId ? [r.picId] : picsFor(r.department, users);
  const since = wibDateOf(r.statusAt || r.updatedAt || r.submittedAt);
  const waited = since ? Math.max(0, diffDays(since, today)) : 0;
  const left = r.publishDate ? diffDays(today, r.publishDate) : null;
  const base = { req: r, waited, left };
  switch (r.status) {
    case "submitted":
      return { ...base, kind: "check", userIds: team };
    case "needs_brief":
      return { ...base, kind: "brief", userIds: [r.requesterId].filter(Boolean) };
    case "in_progress":
      if (designerIdsOf(r).length) return { ...base, kind: "design", userIds: designerIdsOf(r) };
      return { ...base, kind: designersOf(req).some((d) => !d.id) ? "follow" : "assign", userIds: team };
    case "in_review":
      return { ...base, kind: "review", userIds: [r.requesterId].filter(Boolean) };
    case "ready":
      return { ...base, kind: "upload", userIds: r.socialId ? [r.socialId] : team };
    default:
      return null;
  }
}

/** Everything waiting on one person, the most pressing first. For the bell. */
export function waitingFor(userId: string, requests: RequestItem[], users: Staff[], today: string): Waiting[] {
  const out: Waiting[] = [];
  for (const r of requests) {
    const w = waitingOn(r, users, today);
    if (w && w.userIds.includes(userId)) out.push(w);
  }
  return out.sort((a, b) => urgency(a) - urgency(b) || (a.req.publishDate || "9999").localeCompare(b.req.publishDate || "9999"));
}

/** Late first, then what goes out soonest; without a date, after the dated ones. */
function urgency(w: Waiting): number {
  return w.left === null ? 1000 : w.left;
}

export interface Reminder {
  userIds: string[];
  req: RequestItem;
  title: string;
  line: string;
  /** Lower comes first: what goes out today before what has only been waiting. */
  rank: number;
}

/**
 * The day's reminder lines. Each step reminds the person it waits on:
 * - sosmed: posting today or tomorrow;
 * - designers: every design they are working on, louder with two days left or once the date passed;
 * - the PIC: a design nobody is assigned to, and one by a designer without an account once it is urgent;
 * - the PJ: a design to review from the day after it arrives, a returned brief after two days;
 * - the PIC: a brief nobody checked in `escalationDays`.
 */
export function reminders(requests: RequestItem[], users: Staff[], today: string, escalationDays: number): Reminder[] {
  const tomorrow = addDays(today, 1);
  const day = (d: string) => (d === today ? "hari ini" : d === tomorrow ? "besok" : "lusa");
  const out: Reminder[] = [];
  for (const req of requests) {
    const w = waitingOn(req, users, today);
    if (!w) continue;
    const { req: r, waited, left, userIds } = w;
    const add = (title: string, line: string, rank: number) => out.push({ userIds, req: r, title, line, rank });
    switch (w.kind) {
      case "upload":
        if (left !== null && left >= 0 && left <= 1) add(`Tayang ${day(r.publishDate)}`, `${r.title} tayang ${day(r.publishDate)}.`, 0);
        break;
      case "assign":
        if (left !== null && left < 0) add("Belum ada desainer", `${r.title} seharusnya tayang ${shortDate(r.publishDate)}, belum ada desainernya.`, 1);
        else add("Belum ada desainer", `${r.title} belum ada desainernya${left === null ? "" : `, tayang ${left <= 2 ? day(r.publishDate) : shortDate(r.publishDate)}`}.`, left !== null && left <= 2 ? 1 : 5);
        break;
      case "follow":
      case "design":
        if (left !== null && left < 0) add("Jadwal tayang sudah lewat", `${r.title} seharusnya tayang ${shortDate(r.publishDate)}, desainnya belum dikirim.`, 1);
        else if (left !== null && left <= 2) add("Desain belum dikirim", `${r.title} tayang ${day(r.publishDate)}, desainnya belum dikirim.`, 1);
        else if (w.kind === "design") add("Desain yang sedang kamu kerjakan", `${r.title} ${r.publishDate ? `tayang ${shortDate(r.publishDate)}` : "belum punya tanggal tayang"}.`, 5);
        break;
      case "review":
        if (waited >= 1) add("Hasil desain menunggu kamu cek", `${r.title} menunggu kamu cek sejak ${waited} hari lalu.`, 2);
        break;
      case "brief":
        if (waited >= 2) add("Brief belum dilengkapi", `${r.title} menunggu brief kamu sejak ${waited} hari lalu.`, 3);
        break;
      case "check":
        if (waited >= escalationDays) add("Brief belum dicek", `${r.title} dari ${r.department} belum dicek sejak ${waited} hari lalu.`, 4);
        break;
    }
  }
  return out;
}
