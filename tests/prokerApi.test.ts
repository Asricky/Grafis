// Tracker Proker through the real Hono app on the in-memory store: who may reach it (active DCM
// admins only, for reads too), the task lifecycle, and that no tracker data leaks into the
// routes requesters use (calendar, bootstrap, requests).
import { describe, expect, it } from "vitest";
import { app } from "../server/app";
import { MemoryBackend } from "../server/store/backends";
import { Store } from "../server/store/store";
import { addDays, todayWIB } from "../shared/dates";
import type { ProkerTask } from "../shared/proker";

const env = { SESSION_SECRET: "proker-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1" };
const BASE = "http://localhost:8788/api";
const MARK = "Task rahasia tracker uji";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

class Client {
  cookie = "";
  async call(method: string, path: string, body?: unknown): Promise<{ status: number; data: Json; text: string }> {
    const res = await app.fetch(
      new Request(BASE + path, {
        method,
        headers: {
          origin: "http://localhost:8788",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookie ? { cookie: this.cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
    if (token !== undefined) this.cookie = token ? `dcm_session=${token}` : "";
    const text = await res.text();
    let data: Json = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* empty */
    }
    return { status: res.status, data, text };
  }
  login(email: string, role?: "admin", name?: string) {
    return this.call("POST", "/auth/dev", { email, role, name });
  }
}

const admin = new Client();
const admin2 = new Client();
const requester = new Client();
const today = todayWIB();
let adminId = "";
let admin2Id = "";
let requesterId = "";
let taskId = "";
let version = 0;

const ROUTES: Array<[string, string, unknown?]> = [
  ["GET", "/proker-tracker/tasks"],
  ["GET", "/proker-tracker/tasks?archived=1"],
  ["GET", "/proker-tracker/summary"],
  ["GET", "/proker-tracker/catalog"],
  ["GET", "/proker-tracker/drive"],
  ["GET", "/proker-tracker/tasks/guessed-id/history"],
  ["POST", "/proker-tracker/tasks", { title: "x", categoryId: "cat-inti", pic1Id: "x", status: "todo" }],
  ["PATCH", "/proker-tracker/tasks/guessed-id", { version: 1, title: "x" }],
  ["POST", "/proker-tracker/tasks/guessed-id/archive", { version: 1 }],
  ["POST", "/proker-tracker/tasks/guessed-id/restore", { version: 1 }],
  ["PUT", "/proker-tracker/categories", [{ label: "Inti" }]],
  ["PUT", "/proker-tracker/members/guessed-id", { division: "creative" }],
  ["PUT", "/proker-tracker/drive", []],
  ["POST", "/proker-tracker/import", { tasks: [], drive: [] }],
  ["GET", "/proker-tracker"],
  ["GET", "/proker-tracker/unknown"],
];

describe("setup", () => {
  it("signs in two admins and a PJ", async () => {
    adminId = (await admin.login("tracker-admin@dcm.test", "admin", "Admin Tracker")).data.me.id;
    admin2Id = (await admin2.login("tracker-admin2@dcm.test", "admin", "Admin Kedua")).data.me.id;
    requesterId = (await requester.login("tracker-pj@dcm.test", undefined, "PJ Tracker")).data.me.id;
    expect(adminId && admin2Id && requesterId).toBeTruthy();
  });
});

describe("access", () => {
  it("answers 401 without a session, on every route", async () => {
    for (const [method, path, body] of ROUTES) {
      const res = await new Client().call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(res.text).not.toMatch(/items|categories|people/);
    }
  });

  it("answers 403 with no data to an active PJ, on every route", async () => {
    for (const [method, path, body] of ROUTES) {
      const res = await requester.call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(Object.keys(res.data)).toEqual(["error", "code"]);
    }
  });

  it("refuses an account waiting for approval", async () => {
    const pending = new Client();
    const signup = await pending.call("POST", "/auth/signup", { name: "PJ Menunggu", department: "Ekraf", password: "kata-sandi-uji" });
    expect(signup.status).toBe(201);
    const res = await pending.call("GET", "/proker-tracker/tasks");
    expect(res.status).toBe(403);
    expect(res.data.code).toBe("pending_approval");
  });
});

describe("tasks", () => {
  it("starts with the workbook's categories and the active admins as PICs", async () => {
    const res = await admin.call("GET", "/proker-tracker/catalog");
    expect(res.status).toBe(200);
    expect(res.data.categories.map((c: Json) => c.label)).toEqual(["Inti", "Entre", "Risdik", "Dewas", "Eksternal", "Internal"]);
    const ids = res.data.people.map((p: Json) => p.id);
    expect(ids).toEqual(expect.arrayContaining([adminId, admin2Id]));
    expect(ids).not.toContain(requesterId);
    // Names only: no e-mail, no phone.
    expect(res.text).not.toMatch(/@dcm\.test/);
    expect(Object.keys(res.data.people[0]).sort()).toEqual(["assignable", "division", "id", "name"]);
  });

  it("starts empty: nothing is seeded from the workbook's example", async () => {
    const res = await admin.call("GET", "/proker-tracker/tasks");
    expect(res.data.items).toEqual([]);
    const sum = await admin.call("GET", "/proker-tracker/summary");
    expect(sum.data.totals).toMatchObject({ total: 0, progress: 0 });
  });

  it("refuses a PJ as PIC, a duplicate PIC and an unknown proker", async () => {
    const base = { title: MARK, categoryId: "cat-inti", status: "todo" };
    const pj = await admin.call("POST", "/proker-tracker/tasks", { ...base, pic1Id: requesterId });
    expect(pj.status).toBe(400);
    expect(pj.data.fields.pic1Id).toBeTruthy();
    const dup = await admin.call("POST", "/proker-tracker/tasks", { ...base, pic1Id: adminId, pic2Id: adminId });
    expect(dup.status).toBe(400);
    const cat = await admin.call("POST", "/proker-tracker/tasks", { ...base, pic1Id: adminId, categoryId: "nope" });
    expect(cat.status).toBe(400);
    expect(cat.data.fields.categoryId).toBeTruthy();
    const bad = await admin.call("POST", "/proker-tracker/tasks", { ...base, pic1Id: adminId, evidenceUrl: "javascript:alert(1)" });
    expect(bad.status).toBe(400);
  });

  it("creates a task with two PICs", async () => {
    const res = await admin.call("POST", "/proker-tracker/tasks", {
      title: MARK,
      categoryId: "cat-inti",
      pic1Id: adminId,
      pic2Id: admin2Id,
      startDate: today,
      deadline: addDays(today, 7),
      status: "todo",
      notes: "=HYPERLINK(\"https://evil.example\")",
    });
    expect(res.status).toBe(201);
    expect(res.data.item).toMatchObject({ status: "todo", completedDate: "", version: 1, createdBy: adminId });
    // Stored as text, as typed: the Sheets backend writes strings with stringValue, never as a formula.
    expect(res.data.item.notes).toBe("=HYPERLINK(\"https://evil.example\")");
    taskId = res.data.item.id;
    version = res.data.item.version;
  });

  it("moves through every status; Done fills the date, reopening clears it", async () => {
    for (const status of ["in_progress", "revisi"]) {
      const r = await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, status });
      expect(r.status).toBe(200);
      expect(r.data.item.status).toBe(status);
      version = r.data.item.version;
    }
    const done = await admin2.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, status: "done", evidenceUrl: "https://drive.google.com/file/d/abc" });
    expect(done.data.item).toMatchObject({ status: "done", completedDate: today, updatedBy: admin2Id, evidenceUrl: "https://drive.google.com/file/d/abc" });
    version = done.data.item.version;
    const reopen = await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, status: "todo", evidenceUrl: "" });
    expect(reopen.data.item).toMatchObject({ status: "todo", completedDate: "", evidenceUrl: "" });
    version = reopen.data.item.version;
  });

  it("keeps fields an edit leaves out", async () => {
    const r = await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, title: MARK + " (edit)" });
    expect(r.data.item).toMatchObject({ pic2Id: admin2Id, deadline: addDays(today, 7) });
    version = r.data.item.version;
  });

  it("refuses a stale version and an edit that breaks the dates", async () => {
    expect((await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version: version - 1, title: "lama" })).status).toBe(409);
    const r = await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, deadline: addDays(today, -1) });
    expect(r.status).toBe(400);
    expect(r.data.fields.deadline).toBeTruthy();
  });

  it("logs who changed what", async () => {
    const r = await admin.call("GET", `/proker-tracker/tasks/${taskId}/history`);
    const types = r.data.items.map((h: Json) => h.type);
    expect(types).toContain("created");
    expect(types.filter((t: string) => t === "status").length).toBe(4);
    const toDone = r.data.items.find((h: Json) => h.changes?.status?.[1] === "done");
    expect(toDone).toMatchObject({ actorId: admin2Id, actorName: "Admin Kedua" });
    // The reopened task's earlier completion date stays in its history.
    const reopened = r.data.items.find((h: Json) => h.changes?.status?.[0] === "done");
    expect(reopened.changes.completedDate).toEqual([today, ""]);
  });

  it("counts the summary by PIC 1's DCM division only", async () => {
    expect((await admin.call("PUT", `/proker-tracker/members/${adminId}`, { division: "creative" })).status).toBe(200);
    expect((await admin.call("PUT", `/proker-tracker/members/${admin2Id}`, { division: "social_media" })).status).toBe(200);
    expect((await admin.call("PUT", `/proker-tracker/members/${requesterId}`, { division: "cdm" })).status).toBe(404);
    const s = (await admin.call("GET", "/proker-tracker/summary")).data;
    expect(s.totals.total).toBe(1);
    const byKey = Object.fromEntries(s.byDivision.map((r: Json) => [r.key, r.total]));
    expect(byKey).toMatchObject({ creative: 1, social_media: 0 });
  });

  it("archives and restores instead of deleting", async () => {
    const a = await admin.call("POST", `/proker-tracker/tasks/${taskId}/archive`, { version });
    expect(a.status).toBe(200);
    version = a.data.item.version;
    expect((await admin.call("GET", "/proker-tracker/tasks")).data.items).toEqual([]);
    expect((await admin.call("GET", "/proker-tracker/tasks?archived=1")).data.items.map((t: Json) => t.id)).toEqual([taskId]);
    expect((await admin.call("GET", "/proker-tracker/summary")).data.totals.total).toBe(0);
    expect((await admin.call("PATCH", `/proker-tracker/tasks/${taskId}`, { version, title: "x" })).status).toBe(409);
    const r = await admin.call("POST", `/proker-tracker/tasks/${taskId}/restore`, { version });
    expect(r.status).toBe(200);
    version = r.data.item.version;
    expect((await admin.call("GET", "/proker-tracker/tasks")).data.items.map((t: Json) => t.id)).toEqual([taskId]);
  });

  it("keeps a category that tasks use", async () => {
    const cats = (await admin.call("GET", "/proker-tracker/catalog")).data.categories;
    const res = await admin.call("PUT", "/proker-tracker/categories", cats.filter((c: Json) => c.id !== "cat-inti"));
    expect(res.status).toBe(409);
    const off = await admin.call("PUT", "/proker-tracker/categories", cats.map((c: Json) => ({ ...c, active: c.id !== "cat-dewas" })));
    expect(off.status).toBe(200);
    expect(off.data.items.find((c: Json) => c.id === "cat-dewas").active).toBe(false);
  });
});

describe("import", () => {
  const row = { importKey: "wb-test-0001", title: "Impor uji", categoryLabel: "Entre", pic1Id: "", status: "in_progress" };
  it("adds rows once, however often it runs", async () => {
    const first = await admin.call("POST", "/proker-tracker/import", { tasks: [{ ...row, pic1Id: adminId }], drive: [{ group: "utama", label: "Folder Utama Uji", url: "https://drive.google.com/drive/folders/x" }] });
    expect(first.data).toEqual({ created: 1, skipped: 0, drive: 1 });
    const again = await admin.call("POST", "/proker-tracker/import", { tasks: [{ ...row, pic1Id: adminId }], drive: [{ group: "utama", label: "Folder Utama Uji" }] });
    expect(again.data).toEqual({ created: 0, skipped: 1, drive: 0 });
    expect((await admin.call("GET", "/proker-tracker/drive")).data.items.map((d: Json) => d.label)).toEqual(["Folder Utama Uji"]);
  });
  it("skips a row whose PIC is not a DCM admin", async () => {
    const r = await admin.call("POST", "/proker-tracker/import", { tasks: [{ ...row, importKey: "wb-test-0002", pic1Id: requesterId }] });
    expect(r.data).toMatchObject({ created: 0, skipped: 1 });
  });
  it("refuses unsafe Drive links", async () => {
    expect((await admin.call("PUT", "/proker-tracker/drive", [{ group: "umum", label: "X", url: "javascript:alert(1)" }])).status).toBe(400);
  });
});

describe("edge cases", () => {
  const input = () => ({ title: "Task uji", categoryId: "cat-entre", pic1Id: adminId, status: "todo" });

  it("checks PIC order on the stored task, not on the fields an edit sends", async () => {
    const third = (await new Client().login("tracker-admin3@dcm.test", "admin", "Admin Ketiga")).data.me.id;
    const t = (await admin.call("POST", "/proker-tracker/tasks", { ...input(), pic2Id: admin2Id })).data.item;
    const ok = await admin.call("PATCH", `/proker-tracker/tasks/${t.id}`, { version: t.version, pic3Id: third });
    expect(ok.data.item).toMatchObject({ pic2Id: admin2Id, pic3Id: third });
    const gap = await admin.call("PATCH", `/proker-tracker/tasks/${t.id}`, { version: ok.data.item.version, pic2Id: "" });
    expect(gap.status).toBe(400);
  });

  it("writes nothing when an edit changes nothing", async () => {
    const t = (await admin.call("POST", "/proker-tracker/tasks", input())).data.item;
    const r = await admin.call("PATCH", `/proker-tracker/tasks/${t.id}`, { version: t.version, title: t.title });
    expect(r.status).toBe(200);
    expect(r.data.item).toEqual(t);
  });

  it("refuses a completion date after today", async () => {
    const r = await admin.call("POST", "/proker-tracker/tasks", { ...input(), status: "done", completedDate: addDays(today, 1) });
    expect(r.status).toBe(400);
    expect(r.data.fields.completedDate).toBeTruthy();
  });

  it("gives a repeated category id its own", async () => {
    const cats = (await admin.call("GET", "/proker-tracker/catalog")).data.categories;
    const r = await admin.call("PUT", "/proker-tracker/categories", [...cats, { id: cats[0].id, label: "Kembar" }]);
    expect(r.status).toBe(200);
    expect(new Set(r.data.items.map((c: Json) => c.id)).size).toBe(cats.length + 1);
  });

  it("takes a full 500-row import, past the 256 KB form limit", async () => {
    const tasks = Array.from({ length: 500 }, (_, i) => ({ importKey: `wb-large-${i}`, title: `Task ${i}`, categoryLabel: "Entre", pic1Id: adminId, status: "todo", notes: "catatan ".repeat(80) }));
    expect(JSON.stringify(tasks).length).toBeGreaterThan(256 * 1024);
    expect((await admin.call("POST", "/proker-tracker/import", { tasks })).data).toMatchObject({ created: 500, skipped: 0 });
  });

  it("keeps a column someone added to the sheet by hand", async () => {
    const backend = new MemoryBackend("proker-extra-column");
    const store = new Store(backend, "proker-extra-column");
    const task: ProkerTask = { id: "t1", categoryId: "c", title: "x", pic1Id: "u", pic2Id: "", pic3Id: "", startDate: "", deadline: "", completedDate: "", status: "todo", evidenceUrl: "", notes: "", importKey: "", createdAt: "", createdBy: "", updatedAt: "", updatedBy: "", archivedAt: "", version: 1 };
    await store.createProkerTasks(() => ({ tasks: [task], history: [] }));
    const rows = (await backend.read(["proker_tasks"])).proker_tasks!;
    rows[0]!.push("catatan_manual");
    rows[1]!.push("tetap ada");
    await backend.write([{ type: "replace", tab: "proker_tasks", rows }]);
    await store.updateProkerTask("t1", 1, (cur) => ({ next: { ...cur, title: "y" } }));
    expect((await backend.read(["proker_tasks"])).proker_tasks![1]!.at(-1)).toBe("tetap ada");
  });
});

describe("the queue in the tracker", () => {
  it("shows a request as a read-only task that follows it", async () => {
    const made = await admin.call("POST", "/requests", {
      kind: "content",
      service: "design",
      format: "ig_feed",
      title: "Request antrean uji",
      program: "",
      department: "Ekraf",
      publishDate: addDays(today, 40),
      publishEnd: "",
      publishTime: "",
      scheduleNote: "",
      slidesCount: 3,
      briefUrl: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp",
      briefText: "",
      slides: [],
      caption: "",
      assetsUrl: "",
      references: [],
      notes: "",
    });
    expect(made.status).toBe(201);
    const id = made.data.item.id;
    const tasks: ProkerTask[] = (await admin.call("GET", "/proker-tracker/tasks")).data.items;
    const mirrored = tasks.find((t) => t.requestId === id);
    expect(mirrored).toMatchObject({ id: `req-${id}`, title: "Request antrean uji", status: "todo", deadline: addDays(today, 40), categoryId: "cat-entre" });
    // It changes on the request's page only, and never lands in the archive.
    expect((await admin.call("PATCH", `/proker-tracker/tasks/req-${id}`, { version: 1, status: "done" })).status).toBe(404);
    expect((await admin.call("POST", `/proker-tracker/tasks/req-${id}/archive`, { version: 1 })).status).toBe(404);
    expect((await admin.call("GET", "/proker-tracker/tasks?archived=1")).data.items.some((t: ProkerTask) => t.requestId)).toBe(false);
    const sum = (await admin.call("GET", "/proker-tracker/summary")).data;
    expect(sum.byProgram.find((r: Json) => r.key === "cat-entre").total).toBeGreaterThanOrEqual(1);
    // Cancelled, it leaves the tracker.
    const cur = (await admin.call("GET", `/requests/${id}`)).data.item;
    expect((await admin.call("POST", `/requests/${id}/actions`, { action: "cancel", version: cur.version, note: "Batal uji" })).status).toBe(200);
    const after: ProkerTask[] = (await admin.call("GET", "/proker-tracker/tasks")).data.items;
    expect(after.some((t) => t.requestId === id)).toBe(false);
  });
});

describe("isolation from the request side", () => {
  it("keeps tracker tasks out of the calendar, bootstrap and requests, for admins and PJ alike", async () => {
    for (const client of [admin, requester]) {
      for (const path of ["/calendar", "/bootstrap", "/requests?scope=all", "/activity"]) {
        const res = await client.call("GET", path);
        expect(res.text, path).not.toContain(MARK);
        expect(res.text, path).not.toContain("Impor uji");
        expect(res.text, path).not.toMatch(/proker_tasks|pic1Id/);
      }
    }
  });

  it("drops access as soon as an admin is demoted", async () => {
    const users = (await admin.call("GET", "/users")).data.items;
    const target = users.find((u: Json) => u.id === admin2Id);
    expect((await admin.call("PATCH", `/users/${admin2Id}`, { version: target.version, role: "requester" })).status).toBe(200);
    const res = await admin2.call("GET", "/proker-tracker/tasks");
    expect(res.status).toBe(403);
    // Their name stays on the task they worked on, but they can't be picked again.
    const people = (await admin.call("GET", "/proker-tracker/catalog")).data.people;
    expect(people.find((p: Json) => p.id === admin2Id)).toMatchObject({ assignable: false });
  });

  it("drops access for a blocked account", async () => {
    const users = (await admin.call("GET", "/users")).data.items;
    const target = users.find((u: Json) => u.id === admin2Id);
    expect((await admin.call("PATCH", `/users/${admin2Id}`, { version: target.version, status: "blocked" })).status).toBe(200);
    const res = await admin2.call("GET", "/proker-tracker/summary");
    expect([401, 403]).toContain(res.status);
    expect(res.text).not.toContain("totals");
  });
});
