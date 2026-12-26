// Runs the Content Matrix sync: reads the matrix, plans the changes (shared/matrix.ts), writes the
// matrix first and the app second. Writing the matrix first means a failure in between leaves the
// matrix holding the app's value, which the next sync reads as already in step.
//
// Pages Functions have no scheduled jobs, so the sync runs in the background of ordinary API
// calls, at most once a minute (sooner right after a request changes), and when an admin asks.

import { dateToSerial } from "../../shared/dates";
import { gridFromSheetsApi, isImportTab } from "../../shared/importer";
import { spreadsheetIdFrom } from "../../shared/links";
import { lastUsedRow, optionKey, planMatrixSync, readMatrix, type CellWrite, type MatrixBlock, type MatrixOptions, type SyncEntry, type SyncSettings, type SyncStatus } from "../../shared/matrix";

export type { SyncSettings, SyncStatus };
import type { Activity } from "../../shared/types";
import type { Env } from "../env";
import { a1, type SheetsApi } from "../google/sheetsApi";
import type { Store } from "../store/store";
import { HttpError, newId, nowIso, sleep } from "../util";

export const SYNC_KEY = "matrix_sync";
export const STATUS_KEY = "matrix_sync_status";

/** The smallest set of reads and writes the sync needs, so tests can stand in for Google. */
export type MatrixApi = Pick<SheetsApi, "meta" | "get" | "batchGet" | "batchUpdate">;

/** Limits for one automatic run. Larger changes wait for an admin to run the sync by hand. */
export const AUTO_LIMITS = { missing: 5, removed: 5, created: 10, appended: 10, writes: 80, pulled: 40 };

const GRID_FIELDS =
  "sheets(properties(title),data(startRow,startColumn,rowData(values(formattedValue,effectiveValue,effectiveFormat.numberFormat.type,hyperlink,textFormatRuns.format.link.uri,chipRuns.chip.richLinkProperties.uri))))";
const RULE_FIELDS = "sheets(properties(title),data(startRow,startColumn,rowData(values(dataValidation(condition(type,values(userEnteredValue)),strict)))))";
const META_TTL = 10 * 60_000;

interface Meta {
  title: string;
  tabs: Array<{ title: string; sheetId: number; rows: number }>;
}

const metaCache = new Map<string, { at: number; meta: Meta }>();

const maxRows = (rows: number) => Math.min(Math.max(rows, 1), 1500);

/** Each tab column by column, as read before the grid. */
type TabColumns = Map<string, unknown[][]>;

/**
 * Where each tab's used rows end (see lastUsedRow), and the values that say so. A tab the read
 * leaves out is read in full.
 */
async function usedRows(api: MatrixApi, sid: string, tabs: Meta["tabs"]): Promise<{ used: Map<string, number>; columns: TabColumns }> {
  const got = await api.batchGet(sid, tabs.map((t) => a1(t.title, `A1:CZ${maxRows(t.rows)}`)), "COLUMNS");
  const used = new Map<string, number>();
  const columns: TabColumns = new Map();
  tabs.forEach((t, i) => {
    const range = got[i];
    if (range) columns.set(t.title, range.values ?? []);
    if (range) used.set(t.title, range.values ? Math.min(lastUsedRow(t.title, range.values), maxRows(t.rows)) : 1);
  });
  return { used, columns };
}

/** One row of a column-by-column read, without its empty end, so two reads compare. */
function rowText(columns: unknown[][], index: number): string {
  const row = columns.map((c) => c[index] ?? "");
  while (row.length && row[row.length - 1] === "") row.pop();
  return JSON.stringify(row);
}

/**
 * Whether a row the sync is about to write holds something else than when it was read. Writes go to
 * row numbers, so a row someone inserted, deleted or sorted in between would send them to another
 * request's row. Reads only the rows between the first and the last write of each tab.
 */
async function rowsMoved(api: MatrixApi, sid: string, meta: Meta, writes: CellWrite[], before: TabColumns): Promise<boolean> {
  const rows = new Map<string, Set<number>>();
  // A new row past the tab's end isn't there to read: Google refuses a range that starts outside the grid.
  const last = new Map(meta.tabs.map((t) => [t.title, t.rows]));
  for (const w of writes) if (before.has(w.tab) && w.row <= (last.get(w.tab) ?? 0)) rows.set(w.tab, (rows.get(w.tab) ?? new Set()).add(w.row));
  if (!rows.size) return false;
  const spans = [...rows].map(([tab, set]) => ({ tab, set, from: Math.min(...set), to: Math.max(...set) }));
  const got = await api.batchGet(sid, spans.map((s) => a1(s.tab, `A${s.from}:CZ${s.to}`)), "COLUMNS");
  return spans.some((s, i) => {
    const now = got[i]?.values ?? [];
    return [...s.set].some((row) => rowText(now, row - s.from) !== rowText(before.get(s.tab)!, row - 1));
  });
}
const optionCache = new Map<string, { at: number; key: string; options: Record<string, MatrixOptions> }>();

async function readMeta(api: MatrixApi, sid: string, fresh = false): Promise<Meta> {
  const hit = metaCache.get(sid);
  if (!fresh && hit && Date.now() - hit.at < META_TTL) return hit.meta;
  const raw = (await api.meta(sid, "properties.title,sheets.properties(title,sheetId,gridProperties(rowCount))")) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string; sheetId?: number; gridProperties?: { rowCount?: number } } }>;
  };
  const meta: Meta = {
    title: raw.properties?.title ?? "Content Matrix",
    tabs: (raw.sheets ?? []).map((s) => ({
      title: s.properties?.title ?? "",
      sheetId: s.properties?.sheetId ?? 0,
      rows: s.properties?.gridProperties?.rowCount ?? 1000,
    })),
  };
  metaCache.set(sid, { at: Date.now(), meta });
  return meta;
}

/** Dropdown choices per block column, read from the first two rows under each header. */
async function readOptions(api: MatrixApi, sid: string, blocks: MatrixBlock[]): Promise<Record<string, MatrixOptions>> {
  const tabs = new Map<string, number>();
  for (const b of blocks) tabs.set(b.tab, b.headerRow);
  // The choices are kept per column, so a column added or moved asks for them again.
  const key = blocks.map((b) => `${b.tab}:${b.headerRow}:${Object.entries(b.cols).join(";")}`).join("|");
  const hit = optionCache.get(sid);
  if (hit && hit.key === key && Date.now() - hit.at < META_TTL) return hit.options;

  const params = new URLSearchParams({ fields: RULE_FIELDS });
  for (const [tab, header] of tabs) params.append("ranges", a1(tab, `A${header + 1}:CZ${header + 2}`));
  const raw = (await api.get(sid, params)) as {
    sheets?: Array<{
      properties?: { title?: string };
      data?: Array<{
        startColumn?: number;
        rowData?: Array<{ values?: Array<{ dataValidation?: { strict?: boolean; condition?: { type?: string; values?: Array<{ userEnteredValue?: string }> } } }> }>;
      }>;
    }>;
  };
  const lists = new Map<string, { values: Set<string>; strict: boolean; ranges: string[] }>();
  for (const sheet of raw.sheets ?? []) {
    const tab = sheet.properties?.title ?? "";
    for (const d of sheet.data ?? []) {
      for (const rd of d.rowData ?? []) {
        (rd.values ?? []).forEach((cell, j) => {
          const rule = cell.dataValidation;
          const type = rule?.condition?.type;
          if (type !== "ONE_OF_LIST" && type !== "ONE_OF_RANGE") return;
          const k = optionKey(tab, (d.startColumn ?? 0) + j);
          const entry = lists.get(k) ?? { values: new Set<string>(), strict: false, ranges: [] };
          entry.strict ||= rule?.strict === true;
          for (const v of rule?.condition?.values ?? []) {
            const text = String(v.userEnteredValue ?? "").trim();
            if (!text) continue;
            if (type === "ONE_OF_LIST") entry.values.add(text);
            else entry.ranges.push(text.replace(/^=/, ""));
          }
          lists.set(k, entry);
        });
      }
    }
  }
  const ranges = [...new Set([...lists.values()].flatMap((l) => l.ranges))];
  if (ranges.length) {
    const got = await api.batchGet(sid, ranges);
    const byRange = new Map<string, string[]>();
    got.forEach((vr, i) => byRange.set(ranges[i]!, (vr.values ?? []).flat().map((v) => String(v ?? "").trim()).filter(Boolean)));
    for (const l of lists.values()) for (const r of l.ranges) for (const v of byRange.get(r) ?? []) l.values.add(v);
  }
  const options: Record<string, MatrixOptions> = {};
  for (const [k, l] of lists) if (l.values.size) options[k] = { values: [...l.values], strict: l.strict };
  optionCache.set(sid, { at: Date.now(), key, options });
  return options;
}

function cellRequest(sheetId: number, w: CellWrite): unknown {
  const start = { sheetId, rowIndex: w.row - 1, columnIndex: w.col };
  const one = (value: Record<string, unknown>, fields: string) => ({ updateCells: { start, rows: [{ values: [value] }], fields } });
  switch (w.value.t) {
    case "text":
      return one({ userEnteredValue: { stringValue: w.value.v } }, "userEnteredValue");
    case "link":
      return one(
        { userEnteredValue: { stringValue: w.value.v }, textFormatRuns: [{ startIndex: 0, format: { link: { uri: w.value.url } } }] },
        "userEnteredValue,textFormatRuns",
      );
    case "date": {
      const serial = dateToSerial(w.value.iso);
      if (serial === null) return one({}, "userEnteredValue");
      return one(
        { userEnteredValue: { numberValue: serial }, userEnteredFormat: { numberFormat: { type: "DATE", pattern: "d mmmm yyyy" } } },
        "userEnteredValue,userEnteredFormat.numberFormat",
      );
    }
    case "clear":
      // A whole row: values, links and chips go (a new value erases chips); formats and dropdowns stay.
      if (w.span) return { updateCells: { start, rows: [{ values: Array.from({ length: w.span }, () => ({})) }], fields: "userEnteredValue,textFormatRuns" } };
      return one({}, "userEnteredValue");
  }
}

/** The matrix requests for a plan's writes, growing a tab first when a new row falls past its end. */
export function writeRequests(meta: Meta, writes: CellWrite[]): unknown[] {
  const out: unknown[] = [];
  const tabs = new Map(meta.tabs.map((t) => [t.title, t]));
  const deepest = new Map<string, number>();
  for (const w of writes) deepest.set(w.tab, Math.max(deepest.get(w.tab) ?? 0, w.row));
  for (const [tab, row] of deepest) {
    const t = tabs.get(tab);
    if (t && row > t.rows) out.push({ appendDimension: { sheetId: t.sheetId, dimension: "ROWS", length: row - t.rows } });
  }
  for (const w of writes) {
    const t = tabs.get(w.tab);
    if (t) out.push(cellRequest(t.sheetId, w));
  }
  return out;
}

/** The app's public address: a preview deployment links to the production one. */
export function appOrigin(url: string): string {
  const u = new URL(url);
  const preview = u.hostname.match(/^[^.]+\.([^.]+\.pages\.dev)$/);
  return preview ? `https://${preview[1]}` : u.origin;
}

function setting<T>(store: { settingRows: Array<{ item: { key: string; value: unknown } }> }, key: string): T | undefined {
  return store.settingRows.find((s) => s.item.key === key)?.item.value as T | undefined;
}

export interface RunOptions {
  dryRun: boolean;
  /** Skip the limits for one run (an admin pressed the button). */
  force: boolean;
  manual: boolean;
  actor: string;
}

export async function runMatrixSync(api: MatrixApi, store: Store, url: string, opts: RunOptions, retry = false): Promise<SyncStatus> {
  const snap = await store.snapshot("recent");
  const sid = spreadsheetIdFrom(snap.settings.org.sheetUrl ?? "");
  if (!sid) throw new HttpError(400, "Isi link Content Matrix di Pengaturan dulu.");
  const status: SyncStatus = {
    at: nowIso(),
    ok: false,
    dryRun: opts.dryRun,
    manual: opts.manual,
    title: "",
    counts: { linked: 0, pulled: 0, pushed: 0, created: 0, appended: 0, missing: 0, removed: 0, conflicts: 0 },
    writes: 0,
    entries: [],
  };
  try {
    const meta = await readMeta(api, sid);
    status.title = meta.title;
    const tabs = meta.tabs.filter((t) => isImportTab(t.title));
    if (!tabs.length) throw new HttpError(400, "Tab Request Design tidak ditemukan di Content Matrix.");
    const { used, columns } = await usedRows(api, sid, tabs);
    const params = new URLSearchParams({ fields: GRID_FIELDS });
    for (const t of tabs) params.append("ranges", a1(t.title, `A1:CZ${used.get(t.title) ?? maxRows(t.rows)}`));
    const sheets = gridFromSheetsApi(await api.get(sid, params));
    const matrix = readMatrix(sheets, { sid, title: meta.title, departments: snap.departments });
    if (!matrix.blocks.length) throw new HttpError(400, "Header tab Request Design tidak terbaca. Pastikan judul kolomnya tidak berubah.");
    const options = await readOptions(api, sid, matrix.blocks);

    const requests = snap.requests.map((r) => r.item);
    const origin = appOrigin(url);
    // The edit history matters only when the sync first links a request someone already changed,
    // which is rare and needs the whole activity table: plan without it, and again with it if asked.
    let history: Map<string, Activity[]> | null = null;
    let wantsHistory = false;
    const planNow = () =>
      planMatrixSync({
        sheet: matrix,
        options,
        requests,
        users: snap.users.map((u) => u.item),
        programs: snap.programs,
        departments: snap.departments,
        activityOf: (id) => {
          if (!history) wantsHistory = true;
          return history?.get(id) ?? [];
        },
        appUrl: (id) => `${origin}/requests/${id}`,
        newId,
      });
    let plan = planNow();
    if (wantsHistory) {
      history = new Map();
      for (const a of (await store.allActivity()).sort((x, y) => x.at.localeCompare(y.at))) {
        const list = history.get(a.requestId) ?? [];
        list.push(a);
        history.set(a.requestId, list);
      }
      plan = planNow();
    }
    status.counts = plan.counts;
    status.writes = plan.writes.length;
    status.entries = [...plan.entries.slice(0, 120), ...matrix.warnings.map((w): SyncEntry => ({ type: "issue", title: matrix.title, detail: w }))];

    if (!opts.dryRun) {
      // A missing row cancels its request, so a matrix emptied or read wrong must never cancel many
      // at once on its own.
      const over =
        plan.counts.missing > AUTO_LIMITS.missing
          ? `${plan.counts.missing} request yang barisnya hilang dari matrix`
          : plan.counts.removed > AUTO_LIMITS.removed
            ? `${plan.counts.removed} baris matrix yang akan dikosongkan`
            : plan.counts.created > AUTO_LIMITS.created
          ? `${plan.counts.created} request baru dari matrix`
          : plan.counts.appended > AUTO_LIMITS.appended
            ? `${plan.counts.appended} request baru ke matrix`
            : plan.writes.length > AUTO_LIMITS.writes
              ? `${plan.writes.length} sel matrix diubah`
              : plan.counts.pulled > AUTO_LIMITS.pulled
                ? `${plan.counts.pulled} request diubah dari matrix`
                : "";
      if (over && !opts.force) {
        status.needsConfirm = `Sinkron otomatis berhenti karena ada ${over} sekaligus. Cek pratinjau, lalu tekan Sinkronkan sekarang kalau sudah sesuai.`;
        status.ok = true;
        return status;
      }
      const writes = writeRequests(meta, plan.writes);
      if (writes.length) {
        if (await rowsMoved(api, sid, meta, plan.writes, columns)) {
          // Nothing is written yet, here or in the app. Read it all again once, then leave it to the next run.
          metaCache.delete(sid);
          if (!retry) return await runMatrixSync(api, store, url, opts, true);
          throw new HttpError(409, "Content Matrix sedang diedit, jadi sinkron ditunda. Coba lagi sebentar lagi.");
        }
        await api.batchUpdate(sid, writes);
        if (writes.some((w) => "appendDimension" in (w as object))) metaCache.delete(sid);
      }
      await store.applyMatrixSync({ updates: plan.updates, creates: plan.creates, programs: plan.programs, activity: plan.activity });
    }
    status.ok = true;
    return status;
  } catch (err) {
    // Rows added or removed by hand make the cached row counts wrong; read them again next time.
    metaCache.delete(sid);
    status.error = err instanceof HttpError ? err.message : "Sinkron gagal karena kesalahan di server.";
    if (!(err instanceof HttpError)) console.error(err);
    if (opts.manual) throw err;
    return status;
  }
}

// ---------------------------------------------------------------------------
// Running it

let running = false;
let lastAuto = 0;
let lastSaved: SyncStatus | null = null;

function sharedCache(): Cache | null {
  return typeof caches === "undefined" ? null : ((caches as unknown as { default?: Cache }).default ?? null);
}

/** One run at a time across isolates in a data centre (best effort: the Cache API has no locks). */
async function claim(origin: string, sid: string): Promise<(() => Promise<void>) | null> {
  if (running) return null;
  running = true;
  const release = async () => {
    running = false;
    await cache?.delete(key).catch(() => false);
  };
  const cache = sharedCache();
  const key = `${origin}/__cache/matrix/${sid}/lease`;
  if (!cache) return release;
  try {
    const held = await cache.match(key);
    if (held && ((await held.json()) as { until: number }).until > Date.now()) {
      running = false;
      return null;
    }
    const token = newId();
    await cache.put(key, new Response(JSON.stringify({ token, until: Date.now() + 40_000 }), { headers: { "cache-control": "max-age=40" } }));
    await sleep(150);
    const again = await cache.match(key);
    if (again && ((await again.json()) as { token: string }).token !== token) {
      running = false;
      return null;
    }
  } catch {
    /* the lease is an optimisation */
  }
  return release;
}

async function saveStatus(store: Store, status: SyncStatus, prev: SyncStatus | null): Promise<void> {
  const worth =
    status.manual ||
    status.entries.length > 0 ||
    !!status.error ||
    !!status.needsConfirm ||
    !prev ||
    !!prev.error ||
    !!prev.needsConfirm ||
    Date.now() - Date.parse(prev.at) > 15 * 60_000;
  if (!worth) return;
  lastSaved = status;
  await store.saveSetting(STATUS_KEY, status, "system");
}

export async function syncNow(api: MatrixApi, store: Store, url: string, opts: RunOptions): Promise<SyncStatus> {
  const snap = await store.snapshot("recent");
  const sid = spreadsheetIdFrom(snap.settings.org.sheetUrl ?? "") ?? "none";
  const release = await claim(new URL(url).origin, sid);
  if (!release) throw new HttpError(409, "Sinkron sedang berjalan. Coba lagi sebentar lagi.");
  try {
    const status = await runMatrixSync(api, store, url, opts);
    if (!opts.dryRun) await saveStatus(store, status, setting<SyncStatus>(snap, STATUS_KEY) ?? lastSaved);
    return status;
  } catch (err) {
    if (!opts.dryRun && err instanceof HttpError) {
      const failed: SyncStatus = {
        at: nowIso(),
        ok: false,
        dryRun: false,
        manual: true,
        title: "",
        error: err.message,
        counts: { linked: 0, pulled: 0, pushed: 0, created: 0, appended: 0, missing: 0, removed: 0, conflicts: 0 },
        writes: 0,
        entries: [],
      };
      await saveStatus(store, failed, null).catch(() => undefined);
    }
    throw err;
  } finally {
    await release();
  }
}

/**
 * The background run, started from ordinary API calls. Quietly does nothing when the sync is off,
 * ran less than `gapMs` ago, or another run holds the lease.
 */
export async function autoSync(env: Env, store: Store, url: string, api: () => MatrixApi, gapMs: number): Promise<void> {
  try {
    if (!env.GOOGLE_SERVICE_ACCOUNT) return;
    if (Date.now() - lastAuto < gapMs) return;
    const snap = await store.snapshot();
    if (!setting<SyncSettings>(snap, SYNC_KEY)?.enabled) return;
    const sid = spreadsheetIdFrom(snap.settings.org.sheetUrl ?? "");
    if (!sid) return;
    const cache = sharedCache();
    const lastKey = `${new URL(url).origin}/__cache/matrix/${sid}/last`;
    const seen = cache ? await cache.match(lastKey).catch(() => undefined) : undefined;
    if (seen && Date.now() - Number(await seen.text()) < gapMs) return;
    lastAuto = Date.now();
    await cache?.put(lastKey, new Response(String(lastAuto), { headers: { "cache-control": "max-age=300" } })).catch(() => undefined);
    const release = await claim(new URL(url).origin, sid);
    if (!release) return;
    try {
      const status = await runMatrixSync(api(), store, url, { dryRun: false, force: false, manual: false, actor: "system" });
      await saveStatus(store, status, setting<SyncStatus>(snap, STATUS_KEY) ?? lastSaved);
    } finally {
      await release();
    }
  } catch (err) {
    console.error("matrix sync", err);
  }
}

export function readSyncState(snap: { settingRows: Array<{ item: { key: string; value: unknown } }> }) {
  return {
    settings: setting<SyncSettings>(snap, SYNC_KEY) ?? { enabled: false, at: "", by: "" },
    status: setting<SyncStatus>(snap, STATUS_KEY) ?? null,
  };
}
