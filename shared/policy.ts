// Request rules from the Content Matrix "Rules Request Content" sheet, made configurable.
//  3. Creative Design needs 7 working days.
//  4. Max 7 slides including the cover for Feed.
//  7/8. Max 2 design revisions and 2 copywriting revisions.
//  9. Revision requests at the latest H-2 before the agreed upload date.
// 10. Live Report requests need H-7 notice.
// 11. No response from Content Management within H+2: escalate.
// Note: max 4 content requests per week.

import { FORMAT_BY_CODE, type Kind, type Service, type Status } from "./constants";
import { addWorkdays, diffDays, shortDate, weekStart, wibDateOf, workdaysBetween, type WorkdayRules } from "./dates";

export type RuleMode = "off" | "warn" | "block";

export interface Policy extends WorkdayRules {
  leadWorkdays: number;
  leadMode: RuleMode;
  feedSlideCap: number;
  slideMode: RuleMode;
  designRevisionCap: number;
  copyRevisionCap: number;
  revisionMode: RuleMode;
  revisionCutoffDays: number;
  cutoffMode: RuleMode;
  liveNoticeDays: number;
  liveMode: RuleMode;
  weeklyCap: number;
  weeklyMode: RuleMode;
  escalationDays: number;
  serviceHours: { weekday: [string, string]; saturday: [string, string] };
}

export const DEFAULT_POLICY: Policy = {
  leadWorkdays: 7,
  leadMode: "warn",
  feedSlideCap: 7,
  slideMode: "block",
  designRevisionCap: 2,
  copyRevisionCap: 2,
  revisionMode: "block",
  revisionCutoffDays: 2,
  cutoffMode: "warn",
  liveNoticeDays: 7,
  liveMode: "warn",
  weeklyCap: 4,
  weeklyMode: "warn",
  escalationDays: 2,
  saturdayWorkday: false,
  holidays: [],
  serviceHours: { weekday: ["08:00", "20:00"], saturday: ["08:00", "15:00"] },
};

export function normalizePolicy(value: unknown): Policy {
  const v = (value && typeof value === "object" ? value : {}) as Partial<Policy>;
  const mode = (m: unknown, d: RuleMode): RuleMode => (m === "off" || m === "warn" || m === "block" ? m : d);
  const num = (n: unknown, d: number, min = 0, max = 60) =>
    typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
  const p = DEFAULT_POLICY;
  return {
    leadWorkdays: num(v.leadWorkdays, p.leadWorkdays),
    leadMode: mode(v.leadMode, p.leadMode),
    feedSlideCap: num(v.feedSlideCap, p.feedSlideCap, 1, 30),
    slideMode: mode(v.slideMode, p.slideMode),
    designRevisionCap: num(v.designRevisionCap, p.designRevisionCap, 0, 10),
    copyRevisionCap: num(v.copyRevisionCap, p.copyRevisionCap, 0, 10),
    revisionMode: mode(v.revisionMode, p.revisionMode),
    revisionCutoffDays: num(v.revisionCutoffDays, p.revisionCutoffDays),
    cutoffMode: mode(v.cutoffMode, p.cutoffMode),
    liveNoticeDays: num(v.liveNoticeDays, p.liveNoticeDays),
    liveMode: mode(v.liveMode, p.liveMode),
    weeklyCap: num(v.weeklyCap, p.weeklyCap, 1, 50),
    weeklyMode: mode(v.weeklyMode, p.weeklyMode),
    escalationDays: num(v.escalationDays, p.escalationDays, 1, 14),
    saturdayWorkday: typeof v.saturdayWorkday === "boolean" ? v.saturdayWorkday : p.saturdayWorkday,
    holidays: Array.isArray(v.holidays)
      ? [...new Set(v.holidays.filter((h): h is string => typeof h === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h)))].sort()
      : [],
    serviceHours:
      v.serviceHours && Array.isArray(v.serviceHours.weekday) && Array.isArray(v.serviceHours.saturday)
        ? v.serviceHours
        : p.serviceHours,
  };
}

export interface PolicyIssue {
  rule: "lead" | "slides" | "live" | "weekly" | "revision_cap" | "revision_cutoff";
  mode: "warn" | "block";
  message: string;
}

interface SubmissionInput {
  kind: Kind;
  service: Service;
  format: string;
  department: string;
  publishDate: string;
  slidesCount: number | null;
}

interface CountedRequest {
  id: string;
  kind: Kind;
  department: string;
  status: Status;
  submittedAt: string;
}

export function earliestPublishDate(today: string, policy: Policy): string {
  return addWorkdays(today, policy.leadWorkdays, policy);
}

export function checkSubmission(
  input: SubmissionInput,
  ctx: { today: string; policy: Policy; existing: CountedRequest[]; excludeId?: string },
): PolicyIssue[] {
  const { today, policy } = ctx;
  const issues: PolicyIssue[] = [];
  const format = FORMAT_BY_CODE[input.format];

  if (format?.liveReport && policy.liveMode !== "off" && input.publishDate) {
    const days = diffDays(today, input.publishDate);
    if (days < policy.liveNoticeDays) {
      issues.push({
        rule: "live",
        mode: policy.liveMode,
        message: `Live report perlu dikabari H-${policy.liveNoticeDays}. Acara ini ${days < 0 ? "sudah lewat" : `tinggal ${days} hari lagi`}.`,
      });
    }
  } else if (input.service === "design" && policy.leadMode !== "off" && input.publishDate) {
    const earliest = earliestPublishDate(today, policy);
    if (input.publishDate < earliest) {
      const given = workdaysBetween(today, input.publishDate, policy);
      issues.push({
        rule: "lead",
        mode: policy.leadMode,
        message: `Tim desain butuh ${policy.leadWorkdays} hari kerja. Jadwal ini hanya memberi ${given} hari kerja; paling cepat ${shortDate(earliest)}.`,
      });
    }
  }

  if (input.format === "ig_feed" && policy.slideMode !== "off" && input.slidesCount && input.slidesCount > policy.feedSlideCap) {
    issues.push({
      rule: "slides",
      mode: policy.slideMode,
      message: `Feed maksimal ${policy.feedSlideCap} slide termasuk cover. Request ini punya ${input.slidesCount} slide.`,
    });
  }

  if (input.kind === "content" && policy.weeklyMode !== "off" && input.department) {
    const week = weekStart(today);
    const count = ctx.existing.filter(
      (r) =>
        r.id !== ctx.excludeId &&
        r.kind === "content" &&
        r.department === input.department &&
        r.status !== "cancelled" &&
        r.status !== "rejected" &&
        r.submittedAt &&
        weekStart(wibDateOf(r.submittedAt)) === week,
    ).length;
    if (count >= policy.weeklyCap) {
      issues.push({
        rule: "weekly",
        mode: policy.weeklyMode,
        message: `${input.department} sudah mengajukan ${count} konten minggu ini. Batasnya ${policy.weeklyCap} konten per minggu.`,
      });
    }
  }
  return issues;
}

export function checkRevision(
  req: { publishDate: string; designRevisions: number; copyRevisions: number },
  kind: "design" | "copy",
  ctx: { today: string; policy: Policy },
): PolicyIssue[] {
  const { today, policy } = ctx;
  const issues: PolicyIssue[] = [];
  if (policy.revisionMode !== "off") {
    const used = kind === "design" ? req.designRevisions : req.copyRevisions;
    const cap = kind === "design" ? policy.designRevisionCap : policy.copyRevisionCap;
    if (used >= cap) {
      issues.push({
        rule: "revision_cap",
        mode: policy.revisionMode,
        message: `Jatah revisi ${kind === "design" ? "desain" : "copywriting"} sudah terpakai ${used} dari ${cap}.`,
      });
    }
  }
  if (policy.cutoffMode !== "off" && req.publishDate) {
    const days = diffDays(today, req.publishDate);
    if (days < policy.revisionCutoffDays) {
      issues.push({
        rule: "revision_cutoff",
        mode: policy.cutoffMode,
        message: `Revisi paling lambat H-${policy.revisionCutoffDays} sebelum tayang. Jadwal tayang tinggal ${Math.max(days, 0)} hari.`,
      });
    }
  }
  return issues;
}

export function blocking(issues: PolicyIssue[]): PolicyIssue[] {
  return issues.filter((i) => i.mode === "block");
}

/** Submitted but nobody from DCM responded within the escalation window (rule 11). */
export function isEscalated(
  req: { status: Status; submittedAt: string; statusAt: string },
  today: string,
  policy: Policy,
): boolean {
  if (req.status !== "submitted") return false;
  const since = wibDateOf(req.statusAt || req.submittedAt);
  return !!since && diffDays(since, today) >= policy.escalationDays;
}

export function isOverdue(req: { status: Status; publishDate: string; publishEnd: string }, today: string): boolean {
  if (!req.publishDate) return false;
  if (["done", "rejected", "cancelled"].includes(req.status)) return false;
  return (req.publishEnd || req.publishDate) < today;
}

/** Is DCM inside its service hours right now (rule 1)? */
export function serviceOpen(policy: Policy, now: Date = new Date()): boolean {
  const wib = new Date(now.getTime() + 7 * 3_600_000);
  const day = wib.getUTCDay();
  const hm = `${String(wib.getUTCHours()).padStart(2, "0")}:${String(wib.getUTCMinutes()).padStart(2, "0")}`;
  const date = wib.toISOString().slice(0, 10);
  if (policy.holidays.includes(date)) return false;
  if (day === 0) return false;
  const [from, to] = day === 6 ? policy.serviceHours.saturday : policy.serviceHours.weekday;
  return hm >= from && hm < to;
}
