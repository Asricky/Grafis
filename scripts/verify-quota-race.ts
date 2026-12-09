import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { sevenSlide } from "../tests/fixtures";

// Uses a uniquely created disposable database inside local Supabase. Never resets the app DB.
const container = "supabase_db_grafis";
const database = "grafis_qa_quota_" + randomBytes(6).toString("hex");
if (!/^grafis_qa_quota_[a-f0-9]{12}$/.test(database))
  throw Error("Invalid disposable name");
function sql(
  input: string,
  db = database,
): Promise<{ code: number; output: string; error: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "docker",
      [
        "exec",
        "-i",
        container,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        db,
        "-qAt",
      ],
      { windowsHide: true },
    );
    let output = "",
      error = "";
    child.stdout.on("data", (v) => (output += v));
    child.stderr.on("data", (v) => (error += v));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output, error }));
    child.stdin.end(input);
  });
}
async function run(input: string, db = database) {
  const r = await sql(input, db);
  if (r.code) throw Error(r.error);
  return r.output;
}
const literal = (value: unknown) =>
  "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";
const department = "70000000-0000-4000-8000-000000000001";
const owners = [
  "71000000-0000-4000-8000-000000000001",
  "71000000-0000-4000-8000-000000000002",
];
const superId = "71000000-0000-4000-8000-000000000003";
const actor = (id: string) =>
  `select set_config('request.jwt.claim.sub','${id}',false);set role authenticated;`;
let created = false;
try {
  await run(`create database ${database};`, "postgres");
  created = true;
  let setup = `create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema public,storage to authenticated;grant select,insert on storage.objects to authenticated;`;
  for (const file of (await readdir("supabase/migrations")).sort())
    setup += await readFile("supabase/migrations/" + file, "utf8");
  setup += `insert into public.departments(id,name,code) values('${department}','Synthetic quota race','QUOTA_QA');`;
  [...owners, superId].forEach(
    (id, i) =>
      (setup += `insert into auth.users values('${id}',now());insert into public.profiles(id,email,full_name,department_id,role) values('${id}','race${i}@synthetic.test','Synthetic race ${i}','${department}','${i === 2 ? "super_admin" : "requester"}');`),
  );
  setup += `do $$declare conf jsonb;pid uuid;begin select config into conf from public.request_policy_versions where version_no=1;select jsonb_object_agg(key,value||jsonb_build_object('mode',case when key='weeklyContentCap' then 'enforce' else 'off' end)) into conf from jsonb_each(conf->'rules');select config||jsonb_build_object('rules',conf) into conf from public.request_policy_versions where version_no=1;conf:=jsonb_set(conf,'{rules,weeklyContentCap,max}','1');perform set_config('request.jwt.claim.sub','${superId}',false);select (public.eskalasi_admin('policy_save',jsonb_build_object('config',conf))->>'id')::uuid into pid;perform public.eskalasi_admin('policy_publish',jsonb_build_object('id',pid,'confirmed',true,'confirmation','Synthetic isolated race verification'));end$$;`;
  await run(setup);
  const drafts: { id: string; row_version: number }[] = [];
  for (const id of owners) {
    const output = await run(
      actor(id) + "select public.grafis_command('create','{}');",
    );
    drafts.push(JSON.parse(output.trim().split("\n").at(-1)!));
  }
  const results = await Promise.all(
    owners.map((id, i) =>
      sql(
        actor(id) +
          `begin;select public.grafis_command('submit',${literal({ request_id: drafts[i].id, expected_version: drafts[i].row_version, brief: sevenSlide() })});select pg_sleep(1);commit;`,
      ),
    ),
  );
  assert.equal(
    results.filter((r) => r.code === 0).length,
    1,
    "Exactly one concurrent submission must succeed",
  );
  assert.match(results.find((r) => r.code !== 0)!.error, /weeklyContentCap/);
  assert.equal(
    (
      await run(
        "select count(*) from public.requests where status='SUBMITTED';",
      )
    ).trim(),
    "1",
  );
  console.log(
    "PASS: two concurrent PostgreSQL transactions, one quota slot, one submit committed; the other rolled back.",
  );
} finally {
  if (created) await run(`drop database ${database} with (force);`, "postgres");
}
