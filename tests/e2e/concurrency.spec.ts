import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { physical } from "../fixtures";
try {
  process.loadEnvFile(".env.local");
} catch {}
if (
  !["127.0.0.1", "localhost"].includes(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname,
  )
)
  throw Error("E2E hanya untuk database lokal.");
const accounts = JSON.parse(readFileSync(".local/accounts.json", "utf8")) as {
  email: string;
  password: string;
  id: string;
}[];
async function client(email: string) {
  const a = accounts.find((x) => x.email === email)!;
  const c = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await c.auth.signInWithPassword(a);
  if (error) throw error;
  return { c, a };
}
test("real concurrent owner decisions: exactly one wins; one archive job at most", async () => {
  const { c: owner } = await client("user2@grafis.test");
  const { c: pic, a } = await client("admin01@grafis.test");
  const b = physical();
  let r = (await owner.rpc("grafis_command", { action: "create", payload: {} }))
    .data;
  for (const [c, action, extra] of [
    [owner, "submit", { brief: b }],
    [
      pic,
      "queue",
      { pic_id: a.id, contributors: [], agreed_due_at: b.requested_due_at },
    ],
    [pic, "start", {}],
  ] as const) {
    const result = await c.rpc("grafis_command", {
      action,
      payload: { request_id: r.id, expected_version: r.row_version, ...extra },
    });
    expect(result.error).toBeNull();
    r = result.data;
  }
  const { data: outputs } = await pic
    .from("request_deliverables")
    .select("id")
    .eq("request_id", r.id);
  const { data: asset, error } = await pic.rpc("register_asset", {
    payload: {
      request_id: r.id,
      purpose: "review",
      filename: "Synthetic physical",
      drive_url: "https://drive.google.com/file/d/concurrency-fixture/view",
    },
  });
  expect(error).toBeNull();
  const pub = await pic.rpc("grafis_command", {
    action: "publish",
    payload: {
      request_id: r.id,
      expected_version: r.row_version,
      mappings: [{ deliverable_id: outputs![0].id, asset_id: asset.id }],
    },
  });
  expect(pub.error).toBeNull();
  r = pub.data;
  const { data: versions } = await owner
    .from("review_versions")
    .select("id")
    .eq("request_id", r.id);
  const input = {
    request_id: r.id,
    expected_version: r.row_version,
    version_id: versions![0].id,
  };
  const result = await Promise.all([
    owner.rpc("grafis_command", {
      action: "approve",
      payload: { ...input, checked: true },
    }),
    owner.rpc("grafis_command", {
      action: "revision",
      payload: { ...input, reason: "Concurrent revision" },
    }),
  ]);
  expect(result.filter((x) => !x.error)).toHaveLength(1);
  expect(result.filter((x) => x.error)).toHaveLength(1);
  const { data: decisions } = await owner
    .from("review_decisions")
    .select("*")
    .eq("request_id", r.id);
  expect(decisions).toHaveLength(1);
  const { data: jobs } = await owner
    .from("integration_jobs")
    .select("*")
    .eq("request_id", r.id);
  expect(jobs!.length).toBeLessThanOrEqual(1);
});
test("template drafts preserve published v1; inactive identity loses RLS access", async () => {
  const { c: superadmin } = await client("superadmin1@grafis.test");
  const { data: versions } = await superadmin
    .from("template_versions")
    .select("*")
    .order("version_no");
  const original = versions![0];
  const changed = structuredClone(original.config);
  changed.options.request_type_code[0].label = "Feeds — label uji versi";
  const save = await superadmin.rpc("admin_command", {
    action: "template_save",
    payload: { id: original.id, config: changed },
  });
  expect(save.error).toBeNull();
  const { data: after } = await superadmin
    .from("template_versions")
    .select("*")
    .eq("id", original.id)
    .single();
  expect(after!.config).toEqual(original.config);
  expect(
    (
      await superadmin
        .from("template_versions")
        .update({ config: changed })
        .eq("id", original.id)
    ).error,
  ).not.toBeNull();
  const { c: user, a } = await client("user3@grafis.test");
  const { data: profile } = await superadmin
    .from("profiles")
    .select("*")
    .eq("id", a.id)
    .single();
  try {
    expect(
      (
        await superadmin.rpc("admin_command", {
          action: "user",
          payload: { ...profile, is_active: false },
        })
      ).error,
    ).toBeNull();
    expect(
      (await user.rpc("grafis_command", { action: "create", payload: {} }))
        .error,
    ).not.toBeNull();
    expect((await user.rpc("list_requests")).data).toHaveLength(0);
  } finally {
    await superadmin.rpc("admin_command", {
      action: "user",
      payload: { ...profile, is_active: true },
    });
  }
});
