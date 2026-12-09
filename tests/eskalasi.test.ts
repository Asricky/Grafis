import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { sevenSlide, physical } from "./fixtures";
import { newUnit, textDoc } from "../lib/domain";
test("Eskalasi v0.3 additive domain, policy, responsibility, publication and safety", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    `create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema public,storage to authenticated;grant select,insert on storage.objects to authenticated;`,
  );
  for (const file of (await readdir("supabase/migrations")).sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  const dept = "50000000-0000-4000-8000-000000000001";
  const otherDept = "50000000-0000-4000-8000-000000000002";
  await db.query(
    "insert into public.departments(id,name,code) values($1,$2,$3),($4,$5,$6)",
    [dept, "Synthetic A", "SYN_A", otherDept, "Synthetic B", "SYN_B"],
  );
  const ids = Object.fromEntries(
    ["owner", "other", "pic", "coordinator", "publisher", "super"].map(
      (k, i) => [k, `60000000-0000-4000-8000-00000000000${i + 1}`],
    ),
  );
  for (const [name, id] of Object.entries(ids)) {
    await db.query("insert into auth.users values($1,now())", [id]);
    await db.query("insert into public.profiles values($1,$2,$3,$4,$5,true)", [
      id,
      name + "@synthetic.test",
      name,
      name === "other" ? otherDept : dept,
      name === "super"
        ? "super_admin"
        : ["owner", "other"].includes(name)
          ? "requester"
          : "dcm_admin",
    ]);
  }
  async function actor(name: string) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      ids[name],
    ]);
    await db.exec("set role authenticated");
  }
  async function cmd(action: string, payload: Record<string, unknown>) {
    return (
      await db.query<{ r: Record<string, unknown> }>(
        "select public.grafis_command($1,$2::jsonb) r",
        [action, JSON.stringify(payload)],
      )
    ).rows[0].r;
  }
  async function admin(action: string, payload: Record<string, unknown>) {
    return (
      await db.query<{ r: { id: string } }>(
        "select public.eskalasi_admin($1,$2::jsonb) r",
        [action, JSON.stringify(payload)],
      )
    ).rows[0].r;
  }
  await actor("super");
  const program = await admin("program", {
    department_id: dept,
    name: "Synthetic community series",
    kind: "ad_hoc",
    is_active: true,
  });
  await admin("liaison", {
    department_id: dept,
    member_id: ids.coordinator,
    reason: "Synthetic liaison config",
  });
  await actor("owner");
  let r = await cmd("create", {});
  const b = sevenSlide();
  b.work_program_id = program.id;
  b.format_code = "ig_single_feed";
  await t.test(
    "UAT-24/25 source formats, single output and department proker",
    async () => {
      assert.equal(
        (await db.query("select * from public.content_formats")).rows.length,
        13,
      );
      await assert.rejects(
        cmd("submit", {
          request_id: r.id,
          expected_version: r.row_version,
          brief: b,
        }),
        /tepat satu/,
      );
      b.units = b.units.slice(0, 1);
      r = await cmd("submit", {
        request_id: r.id,
        expected_version: r.row_version,
        brief: b,
      });
      assert.equal(r.status, "SUBMITTED");
      assert.ok((r.policy_warnings as unknown[]).length);
      const snapshot = (
        await db.query<{ b: { program_name: string; format_label: string } }>(
          "select snapshot_json b from public.request_brief_revisions where request_id=$1",
          [r.id],
        )
      ).rows[0].b;
      assert.equal(snapshot.program_name, "Synthetic community series");
      assert.equal(snapshot.format_label, "[IG] Single Feed");
      await actor("other");
      const bad = await cmd("create", {});
      await assert.rejects(
        cmd("submit", {
          request_id: bad.id,
          expected_version: bad.row_version,
          brief: b,
        }),
        /departemen/,
      );
    },
  );
  await t.test(
    "UAT-28 liaison is distinct from production and publisher",
    async () => {
      await actor("coordinator");
      const assignments = (
        await db.query<{ member_id: string }>(
          "select member_id from public.operational_assignments where request_id=$1",
          [r.id],
        )
      ).rows;
      assert.equal(assignments[0].member_id, ids.coordinator);
      await assert.rejects(
        cmd("publish", {
          request_id: r.id,
          expected_version: r.row_version,
          mappings: [],
        }),
      );
      r = await cmd("responsibility", {
        request_id: r.id,
        expected_version: r.row_version,
        responsibility: "social_publisher",
        member_id: ids.publisher,
        reason: "Synthetic publisher handoff",
      });
      await actor("pic");
      r = await cmd("queue", {
        request_id: r.id,
        expected_version: r.row_version,
        pic_id: ids.pic,
        contributors: [],
        agreed_due_at: b.requested_due_at,
      });
      r = await cmd("start", {
        request_id: r.id,
        expected_version: r.row_version,
      });
    },
  );
  const out = (
    await db.query<{ id: string }>(
      "select id from public.request_deliverables where request_id=$1",
      [r.id],
    )
  ).rows[0];
  const asset = (
    await db.query<{ a: { id: string } }>(
      "select public.register_asset($1::jsonb) a",
      [
        JSON.stringify({
          request_id: r.id,
          purpose: "review",
          filename: "Synthetic image",
          drive_url: "https://drive.google.com/file/d/synthetic-eskalasi/view",
        }),
      ],
    )
  ).rows[0].a;
  r = await cmd("publish", {
    request_id: r.id,
    expected_version: r.row_version,
    mappings: [{ deliverable_id: out.id, asset_id: asset.id }],
  });
  const version = (
    await db.query<{ id: string }>(
      "select id from public.review_versions where request_id=$1",
      [r.id],
    )
  ).rows[0];
  await t.test(
    "UAT-27 category required, both counted once, stale decisions rejected",
    async () => {
      await actor("owner");
      await assert.rejects(
        cmd("revision", {
          request_id: r.id,
          expected_version: r.row_version,
          version_id: version.id,
          reason: "Revise",
        }),
        /kategori/,
      );
      r = await cmd("revision", {
        request_id: r.id,
        expected_version: r.row_version,
        version_id: version.id,
        reason: "Refine layout and copy",
        revision_kind: "both",
      });
      const d = (
        await db.query<{ revision_kind: string }>(
          "select revision_kind from public.review_decisions where review_version_id=$1",
          [version.id],
        )
      ).rows[0];
      assert.equal(d.revision_kind, "both");
      await assert.rejects(
        cmd("revision", {
          request_id: r.id,
          expected_version: r.row_version,
          version_id: version.id,
          reason: "Again",
          revision_kind: "design",
        }),
      );
      await actor("pic");
      r = await cmd("start", {
        request_id: r.id,
        expected_version: r.row_version,
      });
      r = await cmd("publish", {
        request_id: r.id,
        expected_version: r.row_version,
        mappings: [{ deliverable_id: out.id, asset_id: asset.id }],
      });
    },
  );
  const latest = (
    await db.query<{ id: string }>(
      "select id from public.review_versions where request_id=$1 order by version_no desc",
      [r.id],
    )
  ).rows[0];
  await t.test(
    "UAT-29 publication after owner approval only, correct accepted version and calendar privacy",
    async () => {
      await actor("publisher");
      await assert.rejects(
        cmd("record_publication", {
          request_id: r.id,
          expected_version: r.row_version,
          accepted_version_id: latest.id,
          actual_at: new Date().toISOString(),
          url: "https://example.com/post",
        }),
      );
      await assert.rejects(
        cmd("approve", {
          request_id: r.id,
          expected_version: r.row_version,
          version_id: latest.id,
          checked: true,
        }),
      );
      await actor("owner");
      r = await cmd("approve", {
        request_id: r.id,
        expected_version: r.row_version,
        version_id: latest.id,
        checked: true,
      });
      await actor("coordinator");
      await assert.rejects(
        cmd("record_publication", {
          request_id: r.id,
          expected_version: r.row_version,
          accepted_version_id: latest.id,
          actual_at: new Date().toISOString(),
          url: "https://example.com/post",
        }),
      );
      await actor("publisher");
      r = await cmd("record_publication", {
        request_id: r.id,
        expected_version: r.row_version,
        accepted_version_id: latest.id,
        actual_at: new Date().toISOString(),
        url: "https://example.com/post",
      });
      assert.equal(r.status, "COMPLETED");
      const p = (
        await db.query<{ state: string }>(
          "select state from public.request_publication where request_id=$1",
          [r.id],
        )
      ).rows[0];
      assert.equal(p.state, "published");
      await actor("other");
      assert.equal(
        (
          await db.query(
            "select * from public.calendar_events(now()-interval '1 day',now()+interval '30 days')",
          )
        ).rows.length,
        0,
      );
    },
  );
  await t.test("UAT-32 scoped combined filters and counts", async () => {
    await actor("pic");
    const hit = (
      await db.query<{ r: { total: number } }>(
        "select public.request_page('all','','','',1,$1::jsonb) r",
        [
          JSON.stringify({
            format: "ig_single_feed",
            program: program.id,
            kind: "content",
          }),
        ],
      )
    ).rows[0].r;
    assert.equal(hit.total, 1);
    const miss = (
      await db.query<{ r: { total: number } }>(
        "select public.request_page('all','','','',1,$1::jsonb) r",
        [JSON.stringify({ format: "ig_story", program: program.id })],
      )
    ).rows[0].r;
    assert.equal(miss.total, 0);
    const report = (
      await db.query<{ r: { requests: number; published_manual: number } }>(
        "select public.request_summary('all',$1::jsonb,'program') r",
        [JSON.stringify({ format: "ig_single_feed", program: program.id })],
      )
    ).rows;
    assert.equal(report.length, 1);
    assert.equal(report[0].r.requests, 1);
    assert.equal(report[0].r.published_manual, 1);
  });
  await t.test(
    "draft deletion denies others and hides all current draft data",
    async () => {
      await actor("owner");
      let d = await cmd("create", {});
      d = await cmd("save", {
        request_id: d.id,
        expected_version: d.row_version,
        brief: physical(),
      });
      await actor("other");
      await assert.rejects(
        cmd("delete_draft", {
          request_id: d.id,
          expected_version: d.row_version,
        }),
      );
      await actor("owner");
      await cmd("delete_draft", {
        request_id: d.id,
        expected_version: d.row_version,
      });
      assert.equal(
        (
          await db.query<{ r: unknown }>("select public.request_by_id($1) r", [
            d.id,
          ])
        ).rows[0].r,
        null,
      );
      assert.equal(
        (
          await db.query(
            "select * from public.content_units where request_id=$1",
            [d.id],
          )
        ).rows.length,
        0,
      );
    },
  );
  await t.test(
    "UAT-26/27 WIB lead boundaries, workdays and eight-slide warning permit submission",
    async () => {
      await actor("owner");
      const d = await cmd("create", {});
      const brief = sevenSlide();
      const dates = (
        await db.query<{
          nine: string;
          eight: string;
          seven: string;
          six: string;
        }>(
          "select ((now() at time zone 'Asia/Jakarta')::date+9)::text||'T12:00:00+07:00' nine,((now() at time zone 'Asia/Jakarta')::date+8)::text||'T12:00:00+07:00' eight,((now() at time zone 'Asia/Jakarta')::date+7)::text||'T12:00:00+07:00' seven,((now() at time zone 'Asia/Jakarta')::date+6)::text||'T12:00:00+07:00' six",
        )
      ).rows[0];
      async function issues() {
        return (
          await db.query<{ r: { rule: string; mode: string }[] }>(
            "select public.policy_issues($1,$2,'submit') r",
            [d.id, JSON.stringify(brief)],
          )
        ).rows[0].r;
      }
      brief.requested_due_at = dates.nine;
      assert.ok(!(await issues()).some((i) => i.rule === "standardLead"));
      brief.requested_due_at = dates.eight;
      assert.ok((await issues()).some((i) => i.rule === "standardLead"));
      brief.format_code = "live_report";
      brief.coverage_at = dates.seven;
      assert.ok(!(await issues()).some((i) => i.rule === "liveReportLead"));
      brief.coverage_at = dates.six;
      assert.ok((await issues()).some((i) => i.rule === "liveReportLead"));
      const eight = sevenSlide();
      eight.units.push({
        ...newUnit(),
        no_copywriting: true,
        notes_doc: textDoc("Synthetic eighth output instructions"),
      });
      const submitted = await cmd("submit", {
        request_id: d.id,
        expected_version: d.row_version,
        brief: eight,
      });
      assert.equal(submitted.status, "SUBMITTED");
      assert.ok(
        (submitted.policy_warnings as { rule: string; mode: string }[]).some(
          (i) => i.rule === "feedsSlideCap" && i.mode === "warn",
        ),
      );
      await db.exec("reset role");
      const conf = (
        await db.query<{ config: unknown }>(
          "select config from public.request_policy_versions where version_no=1",
        )
      ).rows[0].config;
      assert.equal(
        (
          await db.query<{ n: number }>(
            "select public.working_days('2026-12-04','2026-12-07',$1) n",
            [JSON.stringify(conf)],
          )
        ).rows[0].n,
        1,
      );
      await actor("super");
    },
  );
  await t.test(
    "UAT-26 enforce publication requires current cabinet confirmation; immutable policy",
    async () => {
      await actor("super");
      const original = (
        await db.query<{ config: Record<string, unknown> }>(
          "select config from public.request_policy_versions where version_no=1",
        )
      ).rows[0].config;
      const conf = structuredClone(original) as {
        rules: Record<string, { mode: string; max?: number }>;
      };
      conf.rules.weeklyContentCap.mode = "enforce";
      conf.rules.weeklyContentCap.max = 1;
      const policy = await admin("policy_save", { config: conf });
      await assert.rejects(
        admin("policy_publish", { id: policy.id }),
        /konfirmasi/,
      );
      await admin("policy_publish", {
        id: policy.id,
        confirmed: true,
        confirmation: "Synthetic test current-cabinet confirmation",
      });
      await actor("owner");
      const d = await cmd("create", {});
      await assert.rejects(
        cmd("submit", {
          request_id: d.id,
          expected_version: d.row_version,
          brief: sevenSlide(),
        }),
        /weeklyContentCap/,
      );
      await actor("super");
      await assert.rejects(
        admin("policy_exception", {
          request_id: d.id,
          rule_code: "weeklyContentCap",
          operation: "submit",
          reason: "Cannot inspect someone else's private draft",
        }),
        /valid/,
      );
      const ownDraft = await cmd("create", {});
      const grant = await admin("policy_exception", {
        request_id: ownDraft.id,
        rule_code: "weeklyContentCap",
        operation: "submit",
        reason: "Synthetic one-use policy exception",
      });
      await cmd("submit", {
        request_id: ownDraft.id,
        expected_version: ownDraft.row_version,
        brief: sevenSlide(),
      });
      assert.ok(
        (
          await db.query<{ used_at: unknown }>(
            "select used_at from public.policy_exception_grants where id=$1",
            [grant.id],
          )
        ).rows[0].used_at,
      );
      const nextDraft = await cmd("create", {});
      await assert.rejects(
        cmd("submit", {
          request_id: nextDraft.id,
          expected_version: nextDraft.row_version,
          brief: sevenSlide(),
        }),
        /weeklyContentCap/,
      );
      await assert.rejects(
        db.query(
          "update public.request_policy_versions set config=$1 where id=$2",
          [JSON.stringify(conf), policy.id],
        ),
      );
    },
  );
});
