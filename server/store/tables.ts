// Spreadsheet tabs, their columns, and conversion between sheet rows and typed objects.
// Columns are matched by header name, so people may reorder columns or add their own in the sheet.

import { serialToDate } from "../../shared/dates";
import type { ProkerCategory, ProkerDriveEntry, ProkerHistory, ProkerMember, ProkerTask } from "../../shared/proker";
import type { Activity, Department, Program, RequestItem, User } from "../../shared/types";

export type Cell = string | number | boolean | null;
export type Row = Cell[];

/** s=text, n=number, N=number or empty, b=boolean, j=JSON, l=comma list, d=date (YYYY-MM-DD), t=timestamp */
type ColType = "s" | "n" | "N" | "b" | "j" | "l" | "d" | "t";
type Col<T> = readonly [key: keyof T & string, column: string, type: ColType];

export interface TableDef<T> {
  name: string;
  cols: readonly Col<T>[];
}

export const USERS: TableDef<User> = {
  name: "users",
  cols: [
    ["id", "id", "s"],
    ["email", "email", "s"],
    ["name", "name", "s"],
    ["role", "role", "s"],
    ["status", "status", "s"],
    ["department", "department", "s"],
    ["phone", "phone", "s"],
    ["avatarUrl", "avatar_url", "s"],
    ["teamRoles", "team_roles", "l"],
    ["picDepartments", "pic_departments", "l"],
    ["createdAt", "created_at", "t"],
    ["lastLoginAt", "last_login_at", "t"],
    ["updatedAt", "updated_at", "t"],
    ["version", "version", "n"],
    ["sessionEpoch", "session_epoch", "n"],
  ],
};

/** Password hashes, one row per user that signs in with a name and password. Kept apart from
 *  `users` so a hash can never travel with a user object to the browser. `id` is the user id. */
export interface Credential {
  id: string;
  hash: string;
  updatedAt: string;
  version: number;
}

export const CREDENTIALS: TableDef<Credential> = {
  name: "credentials",
  cols: [
    ["id", "user_id", "s"],
    ["hash", "password_hash", "s"],
    ["updatedAt", "updated_at", "t"],
    ["version", "version", "n"],
  ],
};

export const REQUESTS: TableDef<RequestItem> = {
  name: "requests",
  cols: [
    ["id", "id", "s"],
    ["code", "code", "s"],
    ["title", "title", "s"],
    ["program", "program", "s"],
    ["department", "department", "s"],
    ["kind", "kind", "s"],
    ["service", "service", "s"],
    ["format", "format", "s"],
    ["slidesCount", "slides_count", "N"],
    ["publishDate", "publish_date", "d"],
    ["publishEnd", "publish_end", "d"],
    ["publishTime", "publish_time", "s"],
    ["scheduleNote", "schedule_note", "s"],
    ["status", "status", "s"],
    ["statusAt", "status_at", "t"],
    ["requesterId", "requester_id", "s"],
    ["requesterName", "requester_name", "s"],
    ["requesterEmail", "requester_email", "s"],
    ["picId", "pic_id", "s"],
    ["picName", "pic_name", "s"],
    ["designerId", "designer_id", "s"],
    ["designerName", "designer_name", "s"],
    ["designers", "designers", "j"],
    ["socialId", "social_id", "s"],
    ["socialName", "social_name", "s"],
    ["briefUrl", "brief_url", "s"],
    ["briefText", "brief_text", "s"],
    ["slides", "slides", "j"],
    ["caption", "caption", "s"],
    ["assetsUrl", "assets_url", "s"],
    ["references", "references", "j"],
    ["notes", "notes", "s"],
    ["resultUrl", "result_url", "s"],
    ["resultNote", "result_note", "s"],
    ["postUrl", "post_url", "s"],
    ["publishedAt", "published_at", "d"],
    ["designRevisions", "design_revisions", "n"],
    ["copyRevisions", "copy_revisions", "n"],
    ["policyFlags", "policy_flags", "j"],
    ["submittedAt", "submitted_at", "t"],
    ["createdAt", "created_at", "t"],
    ["updatedAt", "updated_at", "t"],
    ["version", "version", "n"],
    ["source", "source", "s"],
    ["sourceRef", "source_ref", "s"],
    ["matrix", "matrix", "j"],
  ],
};

export const ACTIVITY: TableDef<Activity> = {
  name: "activity",
  cols: [
    ["id", "id", "s"],
    ["requestId", "request_id", "s"],
    ["at", "at", "t"],
    ["actorId", "actor_id", "s"],
    ["actorName", "actor_name", "s"],
    ["type", "type", "s"],
    ["fromStatus", "from_status", "s"],
    ["toStatus", "to_status", "s"],
    ["message", "message", "s"],
    ["meta", "meta", "j"],
  ],
};

export const DEPARTMENTS: TableDef<Department> = {
  name: "departments",
  cols: [
    ["id", "id", "s"],
    ["name", "name", "s"],
    ["aliases", "aliases", "l"],
    ["active", "active", "b"],
    ["sort", "sort", "n"],
  ],
};

export const PROGRAMS: TableDef<Program> = {
  name: "programs",
  cols: [
    ["id", "id", "s"],
    ["name", "name", "s"],
    ["department", "department", "s"],
    ["kind", "kind", "s"],
    ["formats", "formats", "s"],
    ["active", "active", "b"],
    ["notes", "notes", "s"],
  ],
};

export interface SettingRow {
  key: string;
  value: unknown;
  updatedAt: string;
  updatedBy: string;
}

export const SETTINGS: TableDef<SettingRow> = {
  name: "settings",
  cols: [
    ["key", "key", "s"],
    ["value", "value", "j"],
    ["updatedAt", "updated_at", "t"],
    ["updatedBy", "updated_by", "s"],
  ],
};

/** A device that turned on notifications: one browser's Web Push subscription. `id` is a hash of
 *  the endpoint, so the same device signing in again updates its row instead of adding one. */
export interface PushDevice {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device: string;
  createdAt: string;
}

export const PUSH_DEVICES: TableDef<PushDevice> = {
  name: "push_devices",
  cols: [
    ["id", "id", "s"],
    ["userId", "user_id", "s"],
    ["endpoint", "endpoint", "s"],
    ["p256dh", "p256dh", "s"],
    ["auth", "auth", "s"],
    ["device", "device", "s"],
    ["createdAt", "created_at", "t"],
  ],
};

// ---- Tracker Proker (admins only) ------------------------------------------
// Its own tabs, read as their own cache group ("tracker"), so tracker rows are never part of the
// core snapshot that bootstrap, the calendar and the request routes read.

export const PROKER_TASKS: TableDef<ProkerTask> = {
  name: "proker_tasks",
  cols: [
    ["id", "id", "s"],
    ["categoryId", "category_id", "s"],
    ["title", "title", "s"],
    ["pic1Id", "pic1_id", "s"],
    ["pic2Id", "pic2_id", "s"],
    ["pic3Id", "pic3_id", "s"],
    ["startDate", "start_date", "d"],
    ["deadline", "deadline", "d"],
    ["completedDate", "completed_date", "d"],
    ["status", "status", "s"],
    ["evidenceUrl", "evidence_url", "s"],
    ["notes", "notes", "s"],
    ["importKey", "import_key", "s"],
    ["createdAt", "created_at", "t"],
    ["createdBy", "created_by", "s"],
    ["updatedAt", "updated_at", "t"],
    ["updatedBy", "updated_by", "s"],
    ["archivedAt", "archived_at", "t"],
    ["version", "version", "n"],
  ],
};

export const PROKER_CATEGORIES: TableDef<ProkerCategory> = {
  name: "proker_categories",
  cols: [
    ["id", "id", "s"],
    ["label", "label", "s"],
    ["sort", "sort", "n"],
    ["active", "active", "b"],
  ],
};

export const PROKER_MEMBERS: TableDef<ProkerMember> = {
  name: "proker_members",
  cols: [
    ["id", "user_id", "s"],
    ["division", "division", "s"],
    ["updatedAt", "updated_at", "t"],
    ["updatedBy", "updated_by", "s"],
  ],
};

export const PROKER_DRIVE: TableDef<ProkerDriveEntry> = {
  name: "proker_drive",
  cols: [
    ["id", "id", "s"],
    ["group", "group", "s"],
    ["label", "label", "s"],
    ["usage", "usage", "s"],
    ["url", "url", "s"],
    ["manager", "manager", "s"],
    ["notes", "notes", "s"],
    ["sort", "sort", "n"],
  ],
};

export const PROKER_HISTORY: TableDef<ProkerHistory> = {
  name: "proker_history",
  cols: [
    ["id", "id", "s"],
    ["taskId", "task_id", "s"],
    ["at", "at", "t"],
    ["actorId", "actor_id", "s"],
    ["actorName", "actor_name", "s"],
    ["type", "type", "s"],
    ["message", "message", "s"],
    ["changes", "changes", "j"],
  ],
};

export const TRACKER_TABS = [PROKER_TASKS.name, PROKER_CATEGORIES.name, PROKER_MEMBERS.name, PROKER_DRIVE.name, PROKER_HISTORY.name];

export const ALL_TABLES = [
  USERS,
  REQUESTS,
  ACTIVITY,
  DEPARTMENTS,
  PROGRAMS,
  SETTINGS,
  CREDENTIALS,
  PUSH_DEVICES,
  PROKER_TASKS,
  PROKER_CATEGORIES,
  PROKER_MEMBERS,
  PROKER_DRIVE,
  PROKER_HISTORY,
] as const;
export const CORE_TABS = [USERS.name, REQUESTS.name, DEPARTMENTS.name, PROGRAMS.name, SETTINGS.name, CREDENTIALS.name, PUSH_DEVICES.name];
export const SCHEMA_VERSION = "8";

const JSON_DEFAULT: Record<string, unknown> = { slides: [], references: [], policyFlags: [], meta: {}, value: null, matrix: null, changes: {}, designers: [] };

function decodeCell(raw: unknown, type: ColType, key: string): unknown {
  const empty = raw === undefined || raw === null || raw === "";
  switch (type) {
    case "s":
      return empty ? "" : String(raw);
    case "n":
      return empty ? 0 : Number(raw) || 0;
    case "N":
      return empty ? null : Number.isFinite(Number(raw)) ? Number(raw) : null;
    case "b":
      return raw === true || /^(true|1|ya|yes|y)$/i.test(String(raw ?? ""));
    case "j":
      if (empty) return structuredClone(JSON_DEFAULT[key] ?? null);
      try {
        return JSON.parse(String(raw));
      } catch {
        return structuredClone(JSON_DEFAULT[key] ?? null);
      }
    case "l":
      return empty
        ? []
        : String(raw)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
    case "d":
      if (empty) return "";
      if (typeof raw === "number") return serialToDate(raw) ?? "";
      return String(raw).trim().slice(0, 10);
    case "t":
      if (empty) return "";
      if (typeof raw === "number") {
        const d = serialToDate(raw);
        return d ? `${d}T00:00:00.000Z` : "";
      }
      return String(raw);
  }
}

function encodeCell(value: unknown, type: ColType): Cell {
  switch (type) {
    case "n":
      return typeof value === "number" && Number.isFinite(value) ? value : 0;
    case "N":
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "b":
      return value === true;
    case "j":
      return value == null ? "" : JSON.stringify(value);
    case "l":
      return Array.isArray(value) ? value.join(", ") : "";
    default:
      return value == null ? "" : String(value);
  }
}

export function headerOf<T>(def: TableDef<T>): string[] {
  return def.cols.map((c) => c[1]);
}

export function decodeRow<T>(def: TableDef<T>, header: string[], row: Row): T {
  const out: Record<string, unknown> = {};
  for (const [key, column, type] of def.cols) {
    const idx = header.indexOf(column);
    out[key] = decodeCell(idx >= 0 ? row[idx] : undefined, type, key);
  }
  return out as T;
}

/** Builds a row in the sheet's own column order, keeping values of columns the app does not know. */
export function encodeRow<T>(def: TableDef<T>, header: string[], item: T, existing: Row = []): Row {
  const values = new Map<string, Cell>();
  for (const [key, column, type] of def.cols) values.set(column, encodeCell((item as Record<string, unknown>)[key], type));
  return header.map((h, i) => (values.has(h) ? values.get(h)! : (existing[i] ?? null)));
}

/** The cells of some of an item's fields, for a write that leaves the rest of the row alone. */
export function encodeCells<T>(def: TableDef<T>, header: string[], item: T, keys: Array<keyof T>): Array<[number, Cell]> {
  const out: Array<[number, Cell]> = [];
  for (const [key, column, type] of def.cols) {
    const col = header.indexOf(column);
    if (col >= 0 && keys.includes(key as keyof T)) out.push([col, encodeCell((item as Record<string, unknown>)[key], type)]);
  }
  return out;
}

export interface Located<T> {
  item: T;
  rowNumber: number;
}

/** Decodes all rows that have an id (or key). Grid row 0 is the header = sheet row 1. */
export function decodeTable<T>(def: TableDef<T>, grid: Row[] | undefined, idColumn = "id"): Located<T>[] {
  if (!grid?.length) return [];
  const header = (grid[0] ?? []).map((h) => String(h ?? "").trim());
  const idIdx = header.indexOf(idColumn);
  const out: Located<T>[] = [];
  for (let i = 1; i < grid.length; i++) {
    const row = grid[i] ?? [];
    if (idIdx < 0 || row[idIdx] === undefined || row[idIdx] === null || row[idIdx] === "") continue;
    out.push({ item: decodeRow(def, header, row), rowNumber: i + 1 });
  }
  return out;
}

export function gridHeader(grid: Row[] | undefined): string[] {
  return (grid?.[0] ?? []).map((h) => String(h ?? "").trim());
}

/** A Google Sheets cell holds at most 50,000 characters. */
export function cellTooLong(row: Row): boolean {
  return row.some((c) => typeof c === "string" && c.length > 45_000);
}
