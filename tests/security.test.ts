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

  it("shuts a pending account out of requests, the calendar and activity", async () => {
    await admin.call("PUT", "/settings", { org: { name: "Uji", cabinet: "X", waGroupUrl: "https://chat.whatsapp.com/AbCdEf", sheetUrl: DOC } });
    const tries: Array<[string, string, unknown?]> = [
      ["GET", "/requests?scope=mine"],
      ["GET", "/requests?scope=department"],
      ["GET", `/requests/${risdikRequest}`],
      ["POST", "/requests", brief({ title: "Request orang baru" })],
      ["POST", `/requests/${risdikRequest}/comments`, { message: "Halo" }],
      ["GET", `/calendar?from=${todayWIB()}&to=${addDays(todayWIB(), 60)}`],
      ["GET", "/activity"],
    ];
    for (const [method, path, payload] of tries) {
      const res = await stranger.call(method, path, payload);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.data.code).toBe("pending_approval");
    }
  });

  it("still serves a pending account its session, without the WhatsApp group", async () => {
    const boot = await stranger.call("GET", "/bootstrap");
    expect(boot.status).toBe(200);
    expect(boot.data.me.status).toBe("pending");
    expect(boot.data.settings.org.waGroupUrl).toBe("");
    expect(boot.data.settings.org.sheetUrl).toBe("");
  });

  it("counts pending accounts for admins, and approval opens the division", async () => {
    const boot = await admin.call("GET", "/bootstrap");
    expect(boot.data.pendingUsers).toBeGreaterThanOrEqual(1);
    const me = (await stranger.call("GET", "/bootstrap")).data.me;
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, status: "active" })).status).toBe(200);
    expect((await stranger.call("GET", `/requests/${risdikRequest}`)).status).toBe(200);
    expect((await stranger.call("GET", "/bootstrap")).data.settings.org.waGroupUrl).toContain("whatsapp");
    expect((await stranger.call("POST", "/requests", brief({ title: "Request orang baru" }))).status).toBe(201);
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
    const res = await forged.call("GET", "/bootstrap");
    expect(res.status).toBe(401);
    // A forged id never reaches the account lookup, so it can't probe for deleted accounts either.
    expect(res.data.code).toBe("unauthenticated");
  });
});

describe("admins delete accounts", () => {
  const find = async (name: string) => (await admin.call("GET", "/users")).data.items.find((u: Json) => u.name === name);

  it("ends the account's sessions and password, frees its name and keeps its requests", async () => {
    const pj = new Client();
    await pj.signup("Dihapus Uji", "Ekraf", "sandi-hapus-123");
    let me = await find("Dihapus Uji");
    expect((await admin.call("PATCH", `/users/${me.id}`, { version: me.version, status: "active" })).status).toBe(200);
    const made = await pj.call("POST", "/requests", brief({ department: "Ekraf", title: "Request sebelum dihapus" }));
    expect(made.status).toBe(201);

    me = await find("Dihapus Uji");
    expect((await admin.call("DELETE", `/users/${me.id}`, { version: me.version })).status).toBe(200);
    expect(await find("Dihapus Uji")).toBeUndefined();
    const gone = await pj.call("GET", "/bootstrap");
    expect(gone.status).toBe(401);
    expect(gone.data.code).toBe("account_deleted");
    expect((await new Client().call("POST", "/auth/password", { name: "Dihapus Uji", password: "sandi-hapus-123" })).status).toBe(401);

    const kept = await admin.call("GET", `/requests/${made.data.item.id}`);
    expect(kept.status).toBe(200);
    expect(kept.data.item.requesterName).toBe("Dihapus Uji");
    expect((await new Client().signup("Dihapus Uji", "Ekraf")).status).toBe(201);
  });

  it("still lets the deleted person's device sign up again and leave", async () => {
    const pj = new Client();
    await pj.signup("Daftar Ulang Uji", "Ekraf");
    const me = await find("Daftar Ulang Uji");
    expect((await admin.call("DELETE", `/users/${me.id}`, { version: me.version })).status).toBe(200);
    expect((await pj.call("GET", "/bootstrap")).data.code).toBe("account_deleted");
    expect((await pj.call("POST", "/auth/logout", {})).status).toBe(200);
    expect((await pj.call("GET", "/bootstrap")).data.code).toBe("unauthenticated");
    expect((await pj.signup("Daftar Ulang Uji", "Ekraf")).status).toBe(201);
    expect((await pj.call("GET", "/bootstrap")).data.me.status).toBe("pending");
  });

  it("refuses a stale version, the admin's own account, a PJ and a missing account", async () => {
    const pj = new Client();
    await pj.signup("Hampir Dihapus Uji", "Ekraf");
    const target = await find("Hampir Dihapus Uji");
    expect((await admin.call("DELETE", `/users/${target.id}`, { version: target.version + 1 })).data.code).toBe("conflict");
    expect((await risdik.call("DELETE", `/users/${target.id}`, { version: target.version })).status).toBe(403);
    const self = await find("Admin Keamanan");
    expect((await admin.call("DELETE", `/users/${self.id}`, { version: self.version })).status).toBe(400);
    expect((await admin.call("DELETE", "/users/tidak-ada", { version: 1 })).status).toBe(404);
    expect(await find("Hampir Dihapus Uji")).toBeDefined();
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

describe("found in the second security review", () => {
  const boss = new Client();
  const list = async () => (await boss.call("GET", "/users")).data.items as Json[];
  const find = async (name: string) => (await list()).find((u) => u.name === name);
  /** Slows the store down, so two requests really overlap. */
  const slowly = async <T>(fn: () => Promise<T>): Promise<T> => {
    const backend = (await getStore(env, LOCAL)).backend;
    const { readRow, write } = backend;
    const nap = () => new Promise((r) => setTimeout(r, 30));
    backend.readRow = async (...a) => {
      const row = await readRow.apply(backend, a);
      await nap();
      return row;
    };
    backend.write = async (ops) => {
      await nap();
      return write.apply(backend, [ops]);
    };
    try {
      return await fn();
    } finally {
      backend.readRow = readRow;
      backend.write = write;
    }
  };

  it("hides the team's names and phone numbers until the account is approved", async () => {
    await boss.login("bos@dcm.test", "admin", "Bos Keamanan");
    await boss.call("PATCH", "/me", { name: "Bos Keamanan", department: "DCM", phone: "0800 0000 0000" });
    const stranger = new Client();
    await stranger.signup("Penasaran Uji", "Risdik");
    expect((await stranger.call("GET", "/bootstrap")).data.team).toEqual([]);
    const u = await find("Penasaran Uji");
    expect((await boss.call("PATCH", `/users/${u.id}`, { version: u.version, status: "active" })).status).toBe(200);
    expect((await stranger.call("GET", "/bootstrap")).data.team.some((t: Json) => t.name === "Bos Keamanan" && t.phone)).toBe(true);
  });

  it("asks for a division before an account is approved or added", async () => {
    const store = await getStore(env, LOCAL);
    const fresh = await store.findOrCreateUser("google.uji@dcm.test", () => ({
      email: "google.uji@dcm.test", name: "Akun Google Uji", role: "requester", status: "pending", sessionEpoch: 0,
      department: "", phone: "", avatarUrl: "", teamRoles: [], picDepartments: [], lastLoginAt: "",
    }));
    expect((await boss.call("PATCH", `/users/${fresh.id}`, { version: fresh.version, status: "active" })).status).toBe(400);
    const ok = await boss.call("PATCH", `/users/${fresh.id}`, { version: fresh.version, status: "active", department: "Ekraf" });
    expect(ok.data.item).toMatchObject({ status: "active", department: "Ekraf" });
    expect((await boss.call("POST", "/users", { email: "tanpa@dcm.test", name: "Tanpa Divisi", role: "requester", department: "" })).status).toBe(400);
  });

  it("refuses to add an account under a name in use", async () => {
    const res = await boss.call("POST", "/users", { email: "kembar@dcm.test", name: "bos  keamanan", role: "requester", department: "Ekraf" });
    expect(res.status).toBe(409);
  });

  it("keeps an admin's division change when the PJ saves their profile at the same moment", async () => {
    const pj = new Client();
    await pj.login("pindah@dcm.test", undefined, "PJ Pindah");
    const me = (await pj.call("PATCH", "/me", { name: "PJ Pindah", department: "Ekraf", phone: "" })).data.me;
    const [move, save] = await slowly(async () => {
      const first = boss.call("PATCH", `/users/${me.id}`, { version: me.version, department: "Risdik" });
      await new Promise((r) => setTimeout(r, 5));
      return Promise.all([first, pj.call("PATCH", "/me", { name: "PJ Pindah", department: "Ekraf", phone: "0800 0000 0000" })]);
    });
    expect([move.status, save.status]).toEqual([200, 200]);
    expect((await find("PJ Pindah")).department).toBe("Risdik");
  });

  it("keeps an admin when the last two demote or delete each other at once", async () => {
    const store = await getStore(env, LOCAL);
    const activeAdmins = async () => (await store.snapshot(true)).users.filter((u) => u.item.role === "admin" && u.item.status === "active");
    for (const kind of ["demote", "delete"] as const) {
      const [x, y] = [new Client(), new Client()];
      const a = (await x.login(`x.${kind}@dcm.test`, "admin", `Admin X ${kind}`)).data.me;
      const b = (await y.login(`y.${kind}@dcm.test`, "admin", `Admin Y ${kind}`)).data.me;
      for (const u of await activeAdmins()) if (![a.id, b.id].includes(u.item.id)) await store.updateUser(u.item.id, null, (cur) => ({ next: { ...cur, status: "blocked" } }));
      const hit = (who: Client, target: Json) =>
        kind === "demote"
          ? who.call("PATCH", `/users/${target.id}`, { version: target.version, role: "requester" })
          : who.call("DELETE", `/users/${target.id}`, { version: target.version });
      const results = await slowly(() => Promise.all([hit(x, b), hit(y, a)]));
      expect(results.some((r) => r.status !== 200), kind).toBe(true);
      expect((await activeAdmins()).length, kind).toBeGreaterThanOrEqual(1);
    }
  });
});
