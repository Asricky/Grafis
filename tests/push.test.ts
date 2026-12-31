// Web Push: the encryption round-trips the way a browser decrypts it, the VAPID token verifies,
// recipients follow the request's people, and the device routes guard what they store.
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../server/app";
import { getStore } from "../server/store";
import { MAX_PUSH_DEVICES } from "../server/store/store";
import { commentMessages, picsFor, reminderMessages, requestMessages } from "../server/push/notify";
import { waitingFor } from "../shared/reminders";
import { b64urlToBytes, bytesToB64url, concat, encryptPayload, hkdf, isPushEndpoint, sendPush, validPushKeys, vapidAuthorization, type VapidKeys } from "../server/push/webpush";
import type { RequestItem, User } from "../shared/types";

const enc = new TextEncoder();

async function newVapid(subject = "https://dcmworkspace.pages.dev"): Promise<VapidKeys & { verify: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: bytesToB64url(raw), privateKey: jwk.d!, subject, verify: pair.publicKey };
}

/** A browser's side of a subscription. */
async function newBrowser() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { pair, p256dh: bytesToB64url(pub), auth: bytesToB64url(auth) };
}

/** RFC 8291 decryption, as the browser does it. */
async function decrypt(browser: Awaited<ReturnType<typeof newBrowser>>, body: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idlen = body[20]!;
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  expect(rs).toBe(4096);
  const asKey = await crypto.subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, browser.pair.privateKey, 256));
  const uaPublic = b64urlToBytes(browser.p256dh);
  const ikm = await hkdf(b64urlToBytes(browser.auth), shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, cipher));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("web push crypto", () => {
  it("encrypts a payload the browser can read", async () => {
    const browser = await newBrowser();
    const text = JSON.stringify({ title: "Request baru dari Ekraf", body: "Poster Lomba Bisnis", url: "/requests/x", tag: "t" });
    const body = await encryptPayload(browser, enc.encode(text));
    expect(await decrypt(browser, body)).toBe(text);
    // A fresh key and salt every time.
    expect(bytesToB64url(await encryptPayload(browser, enc.encode(text)))).not.toBe(bytesToB64url(body));
  });

  it("matches the RFC 8291 example", async () => {
    // Appendix A of RFC 8291: the server's key pair, the browser's keys, the salt, and what they give.
    const asPublic = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    const pub = b64urlToBytes(asPublic);
    const local: CryptoKeyPair = {
      publicKey: await crypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []),
      privateKey: await crypto.subtle.importKey(
        "jwk",
        { kty: "EC", crv: "P-256", x: bytesToB64url(pub.subarray(1, 33)), y: bytesToB64url(pub.subarray(33)), d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" },
        { name: "ECDH", namedCurve: "P-256" },
        false,
        ["deriveBits"],
      ),
    };
    const plaintext = b64urlToBytes("V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24");
    const target = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
    const body = await encryptPayload(target, plaintext, local, b64urlToBytes("DGv6ra1nlYgDCS1FRnbzlw"));
    expect(bytesToB64url(body.slice(0, 86))).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
    );
    const cek = await crypto.subtle.importKey("raw", b64urlToBytes("oIhVW04MRdy2XN9CiKLxTg"), "AES-GCM", false, ["decrypt"]);
    const opened = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64urlToBytes("4h_95klXJ5E_qnoN") }, cek, body.slice(86)));
    expect(new TextDecoder().decode(opened)).toBe("When I grow up, I want to be a watermelon\u0002");
  });

  it("signs a VAPID token for the push service's origin", async () => {
    const keys = await newVapid();
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", keys, Date.UTC(2026, 11, 15));
    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(keys.publicKey);
    const [h, p, s] = token!.split(".");
    expect(JSON.parse(new TextDecoder().decode(b64urlToBytes(h!)))).toEqual({ typ: "JWT", alg: "ES256" });
    const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(p!)));
    expect(claims).toMatchObject({ aud: "https://fcm.googleapis.com", sub: "https://dcmworkspace.pages.dev" });
    expect(claims.exp).toBe(Date.UTC(2026, 11, 15) / 1000 + 12 * 3600);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, keys.verify, b64urlToBytes(s!), enc.encode(`${h}.${p}`));
    expect(ok).toBe(true);
  });

  it("sends only to known push services", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/QH")).toBe(true);
    expect(isPushEndpoint("https://wns2-sg2p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://example.com/hook")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});

describe("sending", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts an encrypted, signed request", async () => {
    const browser = await newBrowser();
    const keys = await newVapid();
    let seen: Request | null = null;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen = new Request(url, init);
      return new Response(null, { status: 201 });
    });
    const status = await sendPush({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", ...browser }, { title: "Hai", body: "Isi", url: "/", tag: "t" }, keys, "high");
    expect(status).toBe(201);
    const req = seen as unknown as Request;
    expect(req.method).toBe("POST");
    expect(req.headers.get("content-encoding")).toBe("aes128gcm");
    expect(req.headers.get("urgency")).toBe("high");
    expect(req.headers.get("ttl")).toBe("86400");
    expect(req.headers.get("authorization")).toMatch(/^vapid t=.+, k=/);
    expect(JSON.parse(await decrypt(browser, new Uint8Array(await req.arrayBuffer())))).toEqual({ title: "Hai", body: "Isi", url: "/", tag: "t" });
  });
});

// ---------------------------------------------------------------------------
// Recipients

const user = (id: string, over: Partial<User> = {}): User => ({
  id,
  email: `${id}@dcm.test`,
  name: id[0]!.toUpperCase() + id.slice(1),
  role: "admin",
  status: "active",
  department: "DCM",
  phone: "",
  avatarUrl: "",
  teamRoles: [],
  picDepartments: [],
  createdAt: "",
  updatedAt: "",
  lastLoginAt: "",
  version: 1,
  sessionEpoch: 0,
  ...over,
});

const pj = user("raya", { role: "requester", department: "Ekraf" });
const pjMate = user("puja", { role: "requester", department: "Ekraf" });
const picEkraf = user("naura", { teamRoles: ["pic"], picDepartments: ["Ekraf"] });
const picOther = user("lia", { teamRoles: ["pic"], picDepartments: ["Risdik"] });
const designer = user("fadli", { teamRoles: ["design"] });
const social = user("hizkia", { teamRoles: ["social"] });
const blocked = user("blok", { teamRoles: ["pic"], picDepartments: ["Ekraf"], status: "blocked" });
const users = [pj, pjMate, picEkraf, picOther, designer, social, blocked];

const req = (over: Partial<RequestItem> = {}): RequestItem =>
  ({
    id: "r1",
    code: "DCM-2612-001",
    title: "Poster Lomba Bisnis",
    kind: "content",
    format: "ig_feed",
    department: "Ekraf",
    publishDate: "2026-12-30",
    status: "submitted",
    requesterId: pj.id,
    requesterName: pj.name,
    picId: "",
    designerId: "",
    socialId: "",
    ...over,
  }) as RequestItem;

const who = (msgs: ReturnType<typeof requestMessages>) => msgs.map((m) => [m.title, m.userIds]);

describe("who hears about what", () => {
  it("tells the division's PIC about a new request", () => {
    expect(who(requestMessages(null, req(), pj, users))).toEqual([["Request baru dari Ekraf", [picEkraf.id]]]);
    expect(requestMessages(null, req(), pj, users)[0]!.body).toBe("Poster Lomba Bisnis. Feed carousel, tayang 30 Des 2026.");
  });

  it("falls back to every PIC, then every admin", () => {
    expect(picsFor("Internal", users).sort()).toEqual([picEkraf.id, picOther.id].sort());
    expect(picsFor("Internal", [pj, designer, social])).toEqual([designer.id, social.id]);
  });

  it("tells the people assigned, and the PJ that work started", () => {
    const after = req({ status: "in_progress", picId: picEkraf.id, designerId: designer.id });
    expect(who(requestMessages(req(), after, picEkraf, users))).toEqual([
      ["Kamu jadi desainer", [designer.id]],
      ["Request diterima", [pj.id]],
    ]);
  });

  it("sends the reason with a returned brief and a revision", () => {
    const back = requestMessages(req(), req({ status: "needs_brief" }), picEkraf, users, "Tambahkan logo mitra");
    expect(back).toMatchObject([{ title: "Brief perlu dilengkapi", userIds: [pj.id], body: "Poster Lomba Bisnis: Tambahkan logo mitra" }]);
    const review = req({ status: "in_review", designerId: designer.id, picId: picEkraf.id });
    const revision = requestMessages(review, { ...review, status: "in_progress" }, pj, users, "Warna lebih cerah");
    expect(revision).toMatchObject([{ title: "Revisi diminta", userIds: [designer.id], body: "Poster Lomba Bisnis: Warna lebih cerah" }]);
  });

  it("follows a design from review to posting", () => {
    const working = req({ status: "in_progress", designerId: designer.id, socialId: social.id, picId: picEkraf.id });
    expect(who(requestMessages(working, { ...working, status: "in_review" }, designer, users))).toEqual([["Hasil desain siap dicek", [pj.id]]]);
    const review = { ...working, status: "in_review" as const };
    expect(who(requestMessages(review, { ...review, status: "ready" }, pj, users))).toEqual([
      ["Siap tayang", [social.id]],
      ["Desain kamu disetujui", [designer.id]],
    ]);
    const ready = { ...working, status: "ready" as const };
    expect(who(requestMessages(ready, { ...ready, status: "done" }, social, users))).toEqual([["Konten sudah tayang", [pj.id, designer.id]]]);
  });

  it("tells every designer, and only a newly added one that they joined", () => {
    const second = user("kirana", { teamRoles: ["design"] });
    const all = [...users, second];
    const one = req({ status: "in_progress", picId: picEkraf.id, socialId: social.id, designerId: designer.id, designers: [{ id: designer.id, name: designer.name }] });
    const two = { ...one, designers: [{ id: designer.id, name: designer.name }, { id: second.id, name: second.name }] };
    expect(who(requestMessages(one, two, picEkraf, all))).toEqual([["Kamu jadi desainer", [second.id]]]);
    const review = { ...two, status: "in_review" as const };
    expect(who(requestMessages(review, { ...review, status: "in_progress" }, pj, all, "Ganti foto"))).toEqual([["Revisi diminta", [designer.id, second.id]]]);
    expect(who(requestMessages(review, { ...review, status: "ready" }, pj, all))).toEqual([
      ["Siap tayang", [social.id]],
      ["Desain kamu disetujui", [designer.id, second.id]],
    ]);
    // A designer who is no longer an admin hears nothing.
    const demoted = all.map((u) => (u.id === second.id ? { ...u, role: "requester" as const } : u));
    expect(who(requestMessages(review, { ...review, status: "ready" }, pj, demoted))).toEqual([
      ["Siap tayang", [social.id]],
      ["Desain kamu disetujui", [designer.id]],
    ]);
  });

  it("never tells the actor, a blocked account, or anyone twice", () => {
    const working = req({ status: "in_progress", designerId: designer.id, picId: picEkraf.id });
    const cancel = requestMessages(working, { ...working, status: "cancelled" }, pj, users);
    expect(cancel).toMatchObject([{ title: "Request dibatalkan", userIds: [picEkraf.id, designer.id], body: "Poster Lomba Bisnis dibatalkan oleh Raya." }]);
    // The PIC creating a request for the division doesn't hear about it; the blocked PIC never does.
    expect(requestMessages(null, req(), picEkraf, users)).toEqual([]);
  });

  it("tells everyone working on it when the schedule moves", () => {
    const working = req({ status: "in_progress", designerId: designer.id, socialId: social.id, picId: picEkraf.id });
    const moved = requestMessages(working, { ...working, publishDate: "2027-01-05", publishTime: "19:00" }, picEkraf, users);
    expect(moved).toMatchObject([
      { title: "Jadwal tayang diubah", userIds: [pj.id, designer.id, social.id], body: "Poster Lomba Bisnis sekarang tayang 5 Jan 2027, jam 19:00." },
    ]);
    const done = { ...working, status: "done" as const };
    expect(requestMessages(done, { ...done, publishDate: "2027-01-05" }, picEkraf, users)).toEqual([]);
  });

  it("sends comments to the people on the request", () => {
    expect(commentMessages(req(), pj, "Logo pakai versi putih ya", users)).toMatchObject([
      { title: "Raya berkomentar", userIds: [picEkraf.id], body: 'Poster Lomba Bisnis: "Logo pakai versi putih ya"', url: "/requests/r1?tab=riwayat" },
    ]);
    const working = req({ designerId: designer.id, picId: picEkraf.id });
    expect(commentMessages(working, designer, "Draft pertama sudah ada", users)[0]!.userIds).toEqual([pj.id, picEkraf.id]);
  });
});

describe("people who left the team", () => {
  const demoted = user("dina", { role: "requester", department: "Risdik" });
  const everyone = [...users, demoted];

  it("stops telling a demoted designer, and tells the division's PIC instead", () => {
    const r = req({ status: "in_progress", designerId: demoted.id });
    expect(commentMessages(r, pj, "Logo versi putih", everyone).flatMap((m) => m.userIds)).toEqual([picEkraf.id]);
    expect(who(requestMessages(req({ status: "in_review", designerId: demoted.id }), r, pj, everyone, "Warna"))).toEqual([["Revisi diminta", [picEkraf.id]]]);
  });

  it("does not go silent when the PIC was deleted or blocked", () => {
    for (const picId of ["sudah-dihapus", blocked.id]) {
      expect(commentMessages(req({ picId }), pj, "Halo", everyone)[0]!.userIds).toEqual([picEkraf.id]);
      expect(who(requestMessages(req({ picId, status: "needs_brief" }), req({ picId }), pj, everyone))).toEqual([["Brief sudah dilengkapi", [picEkraf.id]]]);
      const waiting = req({ picId, statusAt: "2026-12-01T03:00:00.000Z" });
      expect(reminderMessages([waiting], everyone, "2026-12-15", 3).map((m) => m.userIds)).toEqual([[picEkraf.id]]);
    }
  });
});

// ---------------------------------------------------------------------------
// Device routes

describe("device routes", async () => {
  const keys = await newVapid();
  const env = { SESSION_SECRET: "push-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1", VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey };
  const BASE = "http://localhost:8788/api";
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown, e: Record<string, unknown> = env) => {
    const res = await app.fetch(
      new Request(BASE + path, {
        method,
        headers: { origin: "http://localhost:8788", ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      e,
    );
    const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
    if (token !== undefined) cookie = token ? `dcm_session=${token}` : "";
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const browser = await newBrowser();
  const device = { endpoint: "https://fcm.googleapis.com/fcm/send/device-1", keys: { p256dh: browser.p256dh, auth: browser.auth }, device: "Android" };

  it("hands out the public key", async () => {
    expect((await call("GET", "/config")).data.pushKey).toBe(keys.publicKey);
    expect((await call("GET", "/config", undefined, { ...env, VAPID_PRIVATE_KEY: undefined })).data.pushKey).toBe("");
  });

  it("saves, refuses and forgets devices", async () => {
    expect((await call("POST", "/push/devices", device)).status).toBe(401);
    await call("POST", "/auth/dev", { email: "notif@dcm.test" });
    expect((await call("POST", "/push/devices", device)).status).toBe(200);
    expect((await call("POST", "/push/devices", device)).status).toBe(200);
    expect((await call("POST", "/push/devices", { ...device, endpoint: "https://example.com/hook" })).status).toBe(400);
    expect((await call("POST", "/push/devices", { ...device, keys: { ...device.keys, p256dh: "a".repeat(87) } })).status).toBe(400);
    expect((await call("POST", "/push/devices", device, { ...env, VAPID_PRIVATE_KEY: undefined })).status).toBe(503);
    expect((await call("DELETE", "/push/devices", { endpoint: device.endpoint })).status).toBe(200);
  });

  it("sends a test notification to this device only", async () => {
    let sentTo = "";
    vi.stubGlobal("fetch", async (url: string) => {
      sentTo = url;
      return new Response(null, { status: 201 });
    });
    expect((await call("POST", "/push/test", { endpoint: device.endpoint })).status).toBe(404);
    await call("POST", "/push/devices", device);
    expect((await call("POST", "/push/test", { endpoint: device.endpoint })).status).toBe(200);
    expect(sentTo).toBe(device.endpoint);
    vi.stubGlobal("fetch", async () => new Response(null, { status: 410 }));
    expect((await call("POST", "/push/test", { endpoint: device.endpoint })).status).toBe(410);
    expect((await call("POST", "/push/test", { endpoint: device.endpoint })).status).toBe(404);
    vi.unstubAllGlobals();
  });
});

describe("devices of an account", async () => {
  const keys = await newVapid();
  const env = { SESSION_SECRET: "device-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1", VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey };
  const URL_ = "http://localhost:8788/api";
  const browser = await newBrowser();
  const as = () => {
    let cookie = "";
    return async (method: string, path: string, body?: unknown) => {
      const res = await app.fetch(
        new Request(URL_ + path, {
          method,
          headers: { origin: "http://localhost:8788", "content-type": "application/json", ...(cookie ? { cookie } : {}) },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        env,
      );
      const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
      if (token !== undefined) cookie = token ? `dcm_session=${token}` : "";
      return { status: res.status, data: await res.json().catch(() => null) };
    };
  };
  const device = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: browser.p256dh, auth: browser.auth }, device: "Android" });
  const endpoints = async (userId: string) =>
    (await (await getStore(env, URL_)).snapshot(true)).pushDevices.filter((d) => d.item.userId === userId).map((d) => d.item.endpoint.split("/").pop());
  const admin = as();
  await admin("POST", "/auth/dev", { email: "admin.hp@dcm.test", role: "admin", name: "Admin HP" });

  it("forgets them all when the sessions end: logout, admin reset, password change, block", async () => {
    const phone = as();
    const me = (await phone("POST", "/auth/dev", { email: "hp@dcm.test", name: "PJ HP" })).data.me;
    const signInAgain = async () => {
      await phone("POST", "/auth/dev", { email: "hp@dcm.test" });
      for (const name of ["hp-lama", "laptop"]) expect((await phone("POST", "/push/devices", device(name))).status).toBe(200);
      expect(await endpoints(me.id)).toHaveLength(2);
    };
    await signInAgain();
    await phone("POST", "/auth/logout", {});
    expect(await endpoints(me.id)).toEqual([]);
    await signInAgain();
    expect((await admin("POST", `/users/${me.id}/password`, {})).status).toBe(200);
    expect(await endpoints(me.id)).toEqual([]);
    expect((await phone("POST", "/push/devices", device("hp-lama"))).status).toBe(401);
    const other = (await admin("GET", "/users")).data.items.find((u: { id: string }) => u.id === me.id);
    await signInAgain();
    const current = (await admin("GET", "/users")).data.items.find((u: { id: string }) => u.id === me.id) ?? other;
    expect((await admin("PATCH", `/users/${me.id}`, { version: current.version, status: "blocked" })).status).toBe(200);
    expect(await endpoints(me.id)).toEqual([]);
  });

  it("keeps the newest few per account", async () => {
    const many = as();
    const me = (await many("POST", "/auth/dev", { email: "banyak@dcm.test", name: "PJ Banyak" })).data.me;
    for (let i = 0; i < MAX_PUSH_DEVICES + 5; i++) {
      expect((await many("POST", "/push/devices", device(`hp-${i}`))).status).toBe(200);
      await new Promise((r) => setTimeout(r, 2));
    }
    const left = await endpoints(me.id);
    expect(left).toHaveLength(MAX_PUSH_DEVICES);
    expect(left).toContain(`hp-${MAX_PUSH_DEVICES + 4}`);
    expect(left).not.toContain("hp-0");
  });

  it("refuses keys that are not a point on the curve", async () => {
    const off = new Uint8Array(65).fill(7);
    off[0] = 4;
    expect(await validPushKeys({ p256dh: bytesToB64url(off), auth: browser.auth })).toBe(false);
    expect(await validPushKeys(browser)).toBe(true);
    expect((await admin("POST", "/push/devices", { ...device("rusak"), keys: { p256dh: bytesToB64url(off), auth: browser.auth } })).status).toBe(400);
  });
});

describe("daily reminders", () => {
  const today = "2026-12-15";
  const at = (date: string) => `${date}T03:00:00.000Z`;

  it("gathers what is due or waiting, one message per person", () => {
    const requests = [
      req({ id: "a", title: "Story Hari Ibu", status: "ready", publishDate: "2026-12-16", socialId: social.id, picId: picEkraf.id }),
      req({ id: "b", title: "Poster Lomba Bisnis", status: "in_progress", publishDate: "2026-12-17", designerId: designer.id, picId: picEkraf.id }),
      req({ id: "c", title: "Open Recruitment", status: "in_review", statusAt: at("2026-12-12"), designerId: designer.id }),
      req({ id: "d", title: "Rekap Bulanan", status: "needs_brief", statusAt: at("2026-12-14") }),
      req({ id: "e", title: "Banner Seminar", status: "submitted", statusAt: at("2026-12-11") }),
      req({ id: "f", title: "Feed Natal", status: "in_progress", publishDate: "2026-12-30", designerId: designer.id }),
      req({ id: "g", title: "Sudah Batal", status: "cancelled", publishDate: "2026-12-16", socialId: social.id }),
    ];
    const msgs = reminderMessages(requests, users, today, 2);
    const of = (id: string) => msgs.find((m) => m.userIds.includes(id));
    expect(of(social.id)).toMatchObject({ title: "Tayang besok", body: "Story Hari Ibu tayang besok.", url: "/requests/a", tag: "reminder" });
    // Every design in progress, the urgent one first.
    expect(of(designer.id)).toMatchObject({ title: "2 request butuh perhatianmu", body: "Poster Lomba Bisnis tayang lusa, desainnya belum dikirim. Feed Natal tayang 30 Des 2026." });
    expect(of(pj.id)).toMatchObject({ title: "Hasil desain menunggu kamu cek", body: "Open Recruitment menunggu kamu cek sejak 3 hari lalu.", url: "/requests/c" });
    expect(of(picEkraf.id)).toMatchObject({ title: "Brief belum dicek", body: "Banner Seminar dari Ekraf belum dicek sejak 4 hari lalu." });
    // A returned brief one day old is not nagged yet; a blocked PIC hears nothing.
    expect(msgs.some((m) => m.body.includes("Rekap Bulanan"))).toBe(false);
    expect(of(blocked.id)).toBeUndefined();
    expect(msgs.every((m) => m.userIds.length === 1)).toBe(true);
  });

  it("reminds a designer of late work and the PJ of a design from the next day", () => {
    const late = req({ id: "a", title: "Poster Telat", status: "in_progress", publishDate: "2026-12-14", designerId: designer.id });
    expect(reminderMessages([late], users, today, 2)).toMatchObject([
      { userIds: [designer.id], title: "Jadwal tayang sudah lewat", body: "Poster Telat seharusnya tayang 14 Des 2026, desainnya belum dikirim." },
    ]);
    const quiet = req({ id: "b", title: "Feed Tanpa Tanggal", status: "in_progress", publishDate: "", designerId: designer.id });
    expect(reminderMessages([quiet], users, today, 2)).toMatchObject([{ title: "Desain yang sedang kamu kerjakan", body: "Feed Tanpa Tanggal belum punya tanggal tayang." }]);
    const fresh = req({ id: "c", title: "Story Baru", status: "in_review", statusAt: at(today) });
    expect(reminderMessages([fresh], users, today, 2)).toEqual([]);
    const yesterday = { ...fresh, statusAt: at("2026-12-14") };
    expect(reminderMessages([yesterday], users, today, 2)).toMatchObject([{ userIds: [pj.id], title: "Hasil desain menunggu kamu cek" }]);
  });

  it("tells the PIC a design has no designer, not that they are making it", () => {
    const open = req({ id: "a", title: "Poster Baru", status: "in_progress", publishDate: "2026-12-30" });
    expect(reminderMessages([open], users, today, 2)).toMatchObject([{ userIds: [picEkraf.id], title: "Belum ada desainer", body: "Poster Baru belum ada desainernya, tayang 30 Des 2026." }]);
    expect(waitingFor(picEkraf.id, [open], users, today).map((w) => w.kind)).toEqual(["assign"]);
    // A designer known only by name from the Content Matrix: the PIC hears once it is urgent.
    const byName = { ...open, designerName: "Tamu", designers: [{ id: "", name: "Tamu" }] };
    expect(reminderMessages([byName], users, today, 2)).toEqual([]);
    expect(reminderMessages([{ ...byName, publishDate: "2026-12-16" }], users, today, 2)).toMatchObject([{ userIds: [picEkraf.id], title: "Desain belum dikirim" }]);
  });

  it("puts work without a date after dated work", () => {
    const list = [req({ id: "a", title: "Tanpa Tanggal", status: "in_progress", publishDate: "", designerId: designer.id }), req({ id: "b", title: "Bertanggal", status: "in_progress", publishDate: "2026-12-25", designerId: designer.id })];
    expect(reminderMessages(list, users, today, 2)[0]!.body).toMatch(/^Bertanggal/);
  });

  it("lists what waits on one person, for the bell", () => {
    const list = [
      req({ id: "a", status: "in_progress", publishDate: "2026-12-20", designerId: designer.id }),
      req({ id: "b", status: "in_progress", publishDate: "2026-12-14", designerId: designer.id }),
      req({ id: "c", status: "in_review", statusAt: at(today) }),
      req({ id: "d", status: "done", designerId: designer.id }),
    ];
    expect(waitingFor(designer.id, list, users, today).map((w) => [w.req.id, w.kind, w.left])).toEqual([
      ["b", "design", -1],
      ["a", "design", 5],
    ]);
    // A design delivered today already waits on the PJ, though the push waits a day.
    expect(waitingFor(pj.id, list, users, today).map((w) => [w.req.id, w.kind])).toEqual([["c", "review"]]);
  });

  it("sums up several items for one person", () => {
    const requests = [
      req({ id: "a", title: "Story A", status: "in_review", statusAt: at("2026-12-10") }),
      req({ id: "b", title: "Story B", status: "in_review", statusAt: at("2026-12-11") }),
      req({ id: "c", title: "Story C", status: "needs_brief", statusAt: at("2026-12-12") }),
      req({ id: "d", title: "Story D", status: "needs_brief", statusAt: at("2026-12-13") }),
    ];
    const [msg] = reminderMessages(requests, users, today, 2);
    expect(msg).toMatchObject({ userIds: [pj.id], title: "4 request butuh perhatianmu", url: "/" });
    expect(msg!.body).toBe("Story A menunggu kamu cek sejak 5 hari lalu. Story B menunggu kamu cek sejak 4 hari lalu. Story C menunggu brief kamu sejak 3 hari lalu. Dan 1 lainnya.");
  });
});

describe("once a day", () => {
  it("lets only the first caller send the day's reminders", async () => {
    const { Store } = await import("../server/store/store");
    const { MemoryBackend } = await import("../server/store/backends");
    const store = new Store(new MemoryBackend("reminders"), "reminders", null);
    expect(await store.claimDay("push_reminders", "2026-12-15")).toBe(true);
    expect(await store.claimDay("push_reminders", "2026-12-15")).toBe(false);
    expect(await store.claimDay("push_reminders", "2026-12-16")).toBe(true);
  });
});
