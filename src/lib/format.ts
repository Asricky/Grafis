import { relativeDay } from "../../shared/dates";

const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateLong = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdayShort = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" });
const stampFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const asUtc = (date: string) => new Date(date + "T00:00:00Z");

export function fmtDate(date: string): string {
  return date ? dateFmt.format(asUtc(date)) : "Belum ada";
}
export function fmtDateLong(date: string): string {
  return date ? dateLong.format(asUtc(date)) : "Belum ada";
}
export function fmtDayMonth(date: string): string {
  return date ? dayMonth.format(asUtc(date)) : "";
}
export function fmtMonth(date: string): string {
  return monthYear.format(asUtc(date));
}
export function fmtWeekday(date: string): string {
  return weekdayShort.format(asUtc(date));
}
export function fmtStamp(iso: string): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : stampFmt.format(new Date(t)).replace(/\./g, ":");
}

/** "12 sampai 14 Des 2026", or with both months when the range crosses one. */
export function fmtRange(start: string, end: string): string {
  if (!start) return "Belum dijadwalkan";
  if (!end || end === start) return fmtDate(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8, 10))} sampai ${fmtDate(end)}`;
  return `${fmtDayMonth(start)} sampai ${fmtDate(end)}`;
}

export function due(date: string, today: string): string {
  return relativeDay(date, today);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function timeAgo(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "baru saja";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} hari lalu`;
  return fmtStamp(iso);
}
