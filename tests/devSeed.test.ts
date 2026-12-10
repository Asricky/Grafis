// The local "Masuk sebagai PJ contoh" button: POST /auth/dev with { demo: "pj" }. Runs on the
// in-memory store, like api.test.ts.
import { describe, expect, it } from "vitest";
import { app } from "../server/app";

const env = { SESSION_SECRET: "seed-test-secret-".padEnd(40, "x"), DEV_LOGIN: "1" };
const LOCAL = "http://localhost:8788/api";
const PROD = "https://dcmworkspace.pages.dev/api";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function call(base: string, method: string, path: string, cookie = "", body?: unknown): Promise<{ status: number; data: Json; cookie: string }> {
  const res = await app.fetch(
    new Request(base + path, {
      method,
      headers: {
        origin: new URL(base).origin,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
  );
  const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
  return { status: res.status, data: await res.json().catch(() => null), cookie: token ? `dcm_session=${token}` : cookie };
}

const signIn = () => call(LOCAL, "POST", "/auth/dev", "", { demo: "pj" });

describe("demo PJ", () => {
  it("signs in a ready PJ that skips Onboarding", async () => {
    const res = await signIn();
    expect(res.status).toBe(200);
    expect(res.data.me.role).toBe("requester");
    expect(res.data.me.email).toMatch(/@dcm\.test$/);
    const boot = await call(LOCAL, "GET", "/bootstrap", res.cookie);
    expect(boot.data.needsProfile).toBe(false);
    expect(boot.data.needsPassword).toBe(false);
    expect(boot.data.me.department).not.toBe("");
  });

  it("seeds six sample requests once, however often it signs in", async () => {
    const first = await signIn();
    const before = await call(LOCAL, "GET", "/requests?scope=mine", first.cookie);
    expect(before.data.items).toHaveLength(6);
    const statuses = new Set(before.data.items.map((r: Json) => r.status));
    expect(statuses.size).toBeGreaterThanOrEqual(5);

    const again = await signIn();
    expect(again.data.me.id).toBe(first.data.me.id);
    const after = await call(LOCAL, "GET", "/requests?scope=mine", again.cookie);
    expect(after.data.items).toHaveLength(6);
  });

  it("brings news from the DCM team into the bell", async () => {
    const { cookie, data } = await signIn();
    const feed = await call(LOCAL, "GET", "/activity", cookie);
    expect(feed.data.items.some((a: Json) => a.actorId !== data.me.id)).toBe(true);
  });

  it("is not there off localhost", async () => {
    expect((await call(PROD, "POST", "/auth/dev", "", { demo: "pj" })).status).toBe(404);
  });
});
