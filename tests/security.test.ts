// The attacks from the security review, replayed against the real app on its in-memory store.
// Each test names what an attacker tried; the assertion is what the app must answer.
import { describe, expect, it, vi } from "vitest";
import { app } from "../server/app";
import { getStore } from "../server/store";
import { addDays, todayWIB } from "../shared/dates";

const env = { SESSION_SECRET: "security-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1" };
const LOCAL = "http://localhost:8788/api";
const DOC = "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

let ipSeq = 0;
/** A fresh client address per call site, so one test's limits don't trip the next. */
const nextIp = () => `10.20.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

class Client {
  cookie = "";
  ip = nextIp();

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: Json }> {
    const res = await app.fetch(
      new Request(LOCAL + path, {
        method,
        headers: {
          origin: "http://localhost:8788",
          "cf-connecting-ip": this.ip,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookie ? { cookie: this.cookie } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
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

  signup(name: string, department: string, password = "rahasia-123") {
    return this.call("POST", "/auth/signup", { name, department, password });
  }

  /** Another device holding a copy of this cookie. */
  copy(): Client {
    const other = new Client();
    other.cookie = this.cookie;
    return other;
  }
}

const brief = (extra: Record<string, unknown> = {}) => ({
  kind: "content",
  service: "design",
  format: "ig_single",
  title: "Rencana rahasia divisi",
  program: "",
  department: "Risdik",
  publishDate: addDays(todayWIB(), 40),
  publishEnd: "",
  publishTime: "",
  scheduleNote: "",
  slidesCount: 1,
  briefUrl: DOC,
  briefText: "",
  slides: [],
  caption: "",
  assetsUrl: "",
  references: [],
  notes: "",
  acknowledge: true,
  ...extra,
});

const admin = new Client();
const risdik = new Client();
let risdikRequest = "";

describe("setup", () => {
  it("has an admin and an approved Risdik PJ with a request", async () => {
    expect((await admin.login("admin@dcm.test", "admin", "Admin Keamanan")).status).toBe(200);
    expect((await admin.call("PATCH", "/me", { name: "Admin Keamanan", department: "DCM", phone: "" })).status).toBe(200);
    expect((await risdik.login("risdik@dcm.test", undefined, "PJ Risdik Uji")).status).toBe(200);
    expect((await risdik.call("PATCH", "/me", { name: "PJ Risdik Uji", department: "Risdik", phone: "" })).status).toBe(200);
    const res = await risdik.call("POST", "/requests", brief());
    expect(res.status).toBe(201);
    risdikRequest = res.data.item.id;
  });
});

describe("new accounts wait for approval", () => {
  const stranger = new Client();

  it("signs a stranger up as pending", async () => {
    const res = await stranger.signup("Orang Asing Uji", "Risdik");
    expect(res.status).toBe(201);
    expect(res.data.me.status).toBe("pending");
    expect(res.data.me.role).toBe("requester");
  });

  it("keeps the division's requests, the calendar and the WhatsApp group from a pending account", async () => {
    await admin.call("PUT", "/settings", { org: { name: "Uji", cabinet: "X", waGroupUrl: "https://chat.whatsapp.com/AbCdEf", sheetUrl: DOC } });
    expect((await stranger.call("GET", `/requests/${risdikRequest}`)).status).toBe(404);
    expect((await stranger.call("GET", "/requests?scope=department")).data.items).toEqual([]);
    const cal = await stranger.call("GET", `/calendar?from=${todayWIB()}&to=${addDays(todayWIB(), 60)}`);
    expect(cal.data.items.find((i: Json) => i.id === risdikRequest)).toBeUndefined();
    const boot = await stranger.call("GET", "/bootstrap");
    expect(boot.data.settings.org.waGroupUrl).toBe("");
    expect(boot.data.settings.org.sheetUrl).toBe("");
  });

  it("still lets a pending account send and follow its own request", async () => {
    const res = await stranger.call("POST", "/requests", brief({ title: "Request orang baru" }));
    expect(res.status).toBe(201);
    expect((await stranger.call("GET", `/requests/${res.data.item.id}`)).status).toBe(200);
  });

  it("counts pending accounts for admins, and approval opens the division", async () => {
    const boot = await admin.call("GET", "/bootstrap");
    expect(boot.data.pendingUsers).toBeGreaterThanOrEqual(1);
    const me = (await stranger.call("GET", "/bootstrap")).data.me;
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, status: "active" })).status).toBe(200);
    expect((await stranger.call("GET", `/requests/${risdikRequest}`)).status).toBe(200);
    expect((await stranger.call("GET", "/bootstrap")).data.settings.org.waGroupUrl).toContain("whatsapp");
  });
});

describe("divisions and names", () => {
  it("refuses a PJ who switches division to read another one", async () => {
    const hopper = new Client();
    await hopper.login("hopper@dcm.test", undefined, "PJ Ekraf Uji");
    expect((await hopper.call("PATCH", "/me", { name: "PJ Ekraf Uji", department: "Ekraf", phone: "" })).status).toBe(200);
    const res = await hopper.call("PATCH", "/me", { name: "PJ Ekraf Uji", department: "Risdik", phone: "" });
    expect(res.status).toBe(403);
    expect(res.data.fields.department).toBeTruthy();
    expect((await hopper.call("GET", `/requests/${risdikRequest}`)).status).toBe(404);
    // An admin can still move them.
    const me = (await hopper.call("GET", "/bootstrap")).data.me;
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, department: "Risdik" })).status).toBe(200);
    expect((await hopper.call("GET", `/requests/${risdikRequest}`)).status).toBe(200);
  });

  it("refuses a rename to someone else's name", async () => {
    const copycat = new Client();
    await copycat.login("copycat@dcm.test", undefined, "Peniru Uji");
    await copycat.call("PATCH", "/me", { name: "Peniru Uji", department: "Ekraf", phone: "" });
    const res = await copycat.call("PATCH", "/me", { name: "admin keamanan", department: "Ekraf", phone: "" });
    expect(res.status).toBe(409);
    expect(res.data.fields.name).toBeTruthy();
  });

  it("ignores role and status in a profile update", async () => {
    const res = await risdik.call("PATCH", "/me", { name: "PJ Risdik Uji", department: "Risdik", phone: "", role: "admin", status: "active" });
    expect(res.data.me.role).toBe("requester");
  });
});

describe("sessions end when they should", () => {
  it("ends a copied cookie at logout", async () => {
    const pj = new Client();
    await pj.signup("Pemilik Sesi Uji", "Ekraf");
    const stolen = pj.copy();
    expect((await stolen.call("GET", "/bootstrap")).status).toBe(200);
    expect((await pj.call("POST", "/auth/logout", {})).status).toBe(200);
    expect((await stolen.call("GET", "/bootstrap")).status).toBe(401);
  });

  it("signs other devices out on a password change and keeps this one in", async () => {
    const pj = new Client();
    await pj.signup("Ganti Sandi Uji", "Ekraf");
    const other = pj.copy();
    expect((await pj.call("POST", "/me/password", { current: "rahasia-123", next: "baru-rahasia-456" })).status).toBe(200);
    expect((await pj.call("GET", "/bootstrap")).status).toBe(200);
    expect((await other.call("GET", "/bootstrap")).status).toBe(401);
  });

  it("signs everyone out when an admin sets a temporary password", async () => {
    const pj = new Client();
    const me = (await pj.signup("Lupa Sandi Uji", "Ekraf")).data.me;
    expect((await admin.call("POST", `/users/${me.id}/password`, {})).status).toBe(200);
    expect((await pj.call("GET", "/bootstrap")).status).toBe(401);
  });

  it("keeps a blocked account's old sessions dead after unblocking", async () => {
    const pj = new Client();
    await pj.signup("Diblokir Uji", "Ekraf");
    const stolen = pj.copy();
    let me = (await admin.call("GET", "/users")).data.items.find((u: Json) => u.name === "Diblokir Uji");
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, status: "blocked" })).status).toBe(200);
    expect((await stolen.call("GET", "/bootstrap")).status).toBe(403);
    me = (await admin.call("GET", "/users")).data.items.find((u: Json) => u.name === "Diblokir Uji");
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, status: "active" })).status).toBe(200);
    expect((await stolen.call("GET", "/bootstrap")).status).toBe(401);
  });

  it("refuses a cookie whose account id was swapped", async () => {
    const [payload, sig] = risdik.cookie.replace("dcm_session=", "").split(".");
    const data = JSON.parse(Buffer.from(payload!, "base64url").toString());
    const forged = new Client();
    forged.cookie = `dcm_session=${Buffer.from(JSON.stringify({ ...data, uid: "someone-else" })).toString("base64url")}.${sig}`;
    expect((await forged.call("GET", "/bootstrap")).status).toBe(401);
  });
});

describe("guessing and flooding", () => {
  it("throttles one account guessed from many addresses", async () => {
    await new Client().signup("Target Tebak Uji", "Ekraf");
    const codes: number[] = [];
    for (let i = 0; i < 24; i++) codes.push((await new Client().call("POST", "/auth/password", { name: "Target Tebak Uji", password: `salah-${i}` })).status);
    expect(codes.slice(0, 20).every((s) => s === 401)).toBe(true);
    expect(codes.slice(20).every((s) => s === 429)).toBe(true);
  });

  it("throttles one address spraying made-up names, without a sheet read per guess", async () => {
    const sprayer = new Client();
    const store = await getStore(env, LOCAL);
    const reads = vi.spyOn(store.backend, "read");
    const codes: number[] = [];
    for (let i = 0; i < 34; i++) codes.push((await sprayer.call("POST", "/auth/password", { name: `Nama Acak ${i}`, password: "x" })).status);
    expect(codes.filter((s) => s === 429).length).toBeGreaterThanOrEqual(4);
    expect(reads.mock.calls.length).toBeLessThan(5);
    reads.mockRestore();
  });

  it("counts sign-up attempts on taken names too", async () => {
    const prober = new Client();
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) codes.push((await prober.signup("PJ Risdik Uji", "Risdik")).status);
    expect(codes.slice(0, 20).every((s) => s === 409)).toBe(true);
    expect(codes.slice(20).every((s) => s === 429)).toBe(true);
  });

  it("caps how many changes one account makes in a burst", async () => {
    const spammer = new Client();
    await spammer.login("spammer@dcm.test", undefined, "Spammer Uji");
    await spammer.call("PATCH", "/me", { name: "Spammer Uji", department: "Ekraf", phone: "" });
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await spammer.call("PATCH", "/me", { name: "Spammer Uji", department: "Ekraf", phone: "" })).status;
    expect(last).toBe(429);
  });
});

describe("request bodies", () => {
  it("refuses text/plain dressed up with an application/json parameter", async () => {
    const res = await risdik.call("POST", "/requests/x/comments", { message: "halo" }, { "content-type": "text/plain;x=application/json" });
    expect(res.status).toBe(415);
  });

  it("refuses an oversized body before parsing it", async () => {
    const res = await new Client().call("POST", "/auth/password", `{"name":"${"A".repeat(300 * 1024)}","password":"x"}`);
    expect(res.status).toBe(413);
  });

  it("answers 400, not 500, to a JSON null", async () => {
    expect((await new Client().call("POST", "/auth/dev", "null")).status).toBe(400);
    expect((await admin.call("PUT", "/settings", "null")).status).toBe(400);
    expect((await admin.call("POST", "/import/sheet", "null")).status).toBe(400);
  });

  it("sends hardening headers with API answers, errors included", async () => {
    const res = await app.fetch(new Request(`${LOCAL}/bootstrap`), env);
    expect(res.status).toBe(401);
    expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
