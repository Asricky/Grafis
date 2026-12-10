// Calendar maths on plain "YYYY-MM-DD" strings in Asia/Jakarta (WIB, UTC+7, no DST).
// Working on strings avoids timezone drift between the browser, the Worker and Google Sheets.

const DAY = 86_400_000;
const WIB_OFFSET = 7 * 3_600_000;

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function todayWIB(now: Date = new Date()): string {
  return new Date(now.getTime() + WIB_OFFSET).toISOString().slice(0, 10);
}

/** Date part (WIB) of an ISO timestamp. */
export function wibDateOf(iso: string): string {
  if (!iso) return "";
  if (DATE_RE.test(iso)) return iso;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : todayWIB(new Date(t));
}

function toUtc(date: string): number {
  return Date.parse(date + "T00:00:00Z");
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

/** Monday of the week that contains `date`. */
export function weekStart(date: string): string {
  const wd = weekday(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function monthStart(date: string): string {
  return date.slice(0, 8) + "01";
}

export function addMonths(date: string, months: number): string {
  const [y, m] = date.split("-").map(Number) as [number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-01`;
}

export interface WorkdayRules {
  saturdayWorkday: boolean;
  holidays: string[];
}

export function isWorkday(date: string, rules: WorkdayRules): boolean {
  const wd = weekday(date);
  if (wd === 0) return false;
  if (wd === 6 && !rules.saturdayWorkday) return false;
  return !rules.holidays.includes(date);
}

/** The date that is `n` working days after `date` (the start day itself does not count). */
export function addWorkdays(date: string, n: number, rules: WorkdayRules): string {
  let d = date;
  let left = n;
  let guard = 0;
  while (left > 0 && guard < 400) {
    d = addDays(d, 1);
    guard++;
    if (isWorkday(d, rules)) left--;
  }
  return d;
}

/** Working days strictly after `from` up to and including `to`. */
export function workdaysBetween(from: string, to: string, rules: WorkdayRules): number {
  if (to <= from) return 0;
  let count = 0;
  let d = from;
  let guard = 0;
  while (d < to && guard < 800) {
    d = addDays(d, 1);
    guard++;
    if (isWorkday(d, rules)) count++;
  }
  return count;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "18 Des 2026". Plain string work so server messages read the same as the client without Intl data. */
export function shortDate(date: string): string {
  if (!isDate(date)) return date;
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${SHORT_MONTHS[m! - 1]} ${y}`;
}

/** "H-3", "Hari ini", "H+2" relative to today, the way the DCM team writes deadlines. */
export function relativeDay(date: string, today: string): string {
  if (!date) return "";
  const d = diffDays(today, date);
  if (d === 0) return "Hari ini";
  if (d === 1) return "Besok";
  if (d > 0) return `H-${d}`;
  return `H+${-d}`;
}

// ---------------------------------------------------------------------------
// Loose date parsing for spreadsheet imports ("5,7,9 Desember 2025", "27-29 November 2025",
// "13/07/2026", Excel serial numbers, ...).

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2, peb: 2, pebruari: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, ags: 8, agus: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11, nop: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

function ymd(y: number, m: number, d: number): string | null {
  const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isDate(s) ? s : null;
}

/** Excel / Google Sheets serial day number (1900 date system) to a date string. */
export function serialToDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return null;
  return fromUtc(Date.UTC(1899, 11, 30) + Math.floor(serial) * DAY);
}

/** A date string to the Google Sheets serial day number, the reverse of `serialToDate`. */
export function dateToSerial(date: string): number | null {
  if (!isDate(date)) return null;
  return Math.round((toUtc(date) - Date.UTC(1899, 11, 30)) / DAY);
}

export interface LooseDate {
  date: string | null;
  end: string | null;
  /** Extra dates beyond the first (for "5,7,9 Desember"). */
  extra: string[];
  precision: "exact" | "range" | "multi" | "ambiguous" | "unknown" | "empty";
  raw: string;
}

/**
 * @param monthFirst  true when the column header says MM/DD/YYYY.
 */
export function parseLooseDate(value: unknown, opts: { monthFirst?: boolean } = {}): LooseDate {
  const raw = value == null ? "" : String(value).trim();
  const empty: LooseDate = { date: null, end: null, extra: [], precision: "empty", raw };
  if (!raw) return empty;

  if (typeof value === "number" || /^\d{5}(\.\d+)?$/.test(raw)) {
    const date = serialToDate(Number(raw));
    return date ? { date, end: null, extra: [], precision: "exact", raw } : { ...empty, precision: "unknown" };
  }

  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const date = ymd(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return { date, end: null, extra: [], precision: date ? "exact" : "unknown", raw };
  }

  // Slash dates. Several may appear: "1/3/2026 & 1/5/2026".
  const slash = [...raw.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/g)];
  if (slash.length) {
    let ambiguous = false;
    const dates = slash
      .map((m) => {
        const a = Number(m[1]);
        const b = Number(m[2]);
        let y = Number(m[3]);
        if (y < 100) y += 2000;
        let day = a;
        let month = b;
        if (opts.monthFirst) {
          day = b;
          month = a;
        } else if (a <= 12 && b > 12) {
          day = b;
          month = a;
        } else if (a <= 12 && b <= 12 && a !== b) {
          ambiguous = true;
        }
        return ymd(y, month, day);
      })
      .filter((d): d is string => d !== null);
    if (!dates.length) return { ...empty, precision: "unknown" };
    const [first, ...rest] = dates as [string, ...string[]];
    return {
      date: first,
      end: null,
      extra: rest,
      precision: ambiguous && !opts.monthFirst ? "ambiguous" : rest.length ? "multi" : "exact",
      raw,
    };
  }

  // "27-29 November 2025", "5,7,9 Desember 2025", "02 Desember 2025", "4 februari 2026"
  const text = raw.toLowerCase().replace(/\s+/g, " ");
  const m = text.match(/^([\d\s,&\-–dan]+?)\s*([a-z]+)\.?\s+(\d{4})/);
  if (m) {
    const month = MONTHS[m[2]!];
    const year = Number(m[3]);
    if (month) {
      const daysPart = m[1]!.replace(/dan/g, ",").replace(/&/g, ",");
      const range = daysPart.match(/^\s*(\d{1,2})\s*[-–]\s*(\d{1,2})\s*$/);
      if (range) {
        const start = ymd(year, month, Number(range[1]));
        const end = ymd(year, month, Number(range[2]));
        return { date: start, end, extra: [], precision: start ? "range" : "unknown", raw };
      }
      const days = daysPart
        .split(/[,\s]+/)
        .map((d) => d.trim())
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31);
      const dates = days.map((d) => ymd(year, month, d)).filter((d): d is string => d !== null);
      if (dates.length) {
        const [first, ...rest] = dates as [string, ...string[]];
        return { date: first, end: null, extra: rest, precision: rest.length ? "multi" : "exact", raw };
      }
    }
  }
  return { ...empty, precision: "unknown" };
}
