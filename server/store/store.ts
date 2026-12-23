// Data access with a two-level cache (isolate memory + Cloudflare Cache API per data centre).
// Google Sheets allows 60 reads per minute per user, and the service account counts as one user,
// so every read path goes through the cache and every write refreshes it.

import { HttpError, newId, nowIso, withLock } from "../util";
import { applyOps, type GridBackend, type WriteOp } from "./backends";
import {
  ACTIVITY,
  ALL_TABLES,
  CORE_TABS,
  CREDENTIALS,
  PUSH_DEVICES,
  type PushDevice,
  DEPARTMENTS,
  PROGRAMS,
  PROKER_CATEGORIES,
  PROKER_DRIVE,
  PROKER_HISTORY,
  PROKER_MEMBERS,
  PROKER_TASKS,
  REQUESTS,
  SCHEMA_VERSION,
  SETTINGS,
  TRACKER_TABS,
  USERS,
  cellTooLong,
  decodeRow,
  decodeTable,
  encodeCells,
  encodeRow,
  gridHeader,
  headerOf,
  type Credential,
  type Located,
  type Row,
  type SettingRow,
  type TableDef,
} from "./tables";
import { DEFAULT_DEPARTMENTS, DEFAULT_ORG } from "../../shared/constants";
import { DEFAULT_POLICY, normalizePolicy } from "../../shared/policy";
import type { Activity, AppSettings, Department, Program, RequestItem, User } from "../../shared/types";
import { todayWIB } from "../../shared/dates";
import {
  DCM_DIVISIONS,
  DEFAULT_PROKER_CATEGORIES,
  PROKER_STATUSES,
  type DcmDivision,
  type ProkerCategory,
  type ProkerDriveEntry,
  type ProkerHistory,
  type ProkerMember,
  type ProkerTask,
} from "../../shared/proker";

const TTL_MS = 20_000;
/** How old a copy a "recent" read accepts. */
const RECENT_MS = 3_000;
/** Notification devices kept per account. A new one past this replaces the oldest. */
export const MAX_PUSH_DEVICES = 10;
/** Settings key whose row records that the default departments were written. */
const SEEDED_KEY = "defaults_seeded";
/** Settings key whose row records that the tracker's proker categories were written. */
const PROKER_SEEDED_KEY = "proker_seeded";

type GridKey = "core" | "activity" | "tracker";
const TABS_OF: Record<GridKey, string[]> = { core: CORE_TABS, activity: [ACTIVITY.name], tracker: TRACKER_TABS };

/** Tracker tabs, read on their own. Server only: routes send views of it, never the whole thing. */
export interface TrackerSnapshot {
  tasks: Located<ProkerTask>[];
  /** The task tab as read, header first, so an edit can keep cells of columns the app does not know. */
  taskRows: Row[];
  categories: ProkerCategory[];
  members: Located<ProkerMember>[];
  drive: ProkerDriveEntry[];
  history: ProkerHistory[];
  headers: Record<string, string[]>;
}

/** A row someone typed into the sheet by hand may hold any text: keep the app's values only. */
function cleanTask(t: ProkerTask): ProkerTask {
  return { ...t, status: (PROKER_STATUSES as readonly string[]).includes(t.status) ? t.status : "todo" };
}

/** Category ids for the first run: stable, so two isolates seeding at once write the same rows. */
export function defaultCategoryId(label: string): string {
  return `cat-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

type Grids = Record<string, Row[]>;

interface CacheEntry {
  at: number;
  grids: Grids;
}

/** Per-isolate memory, shared by all requests that land on the same isolate. */
const l1 = new Map<string, CacheEntry>();
const ensured = new Set<string>();

/**
 * `false`: the cached copy (up to 20 s old). `"recent"`: a copy at most 3 s old, for request paths
 * that must see a change made a moment ago; concurrent callers share one read, so a client can't
 * force one Sheets request per call. `true`: read the sheet now, for writes and uniqueness checks.
 */
export type Freshness = boolean | "recent";

export interface Snapshot {
  users: Located<User>[];
  requests: Located<RequestItem>[];
  departments: Department[];
  programs: Program[];
  settings: AppSettings;
  settingRows: Located<SettingRow>[];
  /** Server only: never put a snapshot or a credential in a response. */
  credentials: Located<Credential>[];
  /** Server only, like credentials. */
  pushDevices: Located<PushDevice>[];
  headers: Record<string, string[]>;
}

export class Store {
  constructor(
    readonly backend: GridBackend,
    /** Unguessable namespace (derived from the secret and sheet id). */
    private ns: string,
    /** Origin used to build Cache API keys; null disables the shared cache. */
    private cacheOrigin: string | null,
  ) {}

  get kind() {
    return this.backend.kind;
  }

  // ---- cache --------------------------------------------------------------

  private cacheUrl(key: string) {
    return `${this.cacheOrigin}/__cache/${this.ns}/${key}`;
  }

  private sharedCache(): Cache | null {
    if (!this.cacheOrigin || typeof caches === "undefined") return null;
    return (caches as unknown as { default?: Cache }).default ?? null;
  }

  private async cacheGet(key: string, maxAge = TTL_MS): Promise<Grids | null> {
    const hit = l1.get(`${this.ns}:${key}`);
    if (hit && Date.now() - hit.at < maxAge) return hit.grids;
    const cache = this.sharedCache();
    if (!cache) return null;
    try {
      const res = await cache.match(this.cacheUrl(key));
      if (!res) return null;
      const entry = (await res.json()) as CacheEntry;
      if (Date.now() - entry.at > maxAge) return null;
      if (!hit || entry.at > hit.at) l1.set(`${this.ns}:${key}`, entry);
      return entry.grids;
    } catch {
      return null;
    }
  }

  private async cachePut(key: string, grids: Grids, at = Date.now()): Promise<void> {
    const entry: CacheEntry = { at, grids };
    l1.set(`${this.ns}:${key}`, entry);
    const cache = this.sharedCache();
    if (!cache) return;
    try {
      await cache.put(
        this.cacheUrl(key),
        new Response(JSON.stringify(entry), {
          headers: { "content-type": "application/json", "cache-control": `max-age=${Math.ceil(TTL_MS / 1000)}` },
        }),
      );
    } catch {
      /* the shared cache is an optimisation */
    }
  }

  // ---- schema ------------------------------------------------------------

  async ensureSchema(): Promise<void> {
    const key = `${this.ns}:schema:${SCHEMA_VERSION}`;
    if (ensured.has(key)) return;
    await withLock(key, async () => {
      if (ensured.has(key)) return;
      const cache = this.sharedCache();
      const marker = this.cacheUrl(`schema-${SCHEMA_VERSION}`);
      if (cache && (await cache.match(marker).catch(() => undefined))) {
        ensured.add(key);
        return;
      }
      await this.backend.ensure(ALL_TABLES.map((t) => ({ name: t.name, header: headerOf(t as TableDef<unknown>) })));
      await this.seedDefaults();
      ensured.add(key);
      if (cache) {
        await cache.put(marker, new Response("ok", { headers: { "cache-control": "max-age=3600" } })).catch(() => undefined);
      }
    });
  }

  /**
   * First run: write the departments from the Content Matrix into an empty departments tab, and a
   * marker row in settings in the same batch. The marker, not "this request created the tab",
   * decides whether to seed: Google can create the tabs and still answer with an error, and the
   * retry then finds them already there. With the marker the next schema check finishes that first
   * run, and departments an admin deletes on purpose never come back.
   */
  private async seedDefaults(): Promise<void> {
    const grids = await this.backend.read([DEPARTMENTS.name, SETTINGS.name, PROKER_CATEGORIES.name]);
    const settings = decodeTable(SETTINGS, grids[SETTINGS.name], "key");
    const done = (key: string) => settings.some((s) => s.item.key === key);
    const settingsHeader = gridHeader(grids[SETTINGS.name]).length ? gridHeader(grids[SETTINGS.name]) : headerOf(SETTINGS);
    const ops: WriteOp[] = [];
    const markers: string[] = [];
    if (!done(SEEDED_KEY)) {
      const deptGrid = grids[DEPARTMENTS.name] ?? [];
      const deptHeader = gridHeader(deptGrid).length ? gridHeader(deptGrid) : headerOf(DEPARTMENTS);
      if (deptGrid.length <= 1) {
        const rows = DEFAULT_DEPARTMENTS.map((d, i) =>
          encodeRow(DEPARTMENTS, deptHeader, { id: d.id, name: d.name, aliases: d.aliases, active: true, sort: i + 1 }),
        );
        ops.push({ type: "append", tab: DEPARTMENTS.name, rows });
      }
      markers.push(SEEDED_KEY);
    }
    // The tracker's categories, once, into an empty tab, behind their own marker: a spreadsheet
    // seeded before the tracker existed gets them on its next schema check, and categories an
    // admin removes on purpose never come back. The design-request programmes are not touched.
    if (!done(PROKER_SEEDED_KEY)) {
      const catGrid = grids[PROKER_CATEGORIES.name] ?? [];
      const catHeader = gridHeader(catGrid).length ? gridHeader(catGrid) : headerOf(PROKER_CATEGORIES);
      if (catGrid.length <= 1) {
        const rows = DEFAULT_PROKER_CATEGORIES.map((label, i) =>
          encodeRow(PROKER_CATEGORIES, catHeader, { id: defaultCategoryId(label), label, sort: i + 1, active: true }),
        );
        ops.push({ type: "append", tab: PROKER_CATEGORIES.name, rows });
      }
      markers.push(PROKER_SEEDED_KEY);
    }
    if (!markers.length) return;
    const rows = markers.map((key) => encodeRow(SETTINGS, settingsHeader, { key, value: true, updatedAt: nowIso(), updatedBy: "system" } satisfies SettingRow));
    ops.push({ type: "append", tab: SETTINGS.name, rows });
    await this.backend.write(ops);
  }

  // ---- reads -------------------------------------------------------------

  private async grids(key: GridKey, fresh: Freshness = false): Promise<Grids> {
    await this.ensureSchema();
    const maxAge = fresh === "recent" ? RECENT_MS : TTL_MS;
    if (fresh !== true) {
      const cached = await this.cacheGet(key, maxAge);
      if (cached) return cached;
    }
    return withLock(`read:${this.ns}:${key}`, async () => {
      if (fresh !== true) {
        const again = await this.cacheGet(key, maxAge);
        if (again) return again;
      }
      const at = Date.now();
      const grids = await this.backend.read(TABS_OF[key]);
      await this.cachePut(key, grids, at);
      return grids;
    });
  }

  async snapshot(fresh: Freshness = false): Promise<Snapshot> {
    const g = await this.grids("core", fresh);
    const settingRows = decodeTable(SETTINGS, g[SETTINGS.name], "key");
    const setting = (k: string) => settingRows.find((s) => s.item.key === k)?.item.value;
    const org = { ...DEFAULT_ORG, ...((setting("org") as object | undefined) ?? {}) };
    return {
      users: decodeTable(USERS, g[USERS.name]),
      requests: decodeTable(REQUESTS, g[REQUESTS.name]),
      // Two first runs on two isolates at once can both seed; the copies share ids, so keep the first.
      departments: decodeTable(DEPARTMENTS, g[DEPARTMENTS.name])
        .map((d) => d.item)
        .filter((d, i, all) => all.findIndex((o) => o.id === d.id) === i)
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)),
      programs: decodeTable(PROGRAMS, g[PROGRAMS.name])
        .map((p) => p.item)
        .sort((a, b) => a.name.localeCompare(b.name)),
      settings: { policy: normalizePolicy(setting("policy") ?? DEFAULT_POLICY), org },
      settingRows,
      credentials: decodeTable(CREDENTIALS, g[CREDENTIALS.name], "user_id"),
      pushDevices: decodeTable(PUSH_DEVICES, g[PUSH_DEVICES.name]),
      headers: Object.fromEntries(CORE_TABS.map((t) => [t, gridHeader(g[t])])),
    };
  }

  async activityFor(requestId: string): Promise<Activity[]> {
    const g = await this.grids("activity");
    return decodeTable(ACTIVITY, g[ACTIVITY.name])
      .map((a) => a.item)
      .filter((a) => a.requestId === requestId)
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  async recentActivity(limit = 30): Promise<Activity[]> {
    const g = await this.grids("activity");
    return decodeTable(ACTIVITY, g[ACTIVITY.name])
      .map((a) => a.item)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit);
  }

  // ---- writes ------------------------------------------------------------

  /** Writes ops, then folds them into the cached grids so the next read sees them. */
  private async commit(ops: WriteOp[]): Promise<void> {
    for (const op of ops) {
      const rows = op.type === "update" ? [op.row] : op.type === "cells" ? [op.cells.map(([, value]) => value)] : op.rows;
      if (rows.some(cellTooLong)) {
        throw new HttpError(413, "Isian terlalu panjang untuk disimpan. Pindahkan brief panjang ke Google Docs lalu tempel link-nya.");
      }
    }
    await this.backend.write(ops);
    for (const key of ["core", "activity", "tracker"] as const) {
      const tabs = TABS_OF[key];
      if (!ops.some((o) => tabs.includes(o.tab))) continue;
      const cached = l1.get(`${this.ns}:${key}`);
      if (!cached) continue;
      const copy: Grids = Object.fromEntries(Object.entries(cached.grids).map(([k, v]) => [k, v.map((r) => [...r])]));
      applyOps(copy, ops);
      await this.cachePut(key, copy, cached.at);
    }
  }

  private activityRows(header: string[], acts: Activity[]): Row[] {
    return acts.map((a) => encodeRow(ACTIVITY, header, a));
  }

  private async activityHeader(): Promise<string[]> {
    const g = await this.grids("activity");
    const h = gridHeader(g[ACTIVITY.name]);
    return h.length ? h : headerOf(ACTIVITY);
  }

  /**
   * Read-check-write on one row. The row is re-read from the backend so a stale cache can never
   * overwrite newer data; `expectedVersion` (when given) must match the stored version.
   */
  private async mutate<T extends { id: string; version: number }>(
    def: TableDef<T>,
    id: string,
    expectedVersion: number | null,
    fn: (current: T, ctx: { snapshot: Snapshot }) => { next: T; activity?: Activity[] } | Promise<{ next: T; activity?: Activity[] }>,
  ): Promise<T> {
    return withLock(`${def.name}:${id}`, async () => {
      let snap = await this.snapshot();
      const list = def.name === USERS.name ? snap.users : snap.requests;
      let located = (list as unknown as Located<T>[]).find((l) => l.item.id === id);
      if (!located) throw new HttpError(404, "Data tidak ditemukan.");
      let header = snap.headers[def.name] ?? headerOf(def);
      let raw = await this.backend.readRow(def.name, located.rowNumber);
      let current = raw ? decodeRow(def, header, raw) : null;
      if (!current || current.id !== id) {
        // Someone moved rows in the sheet. Reload and locate again.
        snap = await this.snapshot(true);
        const again = ((def.name === USERS.name ? snap.users : snap.requests) as unknown as Located<T>[]).find((l) => l.item.id === id);
        if (!again) throw new HttpError(404, "Data tidak ditemukan.");
        located = again;
        header = snap.headers[def.name] ?? headerOf(def);
        raw = await this.backend.readRow(def.name, located.rowNumber);
        current = raw ? decodeRow(def, header, raw) : null;
        if (!current || current.id !== id) throw new HttpError(409, "Spreadsheet sedang diubah. Coba lagi.");
      }
      if (expectedVersion !== null && current.version !== expectedVersion) {
        throw new HttpError(409, "Data ini baru saja diubah orang lain. Muat ulang lalu coba lagi.", { code: "conflict" });
      }
      const { next, activity = [] } = await fn(current, { snapshot: snap });
      const saved = { ...next, version: current.version + 1 } as T;
      if ("updatedAt" in saved) (saved as unknown as { updatedAt: string }).updatedAt = nowIso();
      const ops: WriteOp[] = [{ type: "update", tab: def.name, rowNumber: located.rowNumber, row: encodeRow(def, header, saved, raw ?? []) }];
      if (activity.length) ops.push({ type: "append", tab: ACTIVITY.name, rows: this.activityRows(await this.activityHeader(), activity) });
      await this.commit(ops);
      return saved;
    });
  }

  async updateRequest(
    id: string,
    expectedVersion: number | null,
    fn: (current: RequestItem, ctx: { snapshot: Snapshot }) => { next: RequestItem; activity?: Activity[] },
  ): Promise<RequestItem> {
    return this.mutate(REQUESTS, id, expectedVersion, fn);
  }

  async updateUser(id: string, expectedVersion: number | null, fn: (current: User, ctx: { snapshot: Snapshot }) => { next: User }): Promise<User> {
    return this.mutate(USERS, id, expectedVersion, fn);
  }

  /**
   * Removes an account: its row and its password row are blanked in place, so no other row moves
   * under a writer that holds its row number. Requests and activity keep the names they were saved with.
   */
  async deleteUser(id: string, expectedVersion: number, check: (current: User, ctx: { snapshot: Snapshot }) => void): Promise<void> {
    // One deletion at a time, so two admins deleting each other can't both pass the last-admin check.
    await withLock(`${this.ns}:delete-user`, () => withLock(`${USERS.name}:${id}`, async () => {
      const snap = await this.snapshot(true);
      const located = snap.users.find((u) => u.item.id === id);
      if (!located) throw new HttpError(404, "Akun ini sudah tidak ada.");
      if (located.item.version !== expectedVersion) {
        throw new HttpError(409, "Data ini baru saja diubah orang lain. Muat ulang lalu coba lagi.", { code: "conflict" });
      }
      check(located.item, { snapshot: snap });
      const blank = (tab: string, width: number): Row => Array.from({ length: Math.max(width, (snap.headers[tab] ?? []).length) }, () => "");
      const ops: WriteOp[] = [{ type: "update", tab: USERS.name, rowNumber: located.rowNumber, row: blank(USERS.name, headerOf(USERS).length) }];
      const credential = snap.credentials.find((c) => c.item.id === id);
      if (credential) ops.push({ type: "update", tab: CREDENTIALS.name, rowNumber: credential.rowNumber, row: blank(CREDENTIALS.name, headerOf(CREDENTIALS).length) });
      for (const d of snap.pushDevices.filter((p) => p.item.userId === id)) {
        ops.push({ type: "update", tab: PUSH_DEVICES.name, rowNumber: d.rowNumber, row: blank(PUSH_DEVICES.name, headerOf(PUSH_DEVICES).length) });
      }
      await this.commit(ops);
    }));
  }

  /** Request codes: DCM-YYMM-NNN, numbered per month of submission. */
  static nextCode(existing: string[], dateIso: string): string {
    const d = dateIso.slice(0, 10);
    const prefix = `DCM-${d.slice(2, 4)}${d.slice(5, 7)}-`;
    let max = 0;
    for (const c of existing) {
      if (c.startsWith(prefix)) max = Math.max(max, Number(c.slice(prefix.length)) || 0);
    }
    return prefix + String(max + 1).padStart(3, "0");
  }

  async createRequests(build: (codeFor: (date: string) => string, snapshot: Snapshot) => { items: RequestItem[]; activity: Activity[] }): Promise<RequestItem[]> {
    return withLock(`${this.ns}:create-request`, async () => {
      const snap = await this.snapshot(true);
      const codes = snap.requests.map((r) => r.item.code);
      const codeFor = (date: string) => {
        const code = Store.nextCode(codes, date || todayWIB());
        codes.push(code);
        return code;
      };
      const { items, activity } = build(codeFor, snap);
      if (!items.length) return [];
      const header = snap.headers[REQUESTS.name]?.length ? snap.headers[REQUESTS.name]! : headerOf(REQUESTS);
      const ops: WriteOp[] = [{ type: "append", tab: REQUESTS.name, rows: items.map((i) => encodeRow(REQUESTS, header, i)) }];
      if (activity.length) ops.push({ type: "append", tab: ACTIVITY.name, rows: this.activityRows(await this.activityHeader(), activity) });
      await this.commit(ops);
      return items;
    });
  }

  /**
   * Writes one Content Matrix sync in one batch: changed requests, new requests, new programs and
   * their activity. Each change is checked against the stored row: a field someone changed since
   * the plan was made keeps their value, and the next sync takes it from there.
   */
  async applyMatrixSync(input: {
    updates: Array<{ id: string; set: Partial<RequestItem>; expect: Partial<RequestItem>; matrix: RequestItem["matrix"] }>;
    creates: RequestItem[];
    programs: Program[];
    activity: Activity[];
  }): Promise<{ updated: number; created: number }> {
    if (!input.updates.length && !input.creates.length && !input.programs.length && !input.activity.length) return { updated: 0, created: 0 };
    return withLock(`${this.ns}:create-request`, async () => {
      const snap = await this.snapshot(true);
      const header = snap.headers[REQUESTS.name]?.length ? snap.headers[REQUESTS.name]! : headerOf(REQUESTS);
      const located = new Map(snap.requests.map((r) => [r.item.id, r]));
      const ops: WriteOp[] = [];
      const now = nowIso();
      let updated = 0;
      for (const u of input.updates) {
        const at = located.get(u.id);
        if (!at) continue;
        const cur = at.item;
        const next: RequestItem = { ...cur, matrix: u.matrix };
        for (const key of Object.keys(u.set) as Array<keyof RequestItem>) {
          if (JSON.stringify(cur[key]) === JSON.stringify(u.expect[key])) (next as unknown as Record<string, unknown>)[key] = u.set[key];
        }
        const dataChanged = Object.keys(u.set).length > 0;
        const saved: RequestItem = { ...next, version: cur.version + 1, updatedAt: dataChanged ? now : cur.updatedAt };
        // Only the cells the sync changes. An edit saved in the app since the read above, on this
        // isolate or another, keeps its other fields, and so do columns added to the sheet by hand.
        const keys: Array<keyof RequestItem> = [...(Object.keys(u.set) as Array<keyof RequestItem>).filter((k) => next[k] !== cur[k]), "matrix", "version", "updatedAt"];
        ops.push({ type: "cells", tab: REQUESTS.name, rowNumber: at.rowNumber, cells: encodeCells(REQUESTS, header, saved, keys) });
        updated++;
      }
      const codes = snap.requests.map((r) => r.item.code);
      const known = new Set(snap.requests.map((r) => r.item.sourceRef).filter(Boolean));
      const creates = input.creates.filter((c) => !c.sourceRef || !known.has(c.sourceRef));
      for (const c of creates) {
        c.code = Store.nextCode(codes, c.submittedAt || todayWIB());
        codes.push(c.code);
      }
      if (creates.length) ops.push({ type: "append", tab: REQUESTS.name, rows: creates.map((c) => encodeRow(REQUESTS, header, c)) });
      if (input.programs.length) {
        const progHeader = snap.headers[PROGRAMS.name]?.length ? snap.headers[PROGRAMS.name]! : headerOf(PROGRAMS);
        ops.push({ type: "append", tab: PROGRAMS.name, rows: input.programs.map((p) => encodeRow(PROGRAMS, progHeader, p)) });
      }
      const ids = new Set([...located.keys(), ...creates.map((c) => c.id)]);
      const acts = input.activity.filter((a) => ids.has(a.requestId));
      if (acts.length) ops.push({ type: "append", tab: ACTIVITY.name, rows: this.activityRows(await this.activityHeader(), acts) });
      if (ops.length) await this.commit(ops);
      return { updated, created: creates.length };
    });
  }

  /** Every activity row, for the matrix sync's first look at requests imported earlier. */
  async allActivity(): Promise<Activity[]> {
    const g = await this.grids("activity");
    return decodeTable(ACTIVITY, g[ACTIVITY.name]).map((a) => a.item);
  }

  async addActivity(acts: Activity[]): Promise<void> {
    if (!acts.length) return;
    await this.commit([{ type: "append", tab: ACTIVITY.name, rows: this.activityRows(await this.activityHeader(), acts) }]);
  }

  /** `check` runs on a fresh read under the lock and throws to refuse. */
  async createUser(user: Omit<User, "id" | "version" | "createdAt" | "updatedAt">, check?: (snap: Snapshot) => void): Promise<User> {
    return withLock(`${this.ns}:create-user`, async () => {
      const snap = await this.snapshot(true);
      if (user.email && snap.users.some((u) => u.item.email === user.email)) throw new HttpError(409, "E-mail ini sudah terdaftar.");
      check?.(snap);
      const now = nowIso();
      const created: User = { ...user, id: newId(), version: 1, createdAt: now, updatedAt: now };
      const header = snap.headers[USERS.name]?.length ? snap.headers[USERS.name]! : headerOf(USERS);
      await this.commit([{ type: "append", tab: USERS.name, rows: [encodeRow(USERS, header, created)] }]);
      return created;
    });
  }

  /**
   * Sign-up: the user row and its password hash in one write. `isTaken` runs on a fresh read
   * under the lock, so two people can't claim the same name at once.
   */
  async createAccount(
    user: Omit<User, "id" | "version" | "createdAt" | "updatedAt">,
    hash: string,
    isTaken: (snap: Snapshot) => boolean,
  ): Promise<User> {
    return withLock(`${this.ns}:create-user`, async () => {
      const snap = await this.snapshot(true);
      if (isTaken(snap)) {
        throw new HttpError(409, "Nama ini sudah dipakai akun lain. Tambahkan nama belakang atau inisial.", {
          fields: { name: "Nama ini sudah dipakai akun lain. Tambahkan nama belakang atau inisial." },
        });
      }
      const now = nowIso();
      const created: User = { ...user, id: newId(), version: 1, createdAt: now, updatedAt: now };
      const cred: Credential = { id: created.id, hash, updatedAt: now, version: 1 };
      const userHeader = snap.headers[USERS.name]?.length ? snap.headers[USERS.name]! : headerOf(USERS);
      const credHeader = snap.headers[CREDENTIALS.name]?.length ? snap.headers[CREDENTIALS.name]! : headerOf(CREDENTIALS);
      await this.commit([
        { type: "append", tab: USERS.name, rows: [encodeRow(USERS, userHeader, created)] },
        { type: "append", tab: CREDENTIALS.name, rows: [encodeRow(CREDENTIALS, credHeader, cred)] },
      ]);
      return created;
    });
  }

  /** Sets or replaces a user's password hash. */
  async setPassword(userId: string, hash: string): Promise<void> {
    await withLock(`${this.ns}:credentials`, async () => {
      const snap = await this.snapshot(true);
      const header = snap.headers[CREDENTIALS.name]?.length ? snap.headers[CREDENTIALS.name]! : headerOf(CREDENTIALS);
      const existing = snap.credentials.find((c) => c.item.id === userId);
      const row: Credential = { id: userId, hash, updatedAt: nowIso(), version: (existing?.item.version ?? 0) + 1 };
      await this.commit([
        existing
          ? { type: "update", tab: CREDENTIALS.name, rowNumber: existing.rowNumber, row: encodeRow(CREDENTIALS, header, row) }
          : { type: "append", tab: CREDENTIALS.name, rows: [encodeRow(CREDENTIALS, header, row)] },
      ]);
    });
  }

  /**
   * Saves a device's push subscription for a user. Writes only when something changed, since the
   * app sends it again every time it opens. A device someone else signed in on moves to this user.
   */
  async savePushDevice(device: Omit<PushDevice, "createdAt">): Promise<void> {
    const same = (d: PushDevice) => d.userId === device.userId && d.endpoint === device.endpoint && d.p256dh === device.p256dh && d.auth === device.auth;
    const cached = (await this.snapshot()).pushDevices.find((d) => d.item.id === device.id);
    if (cached && same(cached.item)) return;
    await withLock(`${this.ns}:push`, async () => {
      const snap = await this.snapshot(true);
      const existing = snap.pushDevices.find((d) => d.item.id === device.id);
      if (existing && same(existing.item)) return;
      const header = snap.headers[PUSH_DEVICES.name]?.length ? snap.headers[PUSH_DEVICES.name]! : headerOf(PUSH_DEVICES);
      const row: PushDevice = { ...device, createdAt: existing?.item.createdAt ?? nowIso() };
      const encoded = encodeRow(PUSH_DEVICES, header, row);
      // The oldest go first, and the new device takes over a row that comes free.
      const extra = snap.pushDevices
        .filter((d) => d.item.userId === device.userId && d.item.id !== device.id)
        .sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt))
        .slice(MAX_PUSH_DEVICES - 1)
        .map((d) => d.rowNumber);
      const at = existing?.rowNumber ?? extra.shift();
      await this.commit([
        at
          ? { type: "update", tab: PUSH_DEVICES.name, rowNumber: at, row: encoded }
          : { type: "append", tab: PUSH_DEVICES.name, rows: [encoded] },
        ...extra.map((rowNumber): WriteOp => ({ type: "update", tab: PUSH_DEVICES.name, rowNumber, row: encoded.map(() => "") })),
      ]);
    });
  }

  /** Forgets devices (turned off, or gone at the push service). Rows are blanked in place. */
  async removePushDevices(ids: string[], onlyUser?: string): Promise<void> {
    if (ids.length) await this.blankPushDevices((d) => ids.includes(d.id) && (!onlyUser || d.userId === onlyUser));
  }

  /** Forgets every device of an account, when its sessions end. */
  async forgetUserDevices(userId: string): Promise<void> {
    await this.blankPushDevices((d) => d.userId === userId);
  }

  private async blankPushDevices(match: (d: PushDevice) => boolean): Promise<void> {
    await withLock(`${this.ns}:push`, async () => {
      const snap = await this.snapshot(true);
      const width = Math.max(headerOf(PUSH_DEVICES).length, (snap.headers[PUSH_DEVICES.name] ?? []).length);
      const ops: WriteOp[] = snap.pushDevices
        .filter((d) => match(d.item))
        .map((d) => ({ type: "update", tab: PUSH_DEVICES.name, rowNumber: d.rowNumber, row: Array.from({ length: width }, () => "") }));
      if (ops.length) await this.commit(ops);
    });
  }

  /** Finds a user by e-mail (fresh read when missing from cache) or creates it. */
  async findOrCreateUser(email: string, create: () => Omit<User, "id" | "version" | "createdAt" | "updatedAt">): Promise<User> {
    const cached = (await this.snapshot()).users.find((u) => u.item.email === email);
    if (cached) return cached.item;
    return withLock(`${this.ns}:create-user`, async () => {
      const snap = await this.snapshot(true);
      const existing = snap.users.find((u) => u.item.email === email);
      if (existing) return existing.item;
      const now = nowIso();
      const created: User = { ...create(), id: newId(), version: 1, createdAt: now, updatedAt: now };
      const header = snap.headers[USERS.name]?.length ? snap.headers[USERS.name]! : headerOf(USERS);
      await this.commit([{ type: "append", tab: USERS.name, rows: [encodeRow(USERS, header, created)] }]);
      return created;
    });
  }

  async saveSetting(key: string, value: unknown, actor: string): Promise<void> {
    await withLock(`${this.ns}:settings`, async () => {
      const snap = await this.snapshot(true);
      const header = snap.headers[SETTINGS.name]?.length ? snap.headers[SETTINGS.name]! : headerOf(SETTINGS);
      const row: SettingRow = { key, value, updatedAt: nowIso(), updatedBy: actor };
      const existing = snap.settingRows.find((s) => s.item.key === key);
      await this.commit([
        existing
          ? { type: "update", tab: SETTINGS.name, rowNumber: existing.rowNumber, row: encodeRow(SETTINGS, header, row) }
          : { type: "append", tab: SETTINGS.name, rows: [encodeRow(SETTINGS, header, row)] },
      ]);
    });
  }

  /**
   * Marks `day` as done for a once-a-day job and says whether this caller got it. Reads the sheet
   * fresh under the settings lock, so of two isolates racing, the second sees the first's mark.
   */
  async claimDay(key: string, day: string): Promise<boolean> {
    return withLock(`${this.ns}:settings`, async () => {
      const snap = await this.snapshot(true);
      const existing = snap.settingRows.find((s) => s.item.key === key);
      if ((existing?.item.value as { day?: string } | null)?.day === day) return false;
      const header = snap.headers[SETTINGS.name]?.length ? snap.headers[SETTINGS.name]! : headerOf(SETTINGS);
      const row: SettingRow = { key, value: { day }, updatedAt: nowIso(), updatedBy: "system" };
      await this.commit([
        existing
          ? { type: "update", tab: SETTINGS.name, rowNumber: existing.rowNumber, row: encodeRow(SETTINGS, header, row) }
          : { type: "append", tab: SETTINGS.name, rows: [encodeRow(SETTINGS, header, row)] },
      ]);
      return true;
    });
  }

  async replaceDepartments(items: Department[]): Promise<void> {
    await this.replace(DEPARTMENTS, items);
  }

  async replacePrograms(items: Program[]): Promise<void> {
    await this.replace(PROGRAMS, items);
  }

  private async replace<T>(def: TableDef<T>, items: T[]): Promise<void> {
    await withLock(`${this.ns}:${def.name}`, async () => {
      const snap = await this.snapshot(true);
      const header = snap.headers[def.name]?.length ? snap.headers[def.name]! : headerOf(def);
      await this.commit([{ type: "replace", tab: def.name, rows: [header, ...items.map((i) => encodeRow(def, header, i))] }]);
    });
  }

  // ---- Tracker Proker ----------------------------------------------------

  /** The tracker tabs, read in one Sheets request and cached like the core tabs. */
  async tracker(fresh: Freshness = false): Promise<TrackerSnapshot> {
    const g = await this.grids("tracker", fresh);
    return {
      tasks: decodeTable(PROKER_TASKS, g[PROKER_TASKS.name]).map((l) => ({ ...l, item: cleanTask(l.item) })),
      taskRows: g[PROKER_TASKS.name] ?? [],
      // Two first runs at once can both seed; the copies share ids, so keep the first.
      categories: decodeTable(PROKER_CATEGORIES, g[PROKER_CATEGORIES.name])
        .map((c) => c.item)
        .filter((c, i, all) => all.findIndex((o) => o.id === c.id) === i)
        .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label)),
      members: decodeTable(PROKER_MEMBERS, g[PROKER_MEMBERS.name], "user_id").filter((m) => (DCM_DIVISIONS as readonly string[]).includes(m.item.division)),
      drive: decodeTable(PROKER_DRIVE, g[PROKER_DRIVE.name])
        .map((d) => d.item)
        .sort((a, b) => a.sort - b.sort),
      history: decodeTable(PROKER_HISTORY, g[PROKER_HISTORY.name]).map((h) => h.item),
      headers: Object.fromEntries(TRACKER_TABS.map((t) => [t, gridHeader(g[t])])),
    };
  }

  private trackerHeader(snap: TrackerSnapshot, def: TableDef<unknown>): string[] {
    const h = snap.headers[def.name];
    return h?.length ? h : headerOf(def);
  }

  private historyOps(snap: TrackerSnapshot, entries: ProkerHistory[]): WriteOp[] {
    if (!entries.length) return [];
    const header = this.trackerHeader(snap, PROKER_HISTORY as TableDef<unknown>);
    return [{ type: "append", tab: PROKER_HISTORY.name, rows: entries.map((h) => encodeRow(PROKER_HISTORY, header, h)) }];
  }

  /** Adds tasks. `build` runs on a fresh read under the lock, so it sees every task already there. */
  async createProkerTasks(build: (snap: TrackerSnapshot) => { tasks: ProkerTask[]; history: ProkerHistory[]; drive?: ProkerDriveEntry[] }): Promise<ProkerTask[]> {
    return withLock(`${this.ns}:proker`, async () => {
      const snap = await this.tracker(true);
      const { tasks, history, drive = [] } = build(snap);
      const ops: WriteOp[] = [];
      if (tasks.length) {
        const header = this.trackerHeader(snap, PROKER_TASKS as TableDef<unknown>);
        ops.push({ type: "append", tab: PROKER_TASKS.name, rows: tasks.map((t) => encodeRow(PROKER_TASKS, header, t)) });
      }
      if (drive.length) {
        const header = this.trackerHeader(snap, PROKER_DRIVE as TableDef<unknown>);
        ops.push({ type: "append", tab: PROKER_DRIVE.name, rows: drive.map((d) => encodeRow(PROKER_DRIVE, header, d)) });
      }
      ops.push(...this.historyOps(snap, history));
      if (ops.length) await this.commit(ops);
      return tasks;
    });
  }

  /**
   * Read-check-write on one task, like `mutate` for requests: a fresh read under the lock, the
   * version the admin saw must still be the stored one, and the saved row carries version + 1.
   * When `fn` hands back the current task, nothing changed and nothing is written.
   */
  async updateProkerTask(
    id: string,
    expectedVersion: number | null,
    fn: (current: ProkerTask, snap: TrackerSnapshot) => { next: ProkerTask; history?: ProkerHistory[] },
  ): Promise<ProkerTask> {
    return withLock(`${this.ns}:proker`, async () => {
      const snap = await this.tracker(true);
      const located = snap.tasks.find((t) => t.item.id === id);
      if (!located) throw new HttpError(404, "Task ini tidak ditemukan.");
      if (expectedVersion !== null && located.item.version !== expectedVersion) {
        throw new HttpError(409, "Task ini baru saja diubah admin lain. Muat ulang lalu coba lagi.", { code: "conflict" });
      }
      const { next, history = [] } = fn(located.item, snap);
      if (next === located.item) return located.item;
      const saved: ProkerTask = { ...next, id, version: located.item.version + 1, updatedAt: nowIso() };
      const header = this.trackerHeader(snap, PROKER_TASKS as TableDef<unknown>);
      await this.commit([
        { type: "update", tab: PROKER_TASKS.name, rowNumber: located.rowNumber, row: encodeRow(PROKER_TASKS, header, saved, snap.taskRows[located.rowNumber - 1]) },
        ...this.historyOps(snap, history),
      ]);
      return saved;
    });
  }

  /** Sets a DCM admin's team. An empty division forgets it: the row is blanked in place. */
  async setProkerMember(userId: string, division: DcmDivision | "", actor: string): Promise<void> {
    await withLock(`${this.ns}:proker`, async () => {
      const snap = await this.tracker(true);
      const header = this.trackerHeader(snap, PROKER_MEMBERS as TableDef<unknown>);
      const existing = snap.members.find((m) => m.item.id === userId);
      if (!division) {
        if (existing) await this.commit([{ type: "update", tab: PROKER_MEMBERS.name, rowNumber: existing.rowNumber, row: header.map(() => "") }]);
        return;
      }
      const row: ProkerMember = { id: userId, division, updatedAt: nowIso(), updatedBy: actor };
      await this.commit([
        existing
          ? { type: "update", tab: PROKER_MEMBERS.name, rowNumber: existing.rowNumber, row: encodeRow(PROKER_MEMBERS, header, row) }
          : { type: "append", tab: PROKER_MEMBERS.name, rows: [encodeRow(PROKER_MEMBERS, header, row)] },
      ]);
    });
  }

  /** Replaces the category list. `build` runs on the fresh read under the lock, so it can refuse removing one in use. */
  async replaceProkerCategories(build: (snap: TrackerSnapshot) => ProkerCategory[]): Promise<ProkerCategory[]> {
    return this.replaceTrackerTab(PROKER_CATEGORIES, build);
  }

  async replaceProkerDrive(build: (snap: TrackerSnapshot) => ProkerDriveEntry[]): Promise<ProkerDriveEntry[]> {
    return this.replaceTrackerTab(PROKER_DRIVE, build);
  }

  private async replaceTrackerTab<T>(def: TableDef<T>, build: (snap: TrackerSnapshot) => T[]): Promise<T[]> {
    return withLock(`${this.ns}:proker`, async () => {
      const snap = await this.tracker(true);
      const items = build(snap);
      const header = this.trackerHeader(snap, def as TableDef<unknown>);
      await this.commit([{ type: "replace", tab: def.name, rows: [header, ...items.map((i) => encodeRow(def, header, i))] }]);
      return items;
    });
  }
}
