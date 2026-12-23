// Storage backends. All speak the same "grid" language (tabs of rows), so the Store above them
// behaves identically against Google Sheets in production and KV/memory during development.

import { SheetsApi, a1 } from "../google/sheetsApi";
import type { Cell, Row } from "./tables";

export type WriteOp =
  | { type: "append"; tab: string; rows: Row[] }
  /** rowNumber is the 1-based sheet row. */
  | { type: "update"; tab: string; rowNumber: number; row: Row }
  /** Some cells of one row, as [0-based column, value]. The row's other cells are not touched. */
  | { type: "cells"; tab: string; rowNumber: number; cells: Array<[number, Cell]> }
  /** Replaces the whole tab, header included. */
  | { type: "replace"; tab: string; rows: Row[] };

export interface TableSpec {
  name: string;
  header: string[];
}

export interface GridBackend {
  readonly kind: "sheets" | "kv" | "memory";
  /** Creates missing tabs and header columns. Returns the names of the tabs this call created. */
  ensure(tables: TableSpec[]): Promise<string[]>;
  read(tabs: string[]): Promise<Record<string, Row[]>>;
  readRow(tab: string, rowNumber: number): Promise<Row | null>;
  write(ops: WriteOp[]): Promise<void>;
}

export function applyOps(grids: Record<string, Row[]>, ops: WriteOp[]): void {
  for (const op of ops) {
    const grid = grids[op.tab];
    if (!grid) continue;
    if (op.type === "append") grid.push(...op.rows.map((r) => [...r]));
    else if (op.type === "update") grid[op.rowNumber - 1] = [...op.row];
    else if (op.type === "cells") {
      const row = [...(grid[op.rowNumber - 1] ?? [])];
      for (const [col, value] of op.cells) {
        while (row.length < col) row.push(null);
        row[col] = value;
      }
      grid[op.rowNumber - 1] = row;
    }
    else grids[op.tab] = op.rows.map((r) => [...r]);
  }
}

/** Neighbouring cells joined into runs, so a partial row costs as few Sheets requests as it can. */
export function cellRuns(cells: Array<[number, Cell]>): Array<{ col: number; row: Row }> {
  const runs: Array<{ col: number; row: Row }> = [];
  for (const [col, value] of [...cells].sort((a, b) => a[0] - b[0])) {
    const last = runs[runs.length - 1];
    if (last && last.col + last.row.length === col) last.row.push(value);
    else runs.push({ col, row: [value] });
  }
  return runs;
}

// ---------------------------------------------------------------------------

abstract class LocalBackend implements GridBackend {
  abstract readonly kind: "kv" | "memory";
  protected abstract load(tab: string): Promise<Row[] | null>;
  protected abstract save(tab: string, rows: Row[]): Promise<void>;

  async ensure(tables: TableSpec[]): Promise<string[]> {
    const created: string[] = [];
    for (const t of tables) {
      const grid = await this.load(t.name);
      if (!grid) {
        await this.save(t.name, [t.header]);
        created.push(t.name);
        continue;
      }
      const header = (grid[0] ?? []).map(String);
      const missing = t.header.filter((h) => !header.includes(h));
      if (missing.length) {
        grid[0] = [...header, ...missing];
        await this.save(t.name, grid);
      }
    }
    return created;
  }

  async read(tabs: string[]): Promise<Record<string, Row[]>> {
    const out: Record<string, Row[]> = {};
    for (const t of tabs) out[t] = (await this.load(t)) ?? [];
    return out;
  }

  async readRow(tab: string, rowNumber: number): Promise<Row | null> {
    const grid = await this.load(tab);
    return grid?.[rowNumber - 1] ?? null;
  }

  async write(ops: WriteOp[]): Promise<void> {
    const touched = [...new Set(ops.map((o) => o.tab))];
    const grids = await this.read(touched);
    applyOps(grids, ops);
    for (const t of touched) await this.save(t, grids[t] ?? []);
  }
}

const memory = new Map<string, Row[]>();

export class MemoryBackend extends LocalBackend {
  readonly kind = "memory" as const;
  constructor(private ns = "default") {
    super();
  }
  protected async load(tab: string) {
    const g = memory.get(`${this.ns}:${tab}`);
    return g ? g.map((r) => [...r]) : null;
  }
  protected async save(tab: string, rows: Row[]) {
    memory.set(`${this.ns}:${tab}`, rows.map((r) => [...r]));
  }
  static reset() {
    memory.clear();
  }
}

export class KvBackend extends LocalBackend {
  readonly kind = "kv" as const;
  constructor(private kv: KVNamespace) {
    super();
  }
  protected async load(tab: string) {
    return (await this.kv.get<Row[]>(`grid:${tab}`, "json")) ?? null;
  }
  protected async save(tab: string, rows: Row[]) {
    await this.kv.put(`grid:${tab}`, JSON.stringify(rows));
  }
}

// ---------------------------------------------------------------------------

interface SheetProps {
  sheetId: number;
  title: string;
  gridProperties?: { columnCount?: number; rowCount?: number };
}

function cellData(value: Cell) {
  if (value === null || value === "") return {};
  if (typeof value === "number") return { userEnteredValue: { numberValue: value } };
  if (typeof value === "boolean") return { userEnteredValue: { boolValue: value } };
  return { userEnteredValue: { stringValue: value } };
}

function rowData(row: Row) {
  return { values: row.map(cellData) };
}

export class SheetsBackend implements GridBackend {
  readonly kind = "sheets" as const;
  private props: Map<string, SheetProps> | null = null;

  constructor(
    private api: SheetsApi,
    readonly spreadsheetId: string,
  ) {}

  private async loadProps(force = false): Promise<Map<string, SheetProps>> {
    if (this.props && !force) return this.props;
    const meta = (await this.api.meta(this.spreadsheetId, "sheets.properties(sheetId,title,gridProperties(columnCount,rowCount))")) as {
      sheets?: Array<{ properties: SheetProps }>;
    };
    this.props = new Map((meta.sheets ?? []).map((s) => [s.properties.title, s.properties]));
    return this.props;
  }

  private async sheetId(tab: string): Promise<number> {
    let props = await this.loadProps();
    if (!props.has(tab)) props = await this.loadProps(true);
    const p = props.get(tab);
    if (!p) throw new Error(`Tab "${tab}" tidak ada di spreadsheet.`);
    return p.sheetId;
  }

  async ensure(tables: TableSpec[]): Promise<string[]> {
    let props = await this.loadProps(true);
    const create = tables.filter((t) => !props.has(t.name));
    let created: string[] = [];
    if (create.length) {
      try {
        const res = await this.api.batchUpdate(
          this.spreadsheetId,
          create.map((t) => ({
            addSheet: {
              properties: {
                title: t.name,
                gridProperties: { frozenRowCount: 1, columnCount: Math.max(26, t.header.length + 4), rowCount: 200 },
              },
            },
          })),
        );
        (res.replies ?? []).forEach((r) => {
          const p = (r as { addSheet?: { properties?: SheetProps } }).addSheet?.properties;
          if (p) props.set(p.title, p);
        });
        created = create.map((t) => t.name);
      } catch (err) {
        // batchUpdate is all-or-nothing. When two first requests race on an empty spreadsheet, one
        // of them loses with "a sheet with this name already exists": carry on with the winner's tabs.
        props = await this.loadProps(true);
        if (create.some((t) => !props.has(t.name))) throw err;
      }
    }

    const headers = await this.api.batchGet(this.spreadsheetId, tables.map((t) => a1(t.name, "1:1")));
    const requests: unknown[] = [];
    tables.forEach((t, i) => {
      const p = props.get(t.name);
      if (!p) return;
      const existing = (headers[i]?.values?.[0] ?? []).map((h) => String(h ?? "").trim());
      const missing = t.header.filter((h) => !existing.includes(h));
      if (!missing.length) return;
      const needCols = existing.length + missing.length;
      const have = p.gridProperties?.columnCount ?? 26;
      if (needCols > have) {
        requests.push({ appendDimension: { sheetId: p.sheetId, dimension: "COLUMNS", length: needCols - have + 2 } });
      }
      requests.push({
        updateCells: {
          start: { sheetId: p.sheetId, rowIndex: 0, columnIndex: existing.length },
          rows: [rowData(missing)],
          fields: "userEnteredValue",
        },
      });
      requests.push({
        repeatCell: {
          range: { sheetId: p.sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: { textFormat: { bold: true } } },
          fields: "userEnteredFormat.textFormat.bold",
        },
      });
    });
    if (requests.length) {
      await this.api.batchUpdate(this.spreadsheetId, requests);
      await this.loadProps(true);
    }
    return created;
  }

  async read(tabs: string[]): Promise<Record<string, Row[]>> {
    const ranges = await this.api.batchGet(this.spreadsheetId, tabs.map((t) => a1(t, "A1:ZZ")));
    const out: Record<string, Row[]> = {};
    tabs.forEach((t, i) => {
      out[t] = (ranges[i]?.values ?? []) as Row[];
    });
    return out;
  }

  async readRow(tab: string, rowNumber: number): Promise<Row | null> {
    const ranges = await this.api.batchGet(this.spreadsheetId, [a1(tab, `A${rowNumber}:ZZ${rowNumber}`)]);
    return (ranges[0]?.values?.[0] as Row | undefined) ?? null;
  }

  async write(ops: WriteOp[]): Promise<void> {
    const requests: unknown[] = [];
    for (const op of ops) {
      const sheetId = await this.sheetId(op.tab);
      if (op.type === "append") {
        requests.push({ appendCells: { sheetId, rows: op.rows.map(rowData), fields: "userEnteredValue" } });
      } else if (op.type === "update") {
        requests.push({
          updateCells: {
            start: { sheetId, rowIndex: op.rowNumber - 1, columnIndex: 0 },
            rows: [rowData(op.row)],
            fields: "userEnteredValue",
          },
        });
      } else if (op.type === "cells") {
        for (const run of cellRuns(op.cells)) {
          requests.push({
            updateCells: {
              start: { sheetId, rowIndex: op.rowNumber - 1, columnIndex: run.col },
              rows: [rowData(run.row)],
              fields: "userEnteredValue",
            },
          });
        }
      } else {
        requests.push({
          updateCells: {
            range: { sheetId, startRowIndex: 0, startColumnIndex: 0 },
            rows: op.rows.map(rowData),
            fields: "userEnteredValue",
          },
        });
      }
    }
    if (requests.length) await this.api.batchUpdate(this.spreadsheetId, requests);
  }
}
