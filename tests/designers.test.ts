// A request's designers through the API: who may set them, and what stays when people leave or an
// older app saves.

import { describe, expect, it } from "vitest";
import { addDays, todayWIB } from "../shared/dates";
import type { User } from "../shared/types";
import { app } from "../server/app";
import { getStore } from "../server/store";

const LOCAL = "http://localhost:8788";
const env = { SESSION_SECRET: "designers-test-secret-".padEnd(48, "x"), DEV_LOGIN: "1" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

function client() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown): Promise<{ status: number; data: Json }> => {
    const res = await app.fetch(
      new Request(`${LOCAL}/api${path}`, {
        method,
        headers: { origin: LOCAL, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    const token = res.headers.get("set-cookie")?.match(/dcm_session=([^;]*)/)?.[1];
    if (token !== undefined) cookie = token ? `dcm_session=${token}` : "";
    return { status: res.status, data: await res.json().catch(() => null) };
  };
}

describe("designers of a request", async () => {
  const admin = async (name: string) => {
    const call = client();
    const me = (await call("POST", "/auth/dev", { email: `${name.toLowerCase()}.tim@dcm.test`, role: "admin", name: `${name} Tim` })).data.me as User;
    return { call, me };
  };
  const boss = await admin("Bos");
  const ani = await admin("Ani");
  const budi = await admin("Budi");
  const pj = client();
  const pjId = (await pj("POST", "/auth/dev", { email: "pj.tim@dcm.test" })).data.me.id as string;
  await pj("PATCH", "/me", { name: "PJ Tim", department: "Ekraf", phone: "" });

  const store = () => getStore(env, `${LOCAL}/api`);
  const make = async () => {
    const res = await pj("POST", "/requests", {
      kind: "content", service: "design", format: "ig_feed", title: "Request tim", program: "", department: "Ekraf",
      publishDate: addDays(todayWIB(), 40), publishEnd: "", publishTime: "", scheduleNote: "", slidesCount: 1,
      briefUrl: "", briefText: "", slides: [{ copy: "Halo", notes: "", ref: "", photos: [] }], caption: "", assetsUrl: "",
      references: [], notes: "", acknowledge: true,
    });
    expect(res.status).toBeLessThan(300);
    return res.data.item;
  };
  const get = async (id: string) => (await boss.call("GET", `/requests/${id}`)).data.item;
  const ids = (item: Json) => (item.designers ?? []).map((d: Json) => d.id);

  it("lets only a DCM admin set them, and only DCM admins be one", async () => {
    const r = await make();
    await pj("PATCH", `/requests/${r.id}`, { version: r.version, designerIds: [ani.me.id] });
    expect((await pj("POST", `/requests/${r.id}/actions`, { action: "accept", version: r.version, assign: { designerIds: [ani.me.id] } })).status).toBeGreaterThanOrEqual(400);
    expect(ids(await get(r.id))).toEqual([]);
    for (const designerIds of [[pjId], ["tidak-ada"], [ani.me.id, ani.me.id], [""], [{ id: ani.me.id }], "x", Array.from({ length: 101 }, (_, i) => `u${i}`)]) {
      expect((await boss.call("PATCH", `/requests/${r.id}`, { version: r.version, designerIds })).status).toBe(400);
    }
  });

  it("shows the PJ their names, without phone or e-mail", async () => {
    const r = await make();
    await boss.call("PATCH", `/requests/${r.id}`, { version: r.version, designerIds: [ani.me.id, budi.me.id] });
    expect((await pj("GET", `/requests/${r.id}`)).data.item.designers).toEqual([
      { id: ani.me.id, name: "Ani Tim" },
      { id: budi.me.id, name: "Budi Tim" },
    ]);
  });

  it("keeps someone who left DCM while the rest of the team changes", async () => {
    const r = await make();
    const dedi = await admin("Dedi");
    const one = (await boss.call("PATCH", `/requests/${r.id}`, { version: r.version, designerIds: [dedi.me.id] })).data.item;
    await (await store()).updateUser(dedi.me.id, null, (cur) => ({ next: { ...cur, role: "requester", department: "Ekraf" } }));
    const two = await boss.call("PATCH", `/requests/${r.id}`, { version: one.version, designerIds: [dedi.me.id, ani.me.id] });
    expect(two.status).toBe(200);
    // An older app sends its one designer with every save.
    const old = await boss.call("PATCH", `/requests/${r.id}`, { version: two.data.item.version, designerId: dedi.me.id, picId: budi.me.id });
    expect([old.status, ids(old.data.item)]).toEqual([200, [dedi.me.id, ani.me.id]]);
    const other = await make();
    expect((await boss.call("PATCH", `/requests/${other.id}`, { version: other.version, designerIds: [dedi.me.id] })).status).toBe(400);
  });

  it("keeps a designer known only by name when an older app saves something else", async () => {
    const r = await make();
    await (await store()).updateRequest(r.id, null, (cur) => ({ next: { ...cur, designerId: "", designerName: "Naura" } }));
    const saved = await boss.call("PATCH", `/requests/${r.id}`, { version: (await get(r.id)).version, designerId: "", picId: ani.me.id, socialId: "" });
    expect([saved.status, saved.data.item.designerName]).toEqual([200, "Naura"]);
  });

  it("keeps working when the designers cell was edited by hand into something else", async () => {
    const r = await make();
    for (const broken of [{}, "x", 5, [null, 1, "a", { id: 3 }, { name: 4 }, { id: ani.me.id }], null]) {
      await (await store()).updateRequest(r.id, null, (cur) => ({ next: { ...cur, designerId: ani.me.id, designerName: "Ani Tim", designers: broken as never } }));
      const cur = await get(r.id);
      const saved = await boss.call("PATCH", `/requests/${r.id}`, { version: cur.version, designerIds: [ani.me.id, budi.me.id] });
      expect([saved.status, ids(saved.data.item)]).toEqual([200, [ani.me.id, budi.me.id]]);
    }
  });
});
