import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { APP_NAME, DEFAULT_ORG, FORMAT_BY_CODE } from "../shared/constants";
import { addMonths, isDate, monthStart, todayWIB } from "../shared/dates";
import { normalizePolicy } from "../shared/policy";
import {
  actionSchema,
  commentSchema,
  departmentListSchema,
  fieldErrors,
  importCommitSchema,
  inviteSchema,
  orgSchema,
  passwordChangeSchema,
  profileSchema,
  programListSchema,
  pushDeviceSchema,
  pushEndpointSchema,
  requestInputSchema,
  requestPatchSchema,
  signInSchema,
  signUpSchema,
  userDeleteSchema,
  userUpdateSchema,
} from "../shared/schemas";
import { normalizePhone, spreadsheetIdFrom } from "../shared/links";
import { PHOTO_ID, PHOTO_MAX_BYTES, PREVIEW_MAX_BYTES, sniffImage } from "../shared/photos";
import { isImportTab } from "../shared/importer";
import type { ActivityFeedItem, AppConfig, AppSettings, Bootstrap, CalendarItem, Department, Program, User } from "../shared/types";
import { availableActions, awaitingApproval, canEdit, isOwner } from "../shared/workflow";
import { adminEmails, devLoginEnabled, isLocalhost, sheetsConfigured, type Env } from "./env";
import { ensureDemoPj } from "./devSeed";
import { verifyGoogleIdToken } from "./google/idToken";
import { parseServiceAccount, serviceAccountEmail } from "./google/serviceAccount";
import { SheetsApi } from "./google/sheetsApi";
import { addComment, canView, createRequest, importRows, patchRequest, runAction, summarize, toPublicUser } from "./services/requests";
import { SYNC_KEY, autoSync, readSyncState, syncNow, type SyncSettings } from "./services/matrixSync";
import { limiter } from "./limits";
import { canSeePhoto, checkNewPhotos, cleanPhotoName, photoKey, previewKey, wellFormed } from "./photos";
import { approvedMessages, commentMessages, deliver, pendingAccountMessages, requestMessages, sendDailyReminders, vapidKeys, type PushMessage } from "./push/notify";
import { isPushEndpoint, sendPush, validPushKeys } from "./push/webpush";
import { hashPassword, nameKey, temporaryPassword, verifyPassword } from "./password";
import { COOKIE, clearCookieHeader, cookieHeader, createSession, needsRefresh, readSession, sessionSecret } from "./session";
import { PROKER_BASE, dcmAdmin, registerProkerRoutes } from "./proker";
import { getStore } from "./store";
import type { Snapshot, Store } from "./store/store";
import { HttpError, newId, nowIso, sha256Hex } from "./util";
import type { z } from "zod";

type AppEnv = { Bindings: Env; Variables: { me: User; store: Store } };
type C = Context<AppEnv>;

export const app = new Hono<AppEnv>().basePath("/api");

// ---------------------------------------------------------------------------
// Plumbing

function allowedOrigins(c: C): Set<string> {
  const url = new URL(c.req.url);
  const set = new Set<string>([url.origin]);
  for (const o of (c.env.APP_ORIGINS ?? "").split(",")) if (o.trim()) set.add(o.trim());
  if (isLocalhost(c.req.url)) {
    for (const port of ["5173", "4173", "8788"]) {
      set.add(`http://localhost:${port}`);
      set.add(`http://127.0.0.1:${port}`);
    }
  }
  return set;
}

// Headers for every API response, errors included.
app.use("*", async (c, next) => {
  await next();
  if (!c.res.headers.has("cache-control")) c.res.headers.set("cache-control", "no-store");
  c.res.headers.set("x-content-type-options", "nosniff");
  c.res.headers.set("x-frame-options", "DENY");
  c.res.headers.set("referrer-policy", "no-referrer");
  // Other sites can't pull API responses into their pages, even with no-cors requests.
  c.res.headers.set("cross-origin-resource-policy", "same-origin");
});

const tooLarge = (): Response => {
  throw new HttpError(413, "Data yang dikirim terlalu besar.");
};
/** Forms stay far below 256 KB; only an admin's import sends more. Refused before parsing, so a huge body costs no CPU. */
const formBody = bodyLimit({ maxSize: 256 * 1024, onError: tooLarge });
const importBody = bodyLimit({ maxSize: 4 * 1024 * 1024, onError: tooLarge });
/** A slide photo: the original plus the browser's small copy, sent as raw bytes. */
const photoBody = bodyLimit({ maxSize: PHOTO_MAX_BYTES + PREVIEW_MAX_BYTES + 1024, onError: tooLarge });

app.use("*", async (c, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next();
  const origin = c.req.header("origin");
  if (origin && !allowedOrigins(c).has(origin)) throw new HttpError(403, "Permintaan dari situs lain ditolak.");
  if (!origin) {
    const site = c.req.header("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "none") throw new HttpError(403, "Permintaan dari situs lain ditolak.");
  }
  // The media type itself, not a substring: "text/plain;x=application/json" is a simple request a
  // no-cors fetch from any site may send.
  const type = (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  // A photo upload is the one body that isn't JSON. application/octet-stream is not a type a
  // no-cors request may send either, and the route reads the bytes itself.
  if (c.req.method === "POST" && c.req.path === "/api/photos") {
    if (type !== "application/octet-stream") throw new HttpError(415, "Kirim foto sebagai file.");
    return photoBody(c, next);
  }
  if (type !== "application/json") throw new HttpError(415, "Kirim data sebagai JSON.");
  return (c.req.path.startsWith("/api/import/") || c.req.path === `/api${PROKER_BASE}/import` ? importBody : formBody)(c, next);
});

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.message, ...err.extra }, err.status as 400);
  }
  console.error(err);
  return c.json({ error: "Terjadi kesalahan di server. Coba lagi." }, 500);
});

app.notFound((c) => c.json({ error: "Endpoint tidak ditemukan." }, 404));

/** A JSON object body, for routes that check their fields themselves. */
async function jsonObject(c: C): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, "Body JSON tidak valid.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new HttpError(400, "Body JSON tidak valid.");
  return raw as Record<string, unknown>;
}

async function body<S extends z.ZodType>(c: C, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, "Body JSON tidak valid.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    throw new HttpError(400, Object.values(fields)[0] ?? "Isian tidak valid.", { fields });
  }
  return parsed.data;
}

function secure(c: C) {
  return new URL(c.req.url).protocol === "https:";
}

function sheetsApiFor(env: Env): SheetsApi {
  return new SheetsApi(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT));
}

/** Starts a background Content Matrix sync after the response (see services/matrixSync.ts). */
function kickSync(c: C, gapMs: number) {
  if (!c.env.GOOGLE_SERVICE_ACCOUNT) return;
  let ctx: { waitUntil(p: Promise<unknown>): void };
  try {
    ctx = c.executionCtx;
  } catch {
    return;
  }
  ctx.waitUntil(autoSync(c.env, c.get("store"), c.req.url, () => sheetsApiFor(c.env), gapMs));
}

/**
 * Sends notifications after the response, like kickSync. `build` runs then too, so working out who
 * hears about a change never slows the change down. Tests have no execution context: nothing is sent.
 */
function notify(c: C, store: Store, build: (snap: Snapshot) => PushMessage[]) {
  if (!vapidKeys(c.env)) return;
  let ctx: { waitUntil(p: Promise<unknown>): void };
  try {
    ctx = c.executionCtx;
  } catch {
    return;
  }
  ctx.waitUntil(
    (async () => {
      try {
        await deliver(c.env, store, build(await store.snapshot()));
      } catch (err) {
        console.error("notify failed", err);
      }
    })(),
  );
}

const usersOf = (snap: Snapshot) => snap.users.map((u) => u.item);

/** Hour (WIB) from which the day's reminders may go out. */
const REMINDER_HOUR = 7;
let remindedOn = "";

/**
 * Pages Functions have no scheduled jobs, so the daily reminders ride on the first signed-in request
 * after 07:00 WIB, like the matrix sync. The store makes sure only one isolate sends them.
 */
function kickReminders(c: C) {
  if (!vapidKeys(c.env)) return;
  const now = new Date();
  const today = todayWIB(now);
  if (remindedOn === today || (now.getUTCHours() + 7) % 24 < REMINDER_HOUR) return;
  let ctx: { waitUntil(p: Promise<unknown>): void };
  try {
    ctx = c.executionCtx;
  } catch {
    return;
  }
  remindedOn = today;
  ctx.waitUntil(sendDailyReminders(c.env, c.get("store"), today).catch((err) => console.error("reminders failed", err)));
}

async function startSession(c: C, user: User) {
  const token = await createSession(sessionSecret(c.env.SESSION_SECRET), user.id, user.sessionEpoch || 0);
  c.header("set-cookie", cookieHeader(token, secure(c)), { append: true });
}

/**
 * Ends every session of an account by raising its epoch, and forgets its notification devices: a
 * phone that is signed out must not keep showing request news. The app registers a device again
 * the next time it opens signed in. Returns the saved row.
 */
async function endSessions(store: Store, id: string): Promise<User> {
  const user = await store.updateUser(id, null, (cur) => ({ next: { ...cur, sessionEpoch: (cur.sessionEpoch || 0) + 1 } }));
  await store.forgetUserDevices(id);
  return user;
}

async function currentUser(c: C): Promise<User | null> {
  const secret = sessionSecret(c.env.SESSION_SECRET);
  const session = await readSession(secret, getCookie(c, COOKIE));
  if (!session) return null;
  const store = await getStore(c.env, c.req.url);
  const find = (snap: Snapshot) => snap.users.find((u) => u.item.id === session.uid)?.item;
  const epoch = session.ep ?? 0;
  let me = find(await store.snapshot());
  // A miss, or a cookie newer than this copy of the row (a password changed a moment ago on
  // another isolate): look again before deciding.
  if (!me || epoch > (me.sessionEpoch || 0)) me = find(await store.snapshot("recent"));
  // A cookie this server signed, for an account that is gone: an admin deleted it. Tell them so,
  // instead of a bare sign-in screen. The sign-in routes don't pass through here, so a fresh
  // sign-in or sign-up still works and replaces the cookie.
  if (!me) throw new HttpError(401, "Akun kamu sudah dihapus admin DCM.", { code: "account_deleted" });
  if (me.status === "blocked") throw new HttpError(403, "Akun kamu diblokir admin DCM.", { code: "blocked" });
  // Issued before a logout, a password change or an admin reset: no longer valid.
  if (epoch !== (me.sessionEpoch || 0)) return null;
  if (adminEmails(c.env).includes(me.email) && me.role !== "admin") me = { ...me, role: "admin" };
  if (needsRefresh(session)) await startSession(c, me);
  c.set("store", store);
  return me;
}

const MINUTE = 60_000;

function limits(c: C) {
  return limiter(isLocalhost(c.req.url) ? null : new URL(c.req.url).origin);
}

async function guard(c: C, key: string, max: number, windowMs: number, message: string) {
  const lim = limits(c);
  if (await lim.over(key, max)) throw new HttpError(429, message, { code: "rate_limited" });
  await lim.hit(key, windowMs);
}

const auth = async (c: C, next: () => Promise<void>) => {
  const me = await currentUser(c);
  if (!me) throw new HttpError(401, "Silakan masuk dulu.", { code: "unauthenticated" });
  // Every change is a Google Sheets write, and the sheet takes 60 a minute for everyone together.
  // Photo uploads go to R2 instead and have their own limit.
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method) && !c.req.path.startsWith("/api/photos")) {
    await guard(c, `write|${me.id}`, me.role === "admin" ? 300 : 60, 10 * MINUTE, "Terlalu banyak perubahan dalam waktu singkat. Tunggu beberapa menit, lalu coba lagi.");
  }
  c.set("me", me);
  await next();
  kickReminders(c);
};

const admin = async (c: C, next: () => Promise<void>) => {
  if (c.get("me").role !== "admin") throw new HttpError(403, "Khusus admin DCM.");
  await next();
};

/** A PJ still waiting for approval may only finish their profile, set a password and sign out. */
const approved = async (c: C, next: () => Promise<void>) => {
  if (awaitingApproval(c.get("me"))) throw new HttpError(403, "Akun kamu masih menunggu persetujuan admin DCM.", { code: "pending_approval" });
  await next();
};

function needsProfile(u: User): boolean {
  if (!u.name.trim()) return true;
  if (u.role === "admin") return false;
  return !u.department;
}

/**
 * Whether an account has a password. One set a moment ago may not be in this data centre's
 * cache yet, so a miss reads the sheet again before saying no.
 */
async function hasPassword(store: Store, id: string, snap?: Snapshot): Promise<boolean> {
  const has = (s: Snapshot) => s.credentials.some((cr) => cr.item.id === id);
  if (has(snap ?? (await store.snapshot()))) return true;
  return has(await store.snapshot("recent"));
}

const NAME_TAKEN = "Nama ini sudah dipakai akun lain. Tambahkan nama belakang atau inisial.";

/** Names are the sign-in id and show on requests and comments, so no two accounts share one. */
function nameTaken(snap: Snapshot, name: string, exceptId = ""): boolean {
  const key = nameKey(name);
  return snap.users.some((u) => u.item.id !== exceptId && nameKey(u.item.name) === key);
}

/** What the settings look like to this person: the import sheet is for admins, the WhatsApp group for approved accounts. */
function visibleSettings(settings: AppSettings, me: User): AppSettings {
  if (me.role === "admin") return settings;
  return { ...settings, org: { ...settings.org, sheetUrl: "", waGroupUrl: me.status === "active" ? settings.org.waGroupUrl : "" } };
}

function clientIp(c: C): string {
  return c.req.header("cf-connecting-ip") ?? "local";
}

// ---------------------------------------------------------------------------
// Public

app.get("/config", async (c) => {
  const storeReady = sheetsConfigured(c.env) || devLoginEnabled(c.env, c.req.url);
  // Sign-up picks a division before there is a session, so the active names are public.
  let departments: string[] = [];
  if (storeReady) {
    try {
      const snap = await (await getStore(c.env, c.req.url)).snapshot();
      departments = snap.departments.filter((d) => d.active).map((d) => d.name);
    } catch {
      /* the form says the list could not load */
    }
  }
  const config: AppConfig = {
    googleClientId: c.env.GOOGLE_CLIENT_ID ?? "",
    devLogin: devLoginEnabled(c.env, c.req.url),
    storeReady,
    appName: APP_NAME,
    departments,
    pushKey: vapidKeys(c.env) ? c.env.VAPID_PUBLIC_KEY! : "",
  };
  return c.json(config);
});

app.get("/health", async (c) => {
  const store = await getStore(c.env, c.req.url);
  await store.snapshot();
  return c.json({ ok: true, store: store.kind });
});

/**
 * @param opts.approved New accounts start `pending` (a waiting screen, see `approved`) unless this is set: admins
 * from ADMIN_EMAILS, and the local test login.
 */
async function loginUser(c: C, identity: { email: string; name: string; picture: string }, opts: { role?: User["role"]; approved?: boolean } = {}) {
  const store = await getStore(c.env, c.req.url);
  const isBootstrapAdmin = adminEmails(c.env).includes(identity.email);
  const user = await store.findOrCreateUser(identity.email, () => ({
    email: identity.email,
    name: identity.name,
    role: isBootstrapAdmin || opts.role === "admin" ? "admin" : "requester",
    status: isBootstrapAdmin || opts.approved ? "active" : "pending",
    sessionEpoch: 0,
    department: "",
    phone: "",
    avatarUrl: identity.picture,
    teamRoles: [],
    picDepartments: [],
    lastLoginAt: nowIso(),
  }));
  if (user.status === "blocked") throw new HttpError(403, "Akun kamu diblokir admin DCM.", { code: "blocked" });
  const lastLogin = Date.parse(user.lastLoginAt || "1970-01-01");
  const promote = isBootstrapAdmin && user.role !== "admin";
  const refreshAvatar = identity.picture && identity.picture !== user.avatarUrl;
  let saved = user;
  if (promote || refreshAvatar || !user.name || Date.now() - lastLogin > 3_600_000) {
    saved = await store.updateUser(user.id, null, (cur) => ({
      next: {
        ...cur,
        role: promote ? "admin" : cur.role,
        status: promote && cur.status === "pending" ? "active" : cur.status,
        name: cur.name || identity.name,
        avatarUrl: identity.picture || cur.avatarUrl,
        lastLoginAt: nowIso(),
      },
    }));
  }
  await startSession(c, saved);
  return c.json({ me: saved, needsProfile: needsProfile(saved) });
}

app.post("/auth/google", async (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, "Login Google belum dikonfigurasi (GOOGLE_CLIENT_ID).");
  const { credential } = await jsonObject(c);
  if (!credential || typeof credential !== "string" || credential.length > 4096) throw new HttpError(400, "Token Google kosong.");
  // Generous, since a whole office shares one address, but a script can't create accounts at will.
  await guard(c, `google|${clientIp(c)}`, 60, 15 * MINUTE, "Terlalu banyak percobaan masuk dari jaringan ini. Coba lagi dalam 15 menit.");
  const identity = await verifyGoogleIdToken(credential, clientId);
  return loginUser(c, identity);
});

app.post("/auth/dev", async (c) => {
  if (!devLoginEnabled(c.env, c.req.url)) throw new HttpError(404, "Endpoint tidak ditemukan.");
  const { email, name, role, demo } = await jsonObject(c);
  if (demo === "pj") {
    // The ready-made PJ with sample requests, for trying the PJ side without setting one up.
    const user = await ensureDemoPj(await getStore(c.env, c.req.url));
    await startSession(c, user);
    return c.json({ me: user, needsProfile: needsProfile(user) });
  }
  const clean = String(email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new HttpError(400, "E-mail tidak valid.");
  return loginUser(c, { email: clean, name: String(name ?? "").trim().slice(0, 80), picture: "" }, { role: role === "admin" ? "admin" : "requester", approved: true });
});

// Name and password. Sign-up asks for the division too and makes a PJ; admins promote in Pengguna.

app.post("/auth/signup", async (c) => {
  const input = await body(c, signUpSchema);
  // Every attempt counts, taken names included, so sign-up can't be used to list who has an account.
  await guard(c, `signup|${clientIp(c)}`, 20, 60 * MINUTE, "Terlalu banyak pendaftaran dari jaringan ini. Coba lagi dalam satu jam.");
  const store = await getStore(c.env, c.req.url);
  const snap = await store.snapshot();
  const dept = snap.departments.find((d) => d.active && d.name.toLowerCase() === input.department.toLowerCase());
  if (!dept) throw new HttpError(400, "Pilih divisi dari daftar.", { fields: { department: "Pilih divisi dari daftar." } });
  // Checked here on the cached copy to skip the costly hash, and again under the lock below.
  if (nameTaken(snap, input.name)) throw new HttpError(409, NAME_TAKEN, { fields: { name: NAME_TAKEN } });
  const user = await store.createAccount(
    {
      email: "",
      name: input.name.replace(/\s+/g, " "),
      role: "requester",
      // Approved by an admin in Pengguna before they see their division's requests.
      status: "pending",
      sessionEpoch: 0,
      department: dept.name,
      phone: "",
      avatarUrl: "",
      teamRoles: [],
      picDepartments: [],
      lastLoginAt: nowIso(),
    },
    await hashPassword(input.password),
    (fresh) => nameTaken(fresh, input.name),
  );
  await startSession(c, user);
  notify(c, store, (s) => pendingAccountMessages(user, usersOf(s)));
  return c.json({ me: user, needsProfile: needsProfile(user) }, 201);
});

app.post("/auth/password", async (c) => {
  const input = await body(c, signInSchema);
  const key = nameKey(input.name);
  const ip = clientIp(c);
  const lim = limits(c);
  const WINDOW = 15 * MINUTE;
  // Failures count three ways: this name from this address, this address across names (spraying
  // one password over many names), and this name across addresses (a botnet on one account).
  const pairKey = `signin|${key}|${ip}`;
  const ipKey = `signin-ip|${ip}`;
  const nameLimitKey = `signin-name|${key}`;
  if ((await lim.over(pairKey, 6)) || (await lim.over(ipKey, 30))) throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi dalam 15 menit.", { code: "rate_limited" });
  if (await lim.over(nameLimitKey, 20)) throw new HttpError(429, "Terlalu banyak percobaan masuk ke akun ini. Coba lagi dalam 15 menit.", { code: "rate_limited" });
  const store = await getStore(c.env, c.req.url);
  let snap = await store.snapshot();
  let candidates = snap.users.filter((u) => nameKey(u.item.name) === key);
  // A brand-new account may not be in this data centre's cache yet. A recent read, not a forced
  // one: made-up names must not cost a Sheets request each.
  if (!candidates.some((u) => snap.credentials.some((cr) => cr.item.id === u.item.id))) {
    snap = await store.snapshot("recent");
    candidates = snap.users.filter((u) => nameKey(u.item.name) === key);
  }
  let user: User | null = null;
  for (const cand of candidates) {
    const cred = snap.credentials.find((cr) => cr.item.id === cand.item.id);
    if (cred && (await verifyPassword(input.password, cred.item.hash))) {
      user = cand.item;
      break;
    }
  }
  if (!user) {
    if (!candidates.length) await verifyPassword(input.password, undefined);
    await Promise.all([lim.hit(pairKey, WINDOW), lim.hit(ipKey, WINDOW), lim.hit(nameLimitKey, WINDOW)]);
    throw new HttpError(401, "Nama atau kata sandi salah.", { code: "bad_credentials" });
  }
  await Promise.all([lim.clear(pairKey), lim.clear(nameLimitKey)]);
  if (user.status === "blocked") throw new HttpError(403, "Akun kamu diblokir admin DCM.", { code: "blocked" });
  let saved = user;
  if (Date.now() - Date.parse(user.lastLoginAt || "1970-01-01") > 3_600_000) {
    saved = await store.updateUser(user.id, null, (cur) => ({ next: { ...cur, lastLoginAt: nowIso() } }));
  }
  if (adminEmails(c.env).includes(saved.email) && saved.role !== "admin") saved = { ...saved, role: "admin" };
  await startSession(c, saved);
  return c.json({ me: saved, needsProfile: needsProfile(saved) });
});

app.post("/auth/logout", async (c) => {
  // Ends every session of the account, so a copy of this cookie stops working too. Only a cookie
  // that is still current can do that, so one cookie can't be replayed to keep raising the epoch.
  try {
    const session = await readSession(sessionSecret(c.env.SESSION_SECRET), getCookie(c, COOKIE));
    if (session) {
      const store = await getStore(c.env, c.req.url);
      const user = (await store.snapshot()).users.find((u) => u.item.id === session.uid)?.item;
      if (user && (session.ep ?? 0) === (user.sessionEpoch || 0)) await endSessions(store, user.id);
    }
  } catch (err) {
    // The cookie is cleared below either way.
    console.error(err);
  }
  c.header("set-cookie", clearCookieHeader(secure(c)), { append: true });
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Signed-in

app.use("/bootstrap", auth);
app.use("/me", auth);
app.use("/me/*", auth);
app.use("/requests", auth, approved);
app.use("/requests/*", auth, approved);
app.use("/calendar", auth, approved);
app.use("/activity", auth, approved);
// Notifications need only a sign-in: someone waiting for approval can turn them on to hear when it comes.
app.use("/push/*", auth);
app.use("/photos", auth, approved);
app.use("/photos/*", auth, approved);
app.use("/users", auth, admin);
app.use("/users/*", auth, admin);
app.use("/settings", auth, admin);
app.use("/departments", auth, admin);
app.use("/programs", auth, admin);
app.use("/import/*", auth, admin);
app.use("/matrix", auth, admin);
app.use("/matrix/*", auth, admin);
// Tracker Proker: active DCM admins only, for reads too. Requesters get 403 and no data.
app.use(PROKER_BASE, auth, approved, dcmAdmin);
app.use(`${PROKER_BASE}/*`, auth, approved, dcmAdmin);
registerProkerRoutes(app, body);

app.get("/bootstrap", async (c) => {
  const me = c.get("me");
  const store = c.get("store");
  const snap = await store.snapshot();
  const data: Bootstrap = {
    me,
    needsProfile: needsProfile(me),
    needsPassword: !(await hasPassword(store, me.id, snap)),
    departments: snap.departments.filter((d) => d.active || me.role === "admin"),
    programs: snap.programs.filter((p) => p.active || me.role === "admin"),
    // Anyone can sign up, so the team's names and phone numbers wait for an admin's approval.
    team: awaitingApproval(me)
      ? []
      : snap.users
          .map((u) => u.item)
          .filter((u) => u.role === "admin" && u.status === "active")
          .map((u) => toPublicUser(u, true)),
    settings: visibleSettings(snap.settings, me),
    store: c.get("store").kind,
    today: todayWIB(),
    serviceAccountEmail: me.role === "admin" ? serviceAccountEmail(c.env.GOOGLE_SERVICE_ACCOUNT) : undefined,
    pendingUsers: me.role === "admin" ? snap.users.filter((u) => u.item.status === "pending").length : undefined,
  };
  kickSync(c, 60_000);
  return c.json(data);
});

app.patch("/me", async (c) => {
  const me = c.get("me");
  const input = await body(c, profileSchema);
  const store = c.get("store");
  const snap = await store.snapshot();
  let department = input.department;
  if (me.role === "admin") {
    department = snap.departments.find((d) => d.name.toLowerCase() === input.department.toLowerCase())?.name ?? input.department;
  } else if (input.department.toLowerCase() !== me.department.toLowerCase()) {
    // A division decides whose requests a PJ can read, so a PJ picks it once and admins change it after.
    if (me.department) {
      const msg = "Divisi hanya bisa diganti admin DCM. Minta admin mengubahnya di Pengguna.";
      throw new HttpError(403, msg, { fields: { department: msg } });
    }
    const dept = snap.departments.find((d) => d.active && d.name.toLowerCase() === input.department.toLowerCase());
    if (!dept) throw new HttpError(400, "Pilih divisi dari daftar.", { fields: { department: "Pilih divisi dari daftar." } });
    department = dept.name;
  } else {
    department = me.department;
  }
  const phone = input.phone ? normalizePhone(input.phone) : "";
  const saved = await store.updateUser(me.id, null, (cur, ctx) => {
    // Checked when the name changes and while the profile is being completed (a Google name may
    // match someone else's), so accounts that already share a name aren't forced to rename.
    if ((nameKey(input.name) !== nameKey(cur.name) || needsProfile(cur)) && nameTaken(ctx.snapshot, input.name, cur.id)) {
      throw new HttpError(409, NAME_TAKEN, { fields: { name: NAME_TAKEN } });
    }
    // `me` may be a moment old. An admin's move saved since then stands: this form can't undo it.
    return { next: { ...cur, name: input.name, department: cur.role === "admin" ? department : cur.department || department, phone: phone ?? "" } };
  });
  // A Google account names its division here, after sign-in: that is when it is ready for approval.
  if (saved.status === "pending" && !me.department && saved.department) notify(c, store, (s) => pendingAccountMessages(saved, usersOf(s)));
  return c.json({ me: saved, needsProfile: needsProfile(saved) });
});

/** Sets a password, so an account made with Google can also sign in with name and password. */
app.post("/me/password", async (c) => {
  const me = c.get("me");
  const input = await body(c, passwordChangeSchema);
  const store = c.get("store");
  const snap = await store.snapshot("recent");
  const cred = snap.credentials.find((cr) => cr.item.id === me.id);
  // A stolen session must not be able to guess the old password at will.
  const key = `change|${me.id}`;
  const lim = limits(c);
  if (cred) {
    if (await lim.over(key, 6)) throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi 15 menit lagi.", { code: "rate_limited" });
    if (!(await verifyPassword(input.current ?? "", cred.item.hash))) {
      await lim.hit(key, 15 * MINUTE);
      throw new HttpError(400, "Kata sandi lama salah.", { fields: { current: "Kata sandi lama salah." } });
    }
    await lim.clear(key);
  }
  await store.setPassword(me.id, await hashPassword(input.next));
  // Every other device signs out; this one gets a new cookie and stays in.
  await startSession(c, await endSessions(store, me.id));
  return c.json({ ok: true });
});

app.get("/me/password", async (c) => {
  return c.json({ hasPassword: await hasPassword(c.get("store"), c.get("me").id) });
});

// ---- requests -------------------------------------------------------------

app.get("/requests", async (c) => {
  const me = c.get("me");
  const scope = c.req.query("scope") ?? (me.role === "admin" ? "all" : "mine");
  const snap = await c.get("store").snapshot();
  let items = snap.requests.map((r) => r.item);
  if (scope === "mine") items = items.filter((r) => isOwner(r, me));
  else if (scope === "department") {
    if (!me.department) return c.json({ items: [] });
    items = items.filter((r) => r.department === me.department && canView(r, me));
  } else if (me.role !== "admin") throw new HttpError(403, "Khusus admin DCM.");
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  kickSync(c, 60_000);
  return c.json({ items: items.map((r) => summarize(r, me.role === "admin" || isOwner(r, me))) });
});

app.post("/requests", async (c) => {
  const me = c.get("me");
  if (needsProfile(me)) throw new HttpError(400, "Lengkapi profil dulu.", { code: "needs_profile" });
  const input = await body(c, requestInputSchema);
  await checkNewPhotos(c.env.PHOTOS, me, input.slides);
  const item = await createRequest(c.get("store"), me, input);
  kickSync(c, 0);
  notify(c, c.get("store"), (s) => requestMessages(null, item, me, usersOf(s)));
  return c.json({ item }, 201);
});

app.get("/requests/:id", async (c) => {
  const me = c.get("me");
  const store = c.get("store");
  const snap = await store.snapshot();
  const item = snap.requests.find((r) => r.item.id === c.req.param("id"))?.item;
  if (!item || !canView(item, me)) throw new HttpError(404, "Request tidak ditemukan.");
  const activity = await store.activityFor(item.id);
  const full = me.role === "admin" || isOwner(item, me);
  return c.json({
    item: full ? item : { ...item, requesterEmail: "" },
    activity,
    actions: availableActions(item, me),
    canEdit: canEdit(item, me),
    canComment: full,
  });
});

app.patch("/requests/:id", async (c) => {
  const input = await body(c, requestPatchSchema);
  const store = c.get("store");
  const before = (await store.snapshot("recent")).requests.find((r) => r.item.id === c.req.param("id"))?.item ?? null;
  if (input.slides) await checkNewPhotos(c.env.PHOTOS, c.get("me"), input.slides, before);
  const item = await patchRequest(store, c.get("me"), c.req.param("id"), input);
  kickSync(c, 0);
  if (before) notify(c, store, (s) => requestMessages(before, item, c.get("me"), usersOf(s)));
  return c.json({ item });
});

// ---------------------------------------------------------------------------
// Push notifications

/** One row per browser: the same endpoint signing in again updates it. */
const deviceId = async (endpoint: string) => (await sha256Hex(endpoint)).slice(0, 32);

/** Saves this browser's subscription for the signed-in account. The app sends it every time it opens. */
app.post("/push/devices", async (c) => {
  if (!vapidKeys(c.env)) throw new HttpError(503, "Notifikasi belum disiapkan di server.");
  const input = await body(c, pushDeviceSchema);
  if (!isPushEndpoint(input.endpoint)) throw new HttpError(400, "Browser ini memakai layanan notifikasi yang belum didukung.");
  if (!(await validPushKeys(input.keys))) throw new HttpError(400, "Kunci notifikasi tidak valid.");
  await c.get("store").savePushDevice({
    id: await deviceId(input.endpoint),
    userId: c.get("me").id,
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    device: input.device,
  });
  return c.json({ ok: true });
});

app.delete("/push/devices", async (c) => {
  const { endpoint } = await body(c, pushEndpointSchema);
  await c.get("store").removePushDevices([await deviceId(endpoint)], c.get("me").id);
  return c.json({ ok: true });
});

/** Sends one notification to this browser, so the person sees it work right after turning it on. */
app.post("/push/test", async (c) => {
  const keys = vapidKeys(c.env);
  if (!keys) throw new HttpError(503, "Notifikasi belum disiapkan di server.");
  const { endpoint } = await body(c, pushEndpointSchema);
  const store = c.get("store");
  const id = await deviceId(endpoint);
  const device = (await store.snapshot("recent")).pushDevices.find((d) => d.item.id === id && d.item.userId === c.get("me").id)?.item;
  if (!device) throw new HttpError(404, "Perangkat ini belum terdaftar. Matikan lalu nyalakan lagi notifikasinya.");
  const status = await sendPush(device, { title: "Notifikasi sudah aktif", body: "Kabar soal request akan muncul di perangkat ini.", url: "/", tag: "test" }, keys);
  if (status === 404 || status === 410) {
    await store.removePushDevices([id]);
    throw new HttpError(410, "Langganan notifikasi di perangkat ini sudah kedaluwarsa. Nyalakan lagi notifikasinya.");
  }
  if (status >= 400) throw new HttpError(502, `Layanan notifikasi menolak pesannya (${status}). Coba lagi nanti.`);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Slide photos (R2)

app.post("/photos", async (c) => {
  const me = c.get("me");
  const bucket = c.env.PHOTOS;
  if (!bucket) throw new HttpError(503, "Upload foto belum disiapkan di server.");
  await guard(c, `photo|${me.id}`, me.role === "admin" ? 300 : 60, 10 * MINUTE, "Terlalu banyak foto dalam waktu singkat. Tunggu beberapa menit, lalu coba lagi.");
  // The body is the small copy (x-preview-size bytes, maybe none) followed by the original.
  const previewSize = Number(c.req.header("x-preview-size") ?? "0");
  if (!Number.isInteger(previewSize) || previewSize < 0 || previewSize > PREVIEW_MAX_BYTES) throw new HttpError(400, "Pratinjau foto tidak valid.");
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  const original = bytes.subarray(previewSize);
  if (!original.length) throw new HttpError(400, "File fotonya kosong.");
  if (original.length > PHOTO_MAX_BYTES) throw new HttpError(413, "Foto maksimal 15 MB.");
  const type = sniffImage(original);
  if (!type) throw new HttpError(415, "File ini bukan foto. Pakai JPG, PNG, WebP, atau HEIC.");
  const preview = previewSize ? bytes.subarray(0, previewSize) : null;
  const previewType = preview ? sniffImage(preview) : null;
  if (preview && previewType !== "image/jpeg" && previewType !== "image/webp") throw new HttpError(400, "Pratinjau foto tidak valid.");
  const id = newId();
  const name = cleanPhotoName(c.req.header("x-photo-name"));
  const customMetadata = { owner: me.id, name };
  await bucket.put(photoKey(id), original, { httpMetadata: { contentType: type }, customMetadata });
  if (preview && previewType) await bucket.put(previewKey(id), preview, { httpMetadata: { contentType: previewType }, customMetadata });
  return c.json({ photo: { id, name, size: original.length, type, preview: !!preview } }, 201);
});

app.get("/photos/:id", async (c) => {
  const me = c.get("me");
  const bucket = c.env.PHOTOS;
  const id = c.req.param("id");
  const missing = new HttpError(404, "Foto tidak ditemukan.");
  if (!bucket || !PHOTO_ID.test(id)) throw missing;
  const head = await bucket.head(photoKey(id));
  if (!head || !canSeePhoto(id, head.customMetadata?.owner, me, await c.get("store").snapshot())) throw missing;
  const obj = (c.req.query("v") === "preview" ? await bucket.get(previewKey(id)) : null) ?? (await bucket.get(photoKey(id)));
  if (!obj) throw missing;
  const name = wellFormed(head.customMetadata?.name ?? "") || "foto";
  const headers = new Headers({
    "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream",
    "content-length": String(obj.size),
    // A photo never changes under its id. Private: it is only for people who may see it.
    "cache-control": "private, max-age=31536000, immutable",
    "content-disposition": `${c.req.query("download") ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(name)}`,
    "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  });
  return new Response(obj.body, { headers });
});

app.post("/requests/:id/actions", async (c) => {
  const input = await body(c, actionSchema);
  const store = c.get("store");
  const before = (await store.snapshot("recent")).requests.find((r) => r.item.id === c.req.param("id"))?.item ?? null;
  const item = await runAction(store, c.get("me"), c.req.param("id"), input);
  kickSync(c, 0);
  if (before) notify(c, store, (s) => requestMessages(before, item, c.get("me"), usersOf(s), input.note));
  return c.json({ item });
});

app.post("/requests/:id/comments", async (c) => {
  const { message } = await body(c, commentSchema);
  const activity = await addComment(c.get("store"), c.get("me"), c.req.param("id"), message);
  notify(c, c.get("store"), (s) => {
    const req = s.requests.find((r) => r.item.id === activity.requestId)?.item;
    return req ? commentMessages(req, c.get("me"), message, usersOf(s)) : [];
  });
  return c.json({ activity }, 201);
});

app.get("/calendar", async (c) => {
  const me = c.get("me");
  const today = todayWIB();
  const from = c.req.query("from") ?? addMonths(monthStart(today), -1);
  const to = c.req.query("to") ?? addMonths(monthStart(today), 2);
  if (!isDate(from) || !isDate(to)) throw new HttpError(400, "Rentang tanggal tidak valid.");
  const snap = await c.get("store").snapshot();
  const items: CalendarItem[] = snap.requests
    .map((r) => r.item)
    .filter((r) => r.publishDate && r.status !== "cancelled" && r.status !== "rejected")
    .filter((r) => r.publishDate <= to && (r.publishEnd || r.publishDate) >= from)
    // Other divisions' plans are for approved accounts.
    .filter((r) => me.role === "admin" || me.status === "active" || isOwner(r, me))
    .map((r) => ({
      id: r.id,
      code: r.code,
      title: r.title,
      department: r.department,
      format: r.format,
      kind: r.kind,
      publishDate: r.publishDate,
      publishEnd: r.publishEnd,
      publishTime: r.publishTime,
      status: r.status,
      mine: me.role === "admin" || isOwner(r, me) || r.department === me.department,
    }));
  return c.json({ items, from, to });
});

app.get("/activity", async (c) => {
  const me = c.get("me");
  const store = c.get("store");
  const snap = await store.snapshot();
  const visible = new Map(snap.requests.map((r) => r.item).filter((r) => canView(r, me)).map((r) => [r.id, r]));
  const items: ActivityFeedItem[] = (await store.recentActivity(80))
    .filter((a) => visible.has(a.requestId))
    .slice(0, 30)
    .map((a) => ({ ...a, requestTitle: visible.get(a.requestId)?.title ?? "", requestCode: visible.get(a.requestId)?.code ?? "" }));
  return c.json({ items });
});

// ---- admin: users ---------------------------------------------------------

app.get("/users", async (c) => {
  const snap = await c.get("store").snapshot();
  const withPassword = new Set(snap.credentials.map((cr) => cr.item.id));
  const items = snap.users
    .map((u) => ({ ...u.item, hasPassword: withPassword.has(u.item.id) })).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "admin" ? -1 : 1));
  return c.json({ items });
});

app.post("/users", async (c) => {
  const input = await body(c, inviteSchema);
  if (input.role === "requester" && !input.department) throw new HttpError(400, "Pilih divisinya dulu.", { fields: { department: "Pilih divisinya dulu." } });
  const user = await c.get("store").createUser({
    email: input.email,
    name: input.name,
    role: input.role,
    status: "active",
    department: input.department,
    phone: "",
    avatarUrl: "",
    teamRoles: input.role === "admin" ? input.teamRoles : [],
    picDepartments: input.role === "admin" ? input.picDepartments : [],
    lastLoginAt: "",
    sessionEpoch: 0,
  }, (fresh) => {
    if (nameTaken(fresh, input.name)) throw new HttpError(409, NAME_TAKEN, { fields: { name: NAME_TAKEN } });
  });
  return c.json({ item: user }, 201);
});

app.patch("/users/:id", async (c) => {
  const me = c.get("me");
  const input = await body(c, userUpdateSchema);
  const id = c.req.param("id");
  const store = c.get("store");
  let before: User | null = null;
  const saved = await store.updateUser(id, input.version, (cur, { snapshot }) => {
    before = cur;
    if (cur.id === me.id && (input.role === "requester" || input.status === "blocked")) {
      throw new HttpError(400, "Kamu tidak bisa menurunkan atau memblokir akunmu sendiri.");
    }
    if (cur.role === "admin" && (input.role === "requester" || input.status === "blocked")) {
      const admins = snapshot.users.filter((u) => u.item.role === "admin" && u.item.status === "active" && u.item.id !== cur.id);
      if (!admins.length) throw new HttpError(400, "Minimal harus ada satu admin aktif.");
    }
    if (input.role === "requester" && adminEmails(c.env).includes(cur.email)) {
      throw new HttpError(400, "E-mail ini terdaftar di ADMIN_EMAILS. Hapus dulu dari pengaturan Cloudflare.");
    }
    if (input.name !== undefined && nameKey(input.name) !== nameKey(cur.name) && nameTaken(snapshot, input.name, cur.id)) {
      throw new HttpError(409, NAME_TAKEN, { fields: { name: NAME_TAKEN } });
    }
    const phone = input.phone === undefined ? cur.phone : input.phone ? (normalizePhone(input.phone) ?? cur.phone) : "";
    const role = input.role ?? cur.role;
    // Making someone an admin approves them too.
    const status = input.status ?? (role === "admin" && cur.status === "pending" ? "active" : cur.status);
    const department = input.department ?? cur.department;
    // The division decides whose requests a PJ reads, so it is known before the account opens.
    if (role !== "admin" && status === "active" && cur.status !== "active" && !department) {
      const msg = "Akun ini belum punya divisi. Pilih divisinya dulu, lalu setujui.";
      throw new HttpError(400, msg, { fields: { department: msg } });
    }
    return {
      next: {
        ...cur,
        name: input.name ?? cur.name,
        role,
        status,
        // A block also ends the sessions that are open now, so unblocking later doesn't revive them.
        sessionEpoch: status === "blocked" && cur.status !== "blocked" ? (cur.sessionEpoch || 0) + 1 : cur.sessionEpoch || 0,
        department,
        phone,
        teamRoles: role === "admin" ? (input.teamRoles ?? cur.teamRoles) : [],
        picDepartments: role === "admin" ? (input.picDepartments ?? cur.picDepartments) : [],
      },
    };
  });
  const was = before as User | null;
  const isActiveAdmin = (u: User) => u.role === "admin" && u.status === "active";
  // The check above can't see a demotion saved at the same moment, such as two admins demoting
  // each other. Look again after the write, and undo this one if it left the app without an admin.
  if (was && isActiveAdmin(was) && !isActiveAdmin(saved) && !usersOf(await store.snapshot(true)).some(isActiveAdmin)) {
    const { role, status, teamRoles, picDepartments } = was;
    await store.updateUser(id, null, (cur) => ({ next: { ...cur, role, status, teamRoles, picDepartments } }));
    throw new HttpError(409, "Minimal harus ada satu admin aktif, jadi perubahan ini dibatalkan. Muat ulang lalu coba lagi.", { code: "conflict" });
  }
  if (saved.status === "blocked" && was?.status !== "blocked") await store.forgetUserDevices(id);
  if (was?.status === "pending" && saved.status === "active") notify(c, store, () => approvedMessages(saved, me));
  return c.json({ item: saved });
});

/**
 * Admin: removes an account for good. Its requests and activity stay, under the name they were saved
 * with. A Google account that signs in again starts over as a new account waiting for approval.
 */
app.delete("/users/:id", async (c) => {
  const me = c.get("me");
  const { version } = await body(c, userDeleteSchema);
  await c.get("store").deleteUser(c.req.param("id"), version, (cur, { snapshot }) => {
    if (cur.id === me.id) throw new HttpError(400, "Kamu tidak bisa menghapus akunmu sendiri.");
    if (adminEmails(c.env).includes(cur.email)) {
      throw new HttpError(400, "E-mail ini terdaftar di ADMIN_EMAILS. Hapus dulu dari pengaturan Cloudflare.");
    }
    if (cur.role === "admin" && cur.status === "active") {
      const others = snapshot.users.filter((u) => u.item.role === "admin" && u.item.status === "active" && u.item.id !== cur.id);
      if (!others.length) throw new HttpError(400, "Minimal harus ada satu admin aktif.");
    }
  });
  return c.json({ ok: true });
});

/** Admin: a new one-time password for someone who forgot theirs. Shown once, never stored in plain text. */
app.post("/users/:id/password", async (c) => {
  const store = c.get("store");
  const id = c.req.param("id");
  const snap = await store.snapshot();
  if (!snap.users.some((u) => u.item.id === id)) throw new HttpError(404, "Akun tidak ditemukan.");
  const password = temporaryPassword();
  await store.setPassword(id, await hashPassword(password));
  // Someone who forgot a password may have lost a device too: every open session ends.
  await endSessions(store, id);
  return c.json({ password });
});

// ---- admin: settings ------------------------------------------------------

app.put("/settings", async (c) => {
  const me = c.get("me");
  const raw = await jsonObject(c);
  const store = c.get("store");
  if (raw.policy !== undefined) await store.saveSetting("policy", normalizePolicy(raw.policy), me.email);
  if (raw.org !== undefined) {
    const parsed = orgSchema.safeParse({ ...DEFAULT_ORG, ...(raw.org && typeof raw.org === "object" ? raw.org : {}) });
    if (!parsed.success) throw new HttpError(400, "Periksa data organisasi.", { fields: fieldErrors(parsed.error) });
    await store.saveSetting("org", parsed.data, me.email);
  }
  return c.json({ settings: (await store.snapshot()).settings });
});

function slug(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .slice(0, 32) || newId().slice(0, 8)
  );
}

app.put("/departments", async (c) => {
  const list = await body(c, departmentListSchema);
  const used = new Set<string>();
  const items: Department[] = list.map((d, i) => {
    let id = d.id || slug(d.name);
    while (used.has(id)) id = `${id}-${i}`;
    used.add(id);
    return { id, name: d.name, aliases: d.aliases, active: d.active, sort: i + 1 };
  });
  const names = new Set(items.map((d) => d.name.toLowerCase()));
  if (names.size !== items.length) throw new HttpError(400, "Nama divisi tidak boleh kembar.");
  await c.get("store").replaceDepartments(items);
  return c.json({ items });
});

app.put("/programs", async (c) => {
  const list = await body(c, programListSchema);
  const items: Program[] = list.map((p) => ({ ...p, id: p.id || newId().slice(0, 12) }));
  await c.get("store").replacePrograms(items);
  return c.json({ items });
});

// ---- admin: import ----------------------------------------------------------

app.post("/import/sheet", async (c) => {
  const { url } = await jsonObject(c);
  const id = spreadsheetIdFrom(String(url ?? ""));
  if (!id) throw new HttpError(400, "Tempel link Google Sheets yang valid.");
  if (!c.env.GOOGLE_SERVICE_ACCOUNT) throw new HttpError(503, "Impor dari Google Sheets butuh service account. Pakai upload .xlsx dulu.");
  const api = sheetsApiFor(c.env);
  const meta = (await api.meta(id, "sheets.properties(title,gridProperties(rowCount))")) as {
    sheets?: Array<{ properties?: { title?: string; gridProperties?: { rowCount?: number } } }>;
  };
  const tabs = (meta.sheets ?? [])
    .map((s) => ({ title: s.properties?.title ?? "", rows: s.properties?.gridProperties?.rowCount ?? 1000 }))
    .filter((t) => isImportTab(t.title));
  if (!tabs.length) throw new HttpError(400, "Tidak ada tab Request atau LIST PROGRAM di spreadsheet ini.");
  const params = new URLSearchParams({
    includeGridData: "true",
    fields:
      "properties.title,sheets(properties(title),data(startRow,startColumn,rowData(values(formattedValue,effectiveValue,effectiveFormat.numberFormat.type,hyperlink,textFormatRuns.format.link.uri,chipRuns.chip.richLinkProperties.uri))))",
  });
  // Read each tab to its last row (a year of requests fits easily under the cap).
  for (const t of tabs) params.append("ranges", `'${t.title.replace(/'/g, "''")}'!A1:CZ${Math.min(Math.max(t.rows, 1), 3000)}`);
  const res = await api.getRaw(id, params);
  if (!res.ok) throw await api.toError(res);
  // Streamed through untouched: the browser parses it, the Worker stays within its CPU budget.
  return new Response(res.body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
});

app.post("/import/commit", async (c) => {
  const { rows } = await body(c, importCommitSchema);
  for (const r of rows) {
    if (!FORMAT_BY_CODE[r.format]) throw new HttpError(400, `Format "${r.format}" tidak dikenal.`);
  }
  const result = await importRows(c.get("store"), c.get("me"), rows);
  return c.json(result);
});

// ---- admin: Content Matrix sync ----------------------------------------------

app.get("/matrix", async (c) => {
  const snap = await c.get("store").snapshot();
  const { settings, status } = readSyncState(snap);
  return c.json({
    settings,
    status,
    sheetUrl: snap.settings.org.sheetUrl,
    serviceAccountEmail: serviceAccountEmail(c.env.GOOGLE_SERVICE_ACCOUNT),
    ready: !!c.env.GOOGLE_SERVICE_ACCOUNT && !!spreadsheetIdFrom(snap.settings.org.sheetUrl ?? ""),
  });
});

app.put("/matrix", async (c) => {
  const { enabled } = await jsonObject(c);
  if (typeof enabled !== "boolean") throw new HttpError(400, "Pilih nyala atau mati.");
  if (enabled) {
    const snap = await c.get("store").snapshot();
    if (!c.env.GOOGLE_SERVICE_ACCOUNT || !spreadsheetIdFrom(snap.settings.org.sheetUrl ?? "")) throw new HttpError(400, "Isi link Content Matrix dan service account Google dulu.");
  }
  const me = c.get("me");
  const value: SyncSettings = { enabled, at: nowIso(), by: me.name || me.email };
  await c.get("store").saveSetting(SYNC_KEY, value, me.email);
  if (enabled) kickSync(c, 0);
  return c.json({ settings: value });
});

app.post("/matrix/run", async (c) => {
  const { dryRun } = await jsonObject(c);
  if (!c.env.GOOGLE_SERVICE_ACCOUNT) throw new HttpError(503, "Sinkron butuh service account Google. Isi GOOGLE_SERVICE_ACCOUNT dulu.");
  const me = c.get("me");
  const status = await syncNow(sheetsApiFor(c.env), c.get("store"), c.req.url, {
    dryRun: dryRun === true,
    force: true,
    manual: true,
    actor: me.name || me.email,
  });
  return c.json({ status });
});
