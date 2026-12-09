import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { sevenSlide, physical, reels } from "../tests/fixtures";
import type { Brief, Role } from "../lib/domain";
import { syntheticPng } from "./synthetic-png";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (
  process.env.NODE_ENV === "production" ||
  process.env.GRAFIS_DEMO_SEED !== "true" ||
  !url ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw Error(
    "Seed hanya diizinkan pada Supabase loopback dengan GRAFIS_DEMO_SEED=true.",
  );
const admin = createClient(url, secret, { auth: { persistSession: false } });
const departments = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    name: "DCM Demo",
    code: "DEMO_DCM",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    name: "Departemen Demo A",
    code: "DEMO_A",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    name: "Departemen Demo B",
    code: "DEMO_B",
  },
];
function check(error: { message: string } | null) {
  if (error) throw Error(error.message);
}
check((await admin.from("departments").upsert(departments)).error);
type Account = { email: string; password: string; role: Role; id: string };
let saved: Account[] = [];
try {
  saved = JSON.parse(await readFile(".local/accounts.json", "utf8"));
} catch {}
const accounts: Account[] = [];
const existing = (await admin.auth.admin.listUsers({ perPage: 1000 })).data
  .users;
const specs = [
  ...Array.from({ length: 2 }, (_, i) => ({
    email: `superadmin${i + 1}@grafis.test`,
    role: "super_admin" as Role,
    name: `Super Admin Demo ${i + 1}`,
    dept: 0,
  })),
  ...Array.from({ length: 18 }, (_, i) => ({
    email: `admin${String(i + 1).padStart(2, "0")}@grafis.test`,
    role: "dcm_admin" as Role,
    name: `DCM Demo ${String(i + 1).padStart(2, "0")}`,
    dept: 0,
  })),
  ...Array.from({ length: 3 }, (_, i) => ({
    email: `user${i + 1}@grafis.test`,
    role: "requester" as Role,
    name: `Requester Demo ${i + 1}`,
    dept: i === 2 ? 2 : 1,
  })),
];
for (const spec of specs) {
  const prior = saved.find((a) => a.email === spec.email);
  const password =
    prior?.password ?? randomBytes(18).toString("base64url") + "aA7!";
  let id = existing.find((u) => u.email === spec.email)?.id;
  if (!id) {
    const { data, error } = await admin.auth.admin.createUser({
      email: spec.email,
      password,
      email_confirm: true,
    });
    check(error);
    id = data.user!.id;
  } else if (!prior) {
    check((await admin.auth.admin.updateUserById(id, { password })).error);
  }
  check(
    (
      await admin.from("profiles").upsert({
        id,
        email: spec.email,
        full_name: spec.name,
        role: spec.role,
        department_id: departments[spec.dept].id,
        is_active: true,
      })
    ).error,
  );
  accounts.push({ email: spec.email, password, role: spec.role, id });
}
await mkdir(".local", { recursive: true });
await writeFile(".local/accounts.json", JSON.stringify(accounts, null, 2));
const { count } = await admin
  .from("requests")
  .select("id", { count: "exact", head: true });
if (!count) {
  const owner = createClient(url, publishable, {
    auth: { persistSession: false },
  });
  const pic = createClient(url, publishable, {
    auth: { persistSession: false },
  });
  const ownerAccount = accounts.find((a) => a.email === "user1@grafis.test")!;
  const picAccount = accounts.find((a) => a.email === "admin01@grafis.test")!;
  check((await owner.auth.signInWithPassword(ownerAccount)).error);
  check((await pic.auth.signInWithPassword(picAccount)).error);
  async function rpc(
    client: typeof owner,
    action: string,
    payload: Record<string, unknown>,
  ) {
    const { data, error } = await client.rpc("grafis_command", {
      action,
      payload,
    });
    check(error);
    return data;
  }
  const states = [
    "DRAFT",
    "SUBMITTED",
    "NEEDS_INFO",
    "QUEUED",
    "IN_PROGRESS",
    "IN_REVIEW",
    "REVISION_REQUESTED",
    "COMPLETED",
    "CANCELLED",
  ];
  for (let i = 0; i < states.length; i++) {
    const desired = states[i];
    let r = await rpc(owner, "create", {});
    const b: Brief = i === 2 ? physical() : i === 4 ? reels() : sevenSlide();
    b.title += ` · ${desired}`;
    r = await rpc(owner, desired === "DRAFT" ? "save" : "submit", {
      request_id: r.id,
      expected_version: r.row_version,
      brief: b,
    });
    if (["DRAFT", "SUBMITTED"].includes(desired)) continue;
    if (desired === "NEEDS_INFO") {
      await rpc(pic, "clarify", {
        request_id: r.id,
        expected_version: r.row_version,
        reason: "Lengkapi lokasi panel pada notes.",
      });
      continue;
    }
    if (desired === "CANCELLED") {
      await rpc(owner, "cancel", {
        request_id: r.id,
        expected_version: r.row_version,
        reason: "Kegiatan sintetis dibatalkan.",
      });
      continue;
    }
    r = await rpc(pic, "queue", {
      request_id: r.id,
      expected_version: r.row_version,
      pic_id: picAccount.id,
      contributors: [
        accounts.find((a) => a.email === "admin02@grafis.test")!.id,
      ],
      agreed_due_at: b.requested_due_at,
      reason: "",
    });
    if (desired === "QUEUED") continue;
    r = await rpc(pic, "start", {
      request_id: r.id,
      expected_version: r.row_version,
    });
    if (desired === "IN_PROGRESS") continue;
    const { data: outputs } = await pic
      .from("request_deliverables")
      .select("*")
      .eq("request_id", r.id)
      .order("sort_order");
    const mappings = [];
    // Synthetic raster fixture generated locally, uploaded using the real private Storage policy.
    const png = syntheticPng(i);
    for (const out of outputs ?? []) {
      const { data: a, error } = await pic.rpc("register_asset", {
        payload: {
          request_id: r.id,
          purpose: "review",
          filename: `Demo ${out.label}.png`,
          mime_type: "image/png",
          byte_size: png.length,
        },
      });
      check(error);
      check(
        (
          await pic.storage
            .from("grafis-private")
            .upload(a.private_object_path, png, { contentType: "image/png" })
        ).error,
      );
      check(
        (
          await admin.rpc("finalize_asset_checked", {
            asset_id: a.id,
            actor_id: picAccount.id,
          })
        ).error,
      );
      mappings.push({
        deliverable_id: out.id,
        asset_id: a.id,
        page_number: null,
      });
    }
    r = await rpc(pic, "publish", {
      request_id: r.id,
      expected_version: r.row_version,
      mappings,
      note: "Fixture sintetis lokal; bukan desain produksi.",
    });
    const { data: versions } = await owner
      .from("review_versions")
      .select("*")
      .eq("request_id", r.id)
      .order("version_no", { ascending: false });
    if (desired === "REVISION_REQUESTED")
      await rpc(owner, "revision", {
        request_id: r.id,
        expected_version: r.row_version,
        version_id: versions![0].id,
        reason: "Perjelas hierarki judul dan subjudul.",
      });
    if (desired === "COMPLETED")
      await rpc(owner, "approve", {
        request_id: r.id,
        expected_version: r.row_version,
        version_id: versions![0].id,
        checked: true,
      });
  }
}
console.log(
  "23 akun auth lokal dan profil tersedia. Kredensial unik tersimpan di .local/accounts.json (diabaikan Git).",
);
