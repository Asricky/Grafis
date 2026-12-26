// Drives the real Hono app through app.fetch. With no Google credentials and DEV_LOGIN=1 on
// localhost, the API runs on its in-memory store, so this covers routing, auth, CSRF, the policy
// gate and the request lifecycle without touching Google.
import { describe, expect, it } from "vitest";
import { app } from "../server/app";
import { addDays, todayWIB } from "../shared/dates";

const env = { SESSION_SECRET: "api-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1" };
const LOCAL = "http://localhost:8788/api";
const PROD = "https://dcmworkspace.pages.dev/api";
const DOC = "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp";
const RESULT = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

class Client {
  cookie = "";
  constructor(private base = LOCAL) {}

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: Json }> {
    const res = await app.fetch(
      new Request(this.base + path, {
        method,
        headers: {
          origin: new URL(this.base).origin,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookie ? { cookie: this.cookie } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
    if (token !== undefined) this.cookie = token ? `dcm_session=${token}` : "";
    return { status: res.status, data: await res.json().catch(() => null) };
  }

  login(email: string, role?: "admin", name?: string) {
    return this.call("POST", "/auth/dev", { email, role, name });
  }
}

const today = todayWIB();
const brief = (extra: Record<string, unknown> = {}) => ({
  kind: "content",
  service: "design",
  format: "ig_feed",
  title: "Rekap kegiatan uji",
  program: "",
  department: "Ekraf",
  publishDate: addDays(today, 40),
  publishEnd: "",
  publishTime: "",
  scheduleNote: "",
  slidesCount: 3,
  briefUrl: DOC,
  briefText: "",
  slides: [],
  caption: "",
  assetsUrl: "",
  references: [],
  notes: "",
  ...extra,
});

const admin = new Client();
const requester = new Client();
const outsider = new Client();

describe("guards", () => {
  it("answers 503 in production when no database is configured", async () => {
    const res = await new Client(PROD).call("GET", "/health");
    expect(res.status).toBe(503);
    expect(res.data.code).toBe("store_missing");
  });

  it("hides the dev login outside localhost", async () => {
    expect((await new Client(PROD).login("someone@dcm.test")).status).toBe(404);
  });

  it("refuses writes from other sites and non-JSON bodies", async () => {
    expect((await new Client().call("POST", "/auth/logout", {}, { origin: "https://evil.example" })).status).toBe(403);
    expect((await new Client().call("POST", "/auth/logout", {}, { "content-type": "text/plain" })).status).toBe(415);
  });

  it("asks for a sign-in", async () => {
    const res = await new Client().call("GET", "/bootstrap");
    expect(res.status).toBe(401);
    expect(res.data.code).toBe("unauthenticated");
  });
});

describe("request lifecycle", () => {
  let id = "";

  it("signs in an admin and a requester", async () => {
    const a = await admin.login("admin@dcm.test", "admin", "Admin Uji");
    expect(a.status).toBe(200);
    expect(a.data).toMatchObject({ me: { role: "admin" }, needsProfile: false });
    const r = await requester.login("requester@dcm.test");
    expect(r.data).toMatchObject({ me: { role: "requester" }, needsProfile: true });
  });

  it("asks requesters for a profile first", async () => {
    const early = await requester.call("POST", "/requests", brief());
    expect(early.data.code).toBe("needs_profile");
    const bad = await requester.call("PATCH", "/me", { name: "Requester Uji", department: "Ekraf", phone: "12" });
    expect(bad.status).toBe(400);
    expect(bad.data.fields.phone).toBeTruthy();
    const ok = await requester.call("PATCH", "/me", { name: "Requester Uji", department: "Ekraf", phone: "0800 0000 0001" });
    expect(ok.data).toMatchObject({ needsProfile: false, me: { phone: "6280000000001", department: "Ekraf" } });
  });

  it("applies the request rules", async () => {
    const soon = await requester.call("POST", "/requests", brief({ publishDate: addDays(today, 1) }));
    expect(soon.status).toBe(422);
    expect(soon.data.code).toBe("needs_ack");
    expect(soon.data.issues.map((i: Json) => i.rule)).toEqual(["lead"]);

    const tooLong = await requester.call("POST", "/requests", brief({ slidesCount: 9 }));
    expect(tooLong.status).toBe(422);
    expect(tooLong.data.code).toBe("policy_block");

    const acknowledged = await requester.call("POST", "/requests", brief({ publishDate: addDays(today, 1), acknowledge: true }));
    expect(acknowledged.status).toBe(201);
    expect(acknowledged.data.item.code).toMatch(/^DCM-\d{4}-001$/);
  });

  it("runs a request from brief to published", async () => {
    const created = await requester.call("POST", "/requests", brief());
    expect(created.status).toBe(201);
    let item = created.data.item;
    id = item.id;
    expect(item).toMatchObject({ status: "submitted", requesterName: "Requester Uji", department: "Ekraf", code: expect.stringMatching(/-002$/) });

    const act = async (who: Client, action: string, extra: Record<string, unknown> = {}) => {
      const res = await who.call("POST", `/requests/${id}/actions`, { action, version: item.version, ...extra });
      if (res.status === 200) item = res.data.item;
      return res.status;
    };

    expect(await act(requester, "accept")).toBe(403);
    expect(await act(admin, "accept")).toBe(200);
    expect(item).toMatchObject({ status: "in_progress", picName: "Admin Uji" });

    expect(await act(admin, "deliver")).toBe(400);
    expect(await act(admin, "deliver", { resultUrl: RESULT })).toBe(200);
    expect(item.status).toBe("in_review");

    expect(await act(requester, "request_revision", { revisionKind: "design", note: "Ganti warna latar" })).toBe(200);
    expect(item).toMatchObject({ status: "in_progress", designRevisions: 1, copyRevisions: 0 });

    expect(await act(admin, "deliver", { resultUrl: RESULT })).toBe(200);
    expect(await act(requester, "approve")).toBe(200);
    expect(item.status).toBe("ready");

    expect(await act(requester, "publish", { postUrl: "https://www.instagram.com/p/abc123" })).toBe(403);
    expect(await act(admin, "publish", { postUrl: "https://www.instagram.com/p/abc123" })).toBe(200);
    expect(item).toMatchObject({ status: "done", publishedAt: today });

    const detail = await requester.call("GET", `/requests/${id}`);
    expect(detail.data.item.status).toBe("done");
    expect(detail.data.actions).toEqual([]);
    expect(detail.data.activity.length).toBeGreaterThanOrEqual(6);
  });

  it("rejects stale writes", async () => {
    const stale = await admin.call("POST", `/requests/${id}/actions`, { action: "reopen", version: 0 });
    expect(stale.status).toBe(409);
    expect(stale.data.code).toBe("conflict");
  });

  it("keeps requesters to their own requests", async () => {
    await outsider.login("outsider@dcm.test");
    await outsider.call("PATCH", "/me", { name: "Requester Lain", department: "Risdik", phone: "0800 0000 0003" });
    expect((await outsider.call("GET", `/requests/${id}`)).status).toBe(404);
    expect((await outsider.call("GET", "/requests?scope=mine")).data.items).toEqual([]);
    expect((await outsider.call("GET", "/requests?scope=all")).status).toBe(403);
    expect((await outsider.call("GET", "/users")).status).toBe(403);
    expect((await outsider.call("PUT", "/settings", { policy: {} })).status).toBe(403);
  });
});

describe("admin tools", () => {
  const user = async (email: string) => (await admin.call("GET", "/users")).data.items.find((u: Json) => u.email === email);

  it("assigns the department PIC to new requests", async () => {
    const me = await user("admin@dcm.test");
    const saved = await admin.call("PATCH", `/users/${me.id}`, { version: me.version, teamRoles: ["pic", "design"], picDepartments: ["Ekraf"] });
    expect(saved.status).toBe(200);
    const created = await requester.call("POST", "/requests", brief({ title: "Request dengan PIC" }));
    expect(created.data.item.picName).toBe("Admin Uji");
  });

  it("stops admins from locking themselves out", async () => {
    const me = await user("admin@dcm.test");
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, role: "requester" })).status).toBe(400);
  });

  it("blocks accounts", async () => {
    const target = await user("outsider@dcm.test");
    expect((await admin.call("PATCH", `/users/${target.id}`, { version: target.version, status: "blocked" })).status).toBe(200);
    const after = await outsider.call("GET", "/bootstrap");
    expect(after.status).toBe(403);
    expect(after.data.code).toBe("blocked");
  });

  it("saves the policy through normalisation", async () => {
    const res = await admin.call("PUT", "/settings", { policy: { leadWorkdays: 5, leadMode: "block", feedSlideCap: 999 } });
    expect(res.status).toBe(200);
    expect(res.data.settings.policy).toMatchObject({ leadWorkdays: 5, leadMode: "block", feedSlideCap: 30 });
    const blocked = await requester.call("POST", "/requests", brief({ publishDate: addDays(today, 1), acknowledge: true }));
    expect(blocked.data.code).toBe("policy_block");
  });

  it("imports rows once", async () => {
    const row = {
      sourceRef: "cm:test-1",
      kind: "content",
      service: "design",
      format: "ig_feed",
      title: "Arsip konten lama",
      program: "",
      department: "Risdik",
      requesterName: "Anggota A",
      briefUrl: DOC,
      submittedAt: "2025-11-01",
      publishDate: "2025-11-14",
      publishEnd: "",
      scheduleNote: "",
      status: "done",
      designerName: "",
      socialName: "",
      picName: "",
      resultUrl: "",
      postUrl: "",
    };
    expect((await admin.call("POST", "/import/commit", { rows: [row] })).data).toEqual({ created: 1, skipped: 0 });
    expect((await admin.call("POST", "/import/commit", { rows: [row] })).data).toEqual({ created: 0, skipped: 1 });
    const all = await admin.call("GET", "/requests?scope=all");
    expect(all.data.items.filter((r: Json) => r.title === "Arsip konten lama")).toHaveLength(1);
  });
});

describe("name and password accounts", () => {
  const pj = new Client();
  const again = new Client();
  const stranger = new Client();
  const name = "Pj Sandi Uji";

  it("lists active divisions publicly for the sign-up form", async () => {
    const res = await new Client().call("GET", "/config");
    expect(res.data.departments).toContain("Ekraf");
  });

  it("signs up with a name, a division and a password", async () => {
    const bad = await pj.call("POST", "/auth/signup", { name, department: "Bukan Divisi", password: "sandi-uji-123" });
    expect(bad.status).toBe(400);
    expect(bad.data.fields.department).toBeTruthy();
    const short = await pj.call("POST", "/auth/signup", { name, department: "Ekraf", password: "pendek" });
    expect(short.data.fields.password).toBeTruthy();
    const ok = await pj.call("POST", "/auth/signup", { name, department: "Ekraf", password: "sandi-uji-123" });
    expect(ok.status).toBe(201);
    expect(ok.data).toMatchObject({ me: { role: "requester", department: "Ekraf", email: "" }, needsProfile: false });
    expect((await pj.call("GET", "/bootstrap")).status).toBe(200);
  });

  it("keeps names unique", async () => {
    const dup = await stranger.call("POST", "/auth/signup", { name: "  pj  SANDI uji ", department: "Risdik", password: "sandi-lain-456" });
    expect(dup.status).toBe(409);
    expect(dup.data.fields.name).toBeTruthy();
  });

  it("signs in with the name in any case and refuses a wrong password", async () => {
    const wrong = await again.call("POST", "/auth/password", { name, password: "salah-sekali" });
    expect(wrong.status).toBe(401);
    expect(wrong.data.code).toBe("bad_credentials");
    const unknown = await again.call("POST", "/auth/password", { name: "Tidak Ada", password: "sandi-uji-123" });
    expect(unknown.status).toBe(401);
    const ok = await again.call("POST", "/auth/password", { name: "PJ SANDI UJI", password: "sandi-uji-123" });
    expect(ok.status).toBe(200);
    expect(ok.data.me.name).toBe(name);
  });

  it("changes a password only with the old one", async () => {
    expect((await pj.call("GET", "/me/password")).data).toEqual({ hasPassword: true });
    const bad = await pj.call("POST", "/me/password", { current: "salah-sekali", next: "sandi-baru-789" });
    expect(bad.data.fields.current).toBeTruthy();
    expect((await pj.call("POST", "/me/password", { current: "sandi-uji-123", next: "sandi-baru-789" })).status).toBe(200);
    expect((await new Client().call("POST", "/auth/password", { name, password: "sandi-baru-789" })).status).toBe(200);
  });

  it("sends a new Google account to pick its name and division, without a phone number", async () => {
    const google = new Client();
    // The dev login stands in for Google here: same loginUser path, an e-mail and no division.
    const first = await google.login("google.baru@dcm.test", undefined, "Nama Dari Google");
    expect(first.data).toMatchObject({ me: { role: "requester", department: "" }, needsProfile: true });
    const done = await google.call("PATCH", "/me", { name: "Pj Google Uji", department: "Risdik", phone: "" });
    expect(done.data).toMatchObject({ needsProfile: false, me: { name: "Pj Google Uji", department: "Risdik" } });
  });

  it("asks a Google account for a password, then lets it sign in with its name", async () => {
    const google = new Client();
    await google.login("google.sandi@dcm.test", undefined, "Pj Google Sandi");
    await google.call("PATCH", "/me", { name: "Pj Google Sandi", department: "Risdik", phone: "" });
    expect((await google.call("GET", "/bootstrap")).data).toMatchObject({ needsProfile: false, needsPassword: true });
    expect((await google.call("POST", "/me/password", { next: "pendek" })).status).toBe(400);
    expect((await google.call("POST", "/me/password", { next: "sandi-google-123" })).status).toBe(200);
    expect((await google.call("GET", "/bootstrap")).data).toMatchObject({ needsPassword: false });
    expect((await new Client().call("POST", "/auth/password", { name: "pj google sandi", password: "sandi-google-123" })).status).toBe(200);
  });

  it("never asks an account made with a password for another one", async () => {
    expect((await pj.call("GET", "/bootstrap")).data).toMatchObject({ needsPassword: false });
  });

  it("lets only admins set a temporary password", async () => {
    const list = (await admin.call("GET", "/users")).data.items as Json[];
    const target = list.find((u) => u.name === name);
    expect(target.hasPassword).toBe(true);
    expect((await pj.call("POST", `/users/${target.id}/password`, {})).status).toBe(403);
    const reset = await admin.call("POST", `/users/${target.id}/password`, {});
    expect(reset.data.password).toMatch(/^[A-Za-z0-9]{10}$/);
    expect((await new Client().call("POST", "/auth/password", { name, password: "sandi-baru-789" })).status).toBe(401);
    expect((await new Client().call("POST", "/auth/password", { name, password: reset.data.password })).status).toBe(200);
  });
});

describe("number of items", () => {
  it("keeps the number of items a PJ asks for", async () => {
    const pj = new Client();
    const cards = { kind: "non_content", format: "other", title: "ID card panitia", slidesCount: 104, acknowledge: true };
    const part = { copy: "Nama dan foto panitia", notes: "", ref: "", photos: [] };
    await pj.login("jumlah@dcm.test");
    await pj.call("PATCH", "/me", { name: "PJ Jumlah", department: "Ekraf", phone: "" });
    const made = await pj.call("POST", "/requests", brief({ ...cards, slides: [part] }));
    expect([made.status, made.data.item.slidesCount]).toEqual([201, 104]);
    const edited = await pj.call("PATCH", `/requests/${made.data.item.id}`, { version: made.data.item.version, slidesCount: 250, acknowledge: true });
    expect([edited.status, edited.data.item.slidesCount]).toEqual([200, 250]);
    for (const slidesCount of [0, -5, 1.5, 10_001, 6281280000000, "104"]) {
      expect((await pj.call("POST", "/requests", brief({ ...cards, slidesCount }))).status).toBe(400);
    }
    // A feed still counts its written slides, so a smaller number can't dodge the slide limit.
    const feed = await pj.call("POST", "/requests", brief({ slidesCount: 1, slides: Array.from({ length: 9 }, () => part) }));
    expect([feed.status, feed.data.item.slidesCount]).toEqual([201, 9]);
  });
});
