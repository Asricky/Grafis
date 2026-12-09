// Storage setup: which tabs a first run creates, when the default departments are written, and
// how SHEET_ID is read. Runs against the in-memory backend and a fake Sheets client (no network).

import { describe, expect, it } from "vitest";
import { MemoryBackend, SheetsBackend } from "../server/store/backends";
import { Store } from "../server/store/store";
import { getStore } from "../server/store/index";
import { serviceAccountEmail } from "../server/google/serviceAccount";
import type { SheetsApi } from "../server/google/sheetsApi";
import { DEFAULT_DEPARTMENTS } from "../shared/constants";
import { ALL_TABLES, DEPARTMENTS, encodeRow, headerOf, type TableDef } from "../server/store/tables";

const ALL_SPECS = ALL_TABLES.map((t) => ({ name: t.name, header: headerOf(t as TableDef<unknown>) }));

const FAKE_SA = JSON.stringify({ client_email: "sheets-bot@test-project.iam.gserviceaccount.com", private_key: "not-a-real-key" });
const FAKE_SHEET_ID = "1TestSpreadsheetId000000000000000000000000";

describe("MemoryBackend.ensure", () => {
  it("reports only the tabs it created", async () => {
    const backend = new MemoryBackend("ensure-report");
    const specs = [
      { name: "alpha", header: ["id"] },
      { name: "beta", header: ["id", "name"] },
    ];
    expect(await backend.ensure(specs)).toEqual(["alpha", "beta"]);
    expect(await backend.ensure(specs)).toEqual([]);
    // A new column joins the header without counting as a new tab.
    expect(await backend.ensure([{ name: "alpha", header: ["id", "extra"] }])).toEqual([]);
    expect((await backend.read(["alpha"])).alpha?.[0]).toEqual(["id", "extra"]);
  });
});

describe("default departments", () => {
  it("are written on the first run", async () => {
    const store = new Store(new MemoryBackend("seed-first"), "seed-first", null);
    const snap = await store.snapshot();
    expect(snap.departments.map((d) => d.name)).toEqual(DEFAULT_DEPARTMENTS.map((d) => d.name));
  });

  it("are written later when the run that created the tabs stopped before writing them", async () => {
    // Google can create the tabs and still answer with an error; the retry then finds them there.
    const backend = new MemoryBackend("seed-halfway");
    await backend.ensure(ALL_SPECS);
    const snap = await new Store(backend, "seed-halfway", null).snapshot(true);
    expect(snap.departments.map((d) => d.name)).toEqual(DEFAULT_DEPARTMENTS.map((d) => d.name));
  });

  it("leave a list an admin already made alone", async () => {
    const backend = new MemoryBackend("seed-existing");
    await backend.ensure(ALL_SPECS);
    const own = { id: "humas", name: "Humas", aliases: [], active: true, sort: 1 };
    await backend.write([{ type: "append", tab: DEPARTMENTS.name, rows: [encodeRow(DEPARTMENTS, headerOf(DEPARTMENTS), own)] }]);
    const snap = await new Store(backend, "seed-existing", null).snapshot(true);
    expect(snap.departments.map((d) => d.name)).toEqual(["Humas"]);
  });

  it("show once when two first runs both wrote them", async () => {
    const backend = new MemoryBackend("seed-twice");
    await backend.ensure(ALL_SPECS);
    const rows = DEFAULT_DEPARTMENTS.map((d, i) =>
      encodeRow(DEPARTMENTS, headerOf(DEPARTMENTS), { id: d.id, name: d.name, aliases: d.aliases, active: true, sort: i + 1 }),
    );
    await backend.write([{ type: "append", tab: DEPARTMENTS.name, rows: [...rows, ...rows] }]);
    const snap = await new Store(backend, "seed-twice", null).snapshot(true);
    expect(snap.departments.map((d) => d.name)).toEqual(DEFAULT_DEPARTMENTS.map((d) => d.name));
  });

  it("stay deleted once an admin removes them", async () => {
    const backend = new MemoryBackend("seed-cleared");
    await new Store(backend, "seed-cleared", null).replaceDepartments([]);
    // Another isolate checks the schema again against the same data.
    const later = new Store(backend, "seed-cleared-later", null);
    expect((await later.snapshot(true)).departments).toEqual([]);
  });
});

/** Just enough of the Sheets client for SheetsBackend.ensure. */
function fakeSheets(onAddSheet: (titles: string[], existing: Set<string>) => void) {
  const existing = new Set(["Sheet1"]);
  const api = {
    async meta() {
      return { sheets: [...existing].map((title, i) => ({ properties: { sheetId: i, title, gridProperties: { columnCount: 26, rowCount: 200 } } })) };
    },
    async batchGet(_id: string, ranges: string[]) {
      return ranges.map((range) => ({ range, values: [] }));
    },
    async batchUpdate(_id: string, requests: Array<{ addSheet?: { properties: { title: string } } }>) {
      const titles = requests.flatMap((r) => (r.addSheet ? [r.addSheet.properties.title] : []));
      if (titles.length) onAddSheet(titles, existing);
      return { replies: [] };
    },
  };
  return new SheetsBackend(api as unknown as SheetsApi, FAKE_SHEET_ID);
}

describe("SheetsBackend.ensure", () => {
  it("carries on when another request created the tabs first", async () => {
    const backend = fakeSheets((titles, existing) => {
      // The other request won: the tabs exist, and this batch fails as a whole.
      titles.forEach((t) => existing.add(t));
      throw new Error('A sheet with the name "users" already exists.');
    });
    await expect(backend.ensure([{ name: "users", header: ["id"] }])).resolves.toEqual([]);
  });

  it("still fails when the tabs were not created", async () => {
    const backend = fakeSheets(() => {
      throw new Error("The caller does not have permission");
    });
    await expect(backend.ensure([{ name: "users", header: ["id"] }])).rejects.toThrow("permission");
  });
});

describe("configuration", () => {
  it("accepts the whole spreadsheet link as SHEET_ID", async () => {
    const env = {
      SHEET_ID: `https://docs.google.com/spreadsheets/d/${FAKE_SHEET_ID}/edit#gid=0`,
      GOOGLE_SERVICE_ACCOUNT: FAKE_SA,
      SESSION_SECRET: "store-test-secret-".padEnd(40, "x"),
    };
    const store = await getStore(env, "https://dcmworkspace.pages.dev/api/health");
    expect(store.kind).toBe("sheets");
    expect((store.backend as SheetsBackend).spreadsheetId).toBe(FAKE_SHEET_ID);
  });

  it("reads the service account e-mail, or nothing", () => {
    expect(serviceAccountEmail(FAKE_SA)).toBe("sheets-bot@test-project.iam.gserviceaccount.com");
    expect(serviceAccountEmail(undefined)).toBe("");
    expect(serviceAccountEmail("{not json")).toBe("");
  });
});
