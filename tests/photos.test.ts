// Slide photos through the real API, with an in-memory stand-in for the R2 bucket.
import { describe, expect, it } from "vitest";
import { app } from "../server/app";
import { addDays, todayWIB } from "../shared/dates";
import { sniffImage } from "../shared/photos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

class FakeR2 {
  objects = new Map<string, { bytes: Uint8Array; httpMetadata: { contentType?: string }; customMetadata: Record<string, string> }>();
  async put(key: string, value: ArrayBuffer | Uint8Array, opts: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> } = {}) {
    this.objects.set(key, { bytes: new Uint8Array(value), httpMetadata: opts.httpMetadata ?? {}, customMetadata: opts.customMetadata ?? {} });
    return {};
  }
  async head(key: string) {
    const o = this.objects.get(key);
    return o ? { size: o.bytes.length, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata } : null;
  }
  async get(key: string) {
    const o = this.objects.get(key);
    return o ? { size: o.bytes.length, httpMetadata: o.httpMetadata, customMetadata: o.customMetadata, body: new Response(o.bytes).body } : null;
  }
}

const bucket = new FakeR2();
const env = { SESSION_SECRET: "photo-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1", PHOTOS: bucket };
const BASE = "http://localhost:8788/api";

const jpeg = (size = 2048) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};
const webp = (size = 256) => {
  const b = new Uint8Array(size);
  b.set([..."RIFF"].map((ch) => ch.charCodeAt(0)), 0);
  b.set([..."WEBP"].map((ch) => ch.charCodeAt(0)), 8);
  return b;
};

class Client {
  cookie = "";
  constructor(private e: Record<string, unknown> = env) {}
  async raw(method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string> } = {}): Promise<Response> {
    const res = await app.fetch(
      new Request(BASE + path, {
        method,
        headers: { origin: "http://localhost:8788", ...(this.cookie ? { cookie: this.cookie } : {}), ...init.headers },
        body: init.body,
      }),
      this.e,
    );
    const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
    if (token !== undefined) this.cookie = token ? `dcm_session=${token}` : "";
    return res;
  }
  async call(method: string, path: string, body?: unknown): Promise<{ status: number; data: Json }> {
    const res = await this.raw(method, path, body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } });
    return { status: res.status, data: await res.json().catch(() => null) };
  }
  async upload(original: Uint8Array, preview: Uint8Array | null = null, name = "foto diri.jpg"): Promise<{ status: number; data: Json }> {
    const body = new Uint8Array((preview?.length ?? 0) + original.length);
    if (preview) body.set(preview);
    body.set(original, preview?.length ?? 0);
    const res = await this.raw("POST", "/photos", {
      body,
      headers: { "content-type": "application/octet-stream", "x-preview-size": String(preview?.length ?? 0), "x-photo-name": encodeURIComponent(name) },
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  }
  async pj(email: string, name: string, department: string) {
    await this.call("POST", "/auth/dev", { email });
    await this.call("PATCH", "/me", { name, department, phone: "" });
  }
}

const brief = (photos: Json[]) => ({
  kind: "content",
  service: "design",
  format: "ig_feed",
  title: "Profil anggota uji",
  program: "",
  department: "Ekraf",
  publishDate: addDays(todayWIB(), 40),
  publishEnd: "",
  publishTime: "",
  scheduleNote: "",
  slidesCount: 1,
  briefUrl: "",
  briefText: "",
  slides: [{ copy: "Halo, aku anggota uji", notes: "Pakai foto diri di kiri", ref: "", photos }],
  caption: "",
  assetsUrl: "",
  references: [],
  notes: "",
});

const owner = new Client();
const teammate = new Client();
const outsider = new Client();
const admin = new Client();
let photo: Json;

describe("slide photos", () => {
  it("signs people in", async () => {
    await owner.pj("pemilik@dcm.test", "Pemilik Foto", "Ekraf");
    await teammate.pj("rekan@dcm.test", "Rekan Ekraf", "Ekraf");
    await outsider.pj("luar@dcm.test", "Orang Risdik", "Risdik");
    expect((await admin.call("POST", "/auth/dev", { email: "admin.foto@dcm.test", role: "admin", name: "Admin Foto" })).status).toBe(200);
  });

  it("reads image types from the bytes", () => {
    expect(sniffImage(jpeg())).toBe("image/jpeg");
    expect(sniffImage(webp())).toBe("image/webp");
    expect(sniffImage(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBe(null);
  });

  it("refuses uploads that are not a signed-in person's photo", async () => {
    expect((await new Client().upload(jpeg())).status).toBe(401);
    const asJson = await owner.raw("POST", "/photos", { body: "{}", headers: { "content-type": "application/json" } });
    expect(asJson.status).toBe(415);
    const html = await owner.upload(new TextEncoder().encode("<html><body>bukan foto</body></html>"));
    expect(html.status).toBe(415);
    expect(html.data.error).toMatch(/bukan foto/);
    const badPreview = await owner.upload(jpeg(), new TextEncoder().encode("<svg onload=alert(1)>      "));
    expect(badPreview.status).toBe(400);
    const elsewhere = await owner.raw("POST", "/photos", { body: jpeg(), headers: { "content-type": "application/octet-stream", origin: "https://evil.example" } });
    expect(elsewhere.status).toBe(403);
  });

  it("stores the original and its small copy", async () => {
    const res = await owner.upload(jpeg(4096), webp(), "../Foto Diri.jpg");
    expect(res.status).toBe(201);
    photo = res.data.photo;
    expect(photo).toMatchObject({ name: "Foto Diri.jpg", size: 4096, type: "image/jpeg", preview: true });
    const original = await owner.raw("GET", `/photos/${photo.id}`);
    expect(original.status).toBe(200);
    expect(original.headers.get("content-type")).toBe("image/jpeg");
    expect(original.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(original.headers.get("content-disposition")).toBe(`inline; filename*=UTF-8''Foto%20Diri.jpg`);
    expect((await original.arrayBuffer()).byteLength).toBe(4096);
    const small = await owner.raw("GET", `/photos/${photo.id}?v=preview`);
    expect(small.headers.get("content-type")).toBe("image/webp");
    const download = await owner.raw("GET", `/photos/${photo.id}?download=1`);
    expect(download.headers.get("content-disposition")).toMatch(/^attachment;/);
  });

  it("shows an unattached photo to its uploader only", async () => {
    expect((await teammate.raw("GET", `/photos/${photo.id}`)).status).toBe(404);
    expect((await outsider.raw("GET", `/photos/${photo.id}`)).status).toBe(404);
    expect((await admin.raw("GET", `/photos/${photo.id}`)).status).toBe(200);
  });

  it("refuses someone else's upload on a request", async () => {
    const res = await teammate.call("POST", "/requests", brief([photo]));
    expect(res.status).toBe(400);
    expect(res.data.error).toMatch(/foto yang tidak ditemukan/);
  });

  it("caps a slide at three photos", async () => {
    const res = await owner.call("POST", "/requests", brief([photo, photo, photo, photo]));
    expect(res.status).toBe(400);
    expect(res.data.error).toBe("Maksimal 3 foto per slide.");
  });

  it("opens a photo to everyone who can read its request", async () => {
    const res = await owner.call("POST", "/requests", brief([photo]));
    expect(res.status).toBe(201);
    expect(res.data.item.slides[0].photos).toEqual([photo]);
    expect((await teammate.raw("GET", `/photos/${photo.id}?v=preview`)).status).toBe(200);
    expect((await outsider.raw("GET", `/photos/${photo.id}`)).status).toBe(404);
  });

  it("lets an admin edit the request without owning its photos", async () => {
    const list = await admin.call("GET", "/requests");
    const id = list.data.items.find((r: Json) => r.title === "Profil anggota uji").id;
    const item = (await admin.call("GET", `/requests/${id}`)).data.item;
    const res = await admin.call("PATCH", `/requests/${id}`, { version: item.version, slides: item.slides.map((s: Json) => ({ ...s, notes: "Foto diri di kanan" })) });
    expect(res.status).toBe(200);
    expect(res.data.item.slides[0].photos).toEqual([photo]);
  });

  it("opens a photo whose long name was cut in the middle of an emoji", async () => {
    const up = await owner.upload(jpeg(), null, `${"a".repeat(119)}😀.jpg`);
    expect(up.status).toBe(201);
    expect(up.data.photo.name).toBe("a".repeat(119));
    expect((await owner.raw("GET", `/photos/${up.data.photo.id}`)).status).toBe(200);
  });

  it("answers 503 when no bucket is bound", async () => {
    const bare = new Client({ ...env, PHOTOS: undefined });
    await bare.pj("tanpa.bucket@dcm.test", "Tanpa Bucket", "Ekraf");
    const res = await bare.upload(jpeg());
    expect(res.status).toBe(503);
  });
});
