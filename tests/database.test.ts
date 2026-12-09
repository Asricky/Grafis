import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { sevenSlide, physical, reels } from "./fixtures";
// Real PostgreSQL engine, isolated in memory. Minimal Supabase schemas are test-only.
test("PostgreSQL migrations, lifecycle, RLS and immutable guards", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema public,storage to authenticated;grant select,insert on storage.objects to authenticated;`,
  );
  await db.exec("create role service_role");
  for (const name of (await readdir("supabase/migrations")).sort())
    await db.exec(await readFile(`supabase/migrations/${name}`, "utf8"));
  const ids = {
    user: "30000000-0000-4000-8000-000000000001",
    other: "30000000-0000-4000-8000-000000000002",
    pic: "30000000-0000-4000-8000-000000000003",
    contributor: "30000000-0000-4000-8000-000000000004",
    super: "30000000-0000-4000-8000-000000000005",
  };
  await db.exec(
    `insert into public.departments(id,name,code) values('40000000-0000-4000-8000-000000000001','Demo','DEMO');`,
  );
  for (const [key, id] of Object.entries(ids)) {
    await db.query(
      "insert into auth.users(id,email_confirmed_at) values($1,now())",
      [id],
    );
    await db.query(
      "insert into public.profiles(id,email,full_name,department_id,role) values($1,$2,$3,$4,$5)",
      [
        id,
        `${key}@grafis.test`,
        key,
        "40000000-0000-4000-8000-000000000001",
        key === "super"
          ? "super_admin"
          : ["pic", "contributor"].includes(key)
            ? "dcm_admin"
            : "requester",
      ],
    );
  }
  async function actor(id: string) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec("set role authenticated");
  }
  async function cmd(action: string, payload: Record<string, unknown>) {
    if (action === "revision")
      payload = { revision_kind: "design", ...payload };
    const result = await db.query<{ result: Record<string, unknown> }>(
      "select public.grafis_command($1,$2::jsonb) as result",
      [action, JSON.stringify(payload)],
    );
    return result.rows[0].result;
  }
  await actor(ids.user);
  let r = await cmd("create", {});
  let b = sevenSlide();
  r = await cmd("save", {
    request_id: r.id,
    expected_version: r.row_version,
    brief: b,
  });
  await t.test(
    "other requester and unassigned staff cannot read draft",
    async () => {
      await actor(ids.other);
      assert.equal(
        (await db.query("select * from public.list_requests()")).rows.length,
        0,
      );
      await assert.rejects(
        cmd("save", {
          request_id: r.id,
          expected_version: r.row_version,
          brief: b,
        }),
      );
      await actor(ids.pic);
      assert.equal(
        (await db.query("select * from public.list_requests()")).rows.length,
        0,
      );
    },
  );
  await actor(ids.user);
  r = await cmd("submit", {
    request_id: r.id,
    expected_version: r.row_version,
    brief: b,
  });
  const code = r.request_code;
  await t.test(
    "double submit/stale save denied and full expected outputs",
    async () => {
      await assert.rejects(
        cmd("submit", {
          request_id: r.id,
          expected_version: r.row_version,
          brief: b,
        }),
      );
      assert.equal(
        (await db.query("select * from public.request_deliverables")).rows
          .length,
        7,
      );
      await assert.rejects(
        db.exec("update public.profiles set role='super_admin'"),
      );
      await assert.rejects(
        db.exec("update public.requests set status='COMPLETED'"),
      );
    },
  );
  await actor(ids.pic);
  r = await cmd("clarify", {
    request_id: r.id,
    expected_version: r.row_version,
    reason: "Lengkapi notes",
  });
  await actor(ids.user);
  b = structuredClone(b);
  b.title = "Unsent confidential edit";
  r = await cmd("save", {
    request_id: r.id,
    expected_version: r.row_version,
    brief: b,
  });
  await t.test(
    "DCM sees submitted snapshot during unsent needs-info edit",
    async () => {
      await actor(ids.pic);
      const result = await db.query<{
        list_requests: { title: string; brief: { title: string } };
      }>("select public.list_requests()");
      assert.equal(
        result.rows[0].list_requests.brief.title,
        "Cerita Relawan — Kampanye Literasi",
      );
      assert.equal(
        result.rows[0].list_requests.title,
        "Cerita Relawan — Kampanye Literasi",
      );
      await assert.rejects(db.exec("select brief from public.requests"));
    },
  );
  await actor(ids.user);
  r = await cmd("submit", {
    request_id: r.id,
    expected_version: r.row_version,
    brief: b,
  });
  assert.equal(r.request_code, code);
  await actor(ids.pic);
  r = await cmd("queue", {
    request_id: r.id,
    expected_version: r.row_version,
    pic_id: ids.pic,
    contributors: [ids.contributor],
    agreed_due_at: b.requested_due_at,
  });
  await t.test("scope frozen and contributor cannot publish", async () => {
    await actor(ids.user);
    await assert.rejects(
      cmd("save", {
        request_id: r.id,
        expected_version: r.row_version,
        brief: b,
      }),
    );
    await actor(ids.contributor);
    r = await cmd("start", {
      request_id: r.id,
      expected_version: r.row_version,
    });
    await assert.rejects(
      cmd("publish", {
        request_id: r.id,
        expected_version: r.row_version,
        mappings: [],
      }),
    );
  });
  await actor(ids.pic);
  const outputs = (
    await db.query<{ id: string }>(
      "select id from public.request_deliverables order by sort_order",
    )
  ).rows;
  const mappings: { deliverable_id: string; asset_id: string }[] = [];
  for (const o of outputs) {
    const a = (
      await db.query<{ a: { id: string } }>(
        "select public.register_asset($1::jsonb) a",
        [
          JSON.stringify({
            request_id: r.id,
            purpose: "review",
            filename: "Output",
            drive_url: "https://drive.google.com/file/d/synthetic/view",
          }),
        ],
      )
    ).rows[0].a;
    mappings.push({ deliverable_id: o.id, asset_id: a.id });
  }
  await t.test(
    "missing one of seven outputs prevents publication",
    async () => {
      await assert.rejects(
        cmd("publish", {
          request_id: r.id,
          expected_version: r.row_version,
          mappings: mappings.slice(0, 6),
        }),
      );
    },
  );
  r = await cmd("publish", {
    request_id: r.id,
    expected_version: r.row_version,
    mappings,
  });
  let v = (
    await db.query<{ id: string }>(
      "select id from public.review_versions order by version_no desc",
    )
  ).rows[0].id;
  await cmd("comment", {
    request_id: r.id,
    expected_version: r.row_version,
    version_id: v,
    deliverable_id: outputs[0].id,
    visibility: "internal",
    body: "Internal only",
  });
  r = { ...r, row_version: Number(r.row_version) + 1 };
  await t.test(
    "internal notes hidden and nonowner decisions denied",
    async () => {
      await actor(ids.other);
      await assert.rejects(
        cmd("approve", {
          request_id: r.id,
          expected_version: r.row_version,
          version_id: v,
          checked: true,
        }),
      );
      assert.equal(
        (await db.query("select * from public.assets")).rows.length,
        0,
      );
      await actor(ids.user);
      assert.equal(
        (await db.query("select * from public.review_comments")).rows.length,
        0,
      );
    },
  );
  await actor(ids.user);
  r = await cmd("revision", {
    request_id: r.id,
    expected_version: r.row_version,
    version_id: v,
    reason: "Revisi judul",
  });
  await actor(ids.pic);
  r = await cmd("start", { request_id: r.id, expected_version: r.row_version });
  r = await cmd("publish", {
    request_id: r.id,
    expected_version: r.row_version,
    mappings,
  });
  const old = v;
  v = (
    await db.query<{ id: string }>(
      "select id from public.review_versions order by version_no desc",
    )
  ).rows[0].id;
  await t.test("stale V1 rejected, current V2 accepted once", async () => {
    await actor(ids.user);
    await assert.rejects(
      cmd("approve", {
        request_id: r.id,
        expected_version: r.row_version,
        version_id: old,
        checked: true,
      }),
    );
    const oldVersion = r.row_version;
    r = await cmd("approve", {
      request_id: r.id,
      expected_version: r.row_version,
      version_id: v,
      checked: true,
    });
    await assert.rejects(
      cmd("revision", {
        request_id: r.id,
        expected_version: oldVersion,
        version_id: v,
        reason: "Race",
      }),
    );
    assert.equal(r.status, "COMPLETED");
    assert.equal(
      (await db.query("select * from public.integration_jobs")).rows.length,
      1,
    );
  });
  await t.test(
    "own KPI, no named team KPI, last super admin and inactive blocked",
    async () => {
      await actor(ids.pic);
      const k = (
        await db.query<{ k: { completed_pic: number; participation: number } }>(
          "select public.get_kpi($1,now()-interval '1 day',now()+interval '1 day') k",
          [ids.pic],
        )
      ).rows[0].k;
      assert.equal(k.completed_pic, 1);
      assert.equal(k.participation, 1);
      await assert.rejects(
        db.query(
          "select public.get_kpi($1,now()-interval '1 day',now()+interval '1 day')",
          [ids.contributor],
        ),
      );
      await actor(ids.super);
      await assert.rejects(
        db.query("select public.admin_command($1,$2::jsonb)", [
          "user",
          JSON.stringify({
            id: ids.super,
            role: "requester",
            is_active: true,
            department_id: "40000000-0000-4000-8000-000000000001",
          }),
        ]),
      );
      await db.exec("reset role");
      await db.query("update public.profiles set is_active=false where id=$1", [
        ids.other,
      ]);
      await actor(ids.other);
      assert.equal(
        (await db.query("select * from public.list_requests()")).rows.length,
        0,
      );
      await assert.rejects(cmd("create", {}));
    },
  );
  await t.test(
    "Physical/Reels and malicious rich links checked inside database",
    async () => {
      await actor(ids.user);
      for (const fixture of [physical(), reels()]) {
        let x = await cmd("create", {});
        x = await cmd("submit", {
          request_id: x.id,
          expected_version: x.row_version,
          brief: fixture,
        });
        const count = await db.query<{ n: number }>(
          "select count(*)::int n from public.request_deliverables where request_id=$1",
          [x.id],
        );
        assert.equal(count.rows[0].n, 1);
      }
      const x = await cmd("create", {});
      const bad = sevenSlide();
      bad.units[0].copy_doc = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Bad",
                marks: [
                  { type: "link", attrs: { href: "javascript:alert(1)" } },
                ],
              },
            ],
          },
        ],
      };
      await assert.rejects(
        cmd("save", {
          request_id: x.id,
          expected_version: x.row_version,
          brief: bad,
        }),
      );
    },
  );
  await t.test(
    "KPI transfers, original deadline, late acceptance, overlapping contributors and period boundaries",
    async () => {
      await actor(ids.user);
      const all = (
        await db.query<{ value: Record<string, unknown> }>(
          "select value from public.list_requests() x(value)",
        )
      ).rows;
      let x = all.find(
        (row) =>
          row.value.status === "SUBMITTED" &&
          (row.value.brief as { request_type_code: string })
            .request_type_code === "physical",
      )!.value;
      const baseline = x.requested_due_at as string;
      await actor(ids.pic);
      x = await cmd("queue", {
        request_id: x.id,
        expected_version: x.row_version,
        pic_id: ids.pic,
        contributors: [ids.contributor],
        agreed_due_at: baseline,
      });
      x = await cmd("start", {
        request_id: x.id,
        expected_version: x.row_version,
      });
      const output = (
        await db.query<{ id: string }>(
          "select id from public.request_deliverables where request_id=$1",
          [x.id],
        )
      ).rows[0];
      const asset = (
        await db.query<{ a: { id: string } }>(
          "select public.register_asset($1::jsonb) a",
          [
            JSON.stringify({
              request_id: x.id,
              purpose: "review",
              filename: "Transfer fixture",
              drive_url: "https://drive.google.com/file/d/transfer/view",
            }),
          ],
        )
      ).rows[0].a;
      x = await cmd("publish", {
        request_id: x.id,
        expected_version: x.row_version,
        mappings: [{ deliverable_id: output.id, asset_id: asset.id }],
      });
      const version = (
        await db.query<{ id: string }>(
          "select id from public.review_versions where request_id=$1",
          [x.id],
        )
      ).rows[0];
      const revised = new Date(Date.parse(baseline) + 86400000).toISOString();
      x = await cmd("assign", {
        request_id: x.id,
        expected_version: x.row_version,
        pic_id: ids.contributor,
        contributors: [ids.pic],
        agreed_due_at: revised,
        reason: "Transfer dan penyesuaian jadwal",
      });
      assert.equal(
        Date.parse(x.original_agreed_due_at as string),
        Date.parse(baseline),
      );
      await actor(ids.user);
      x = await cmd("approve", {
        request_id: x.id,
        expected_version: x.row_version,
        version_id: version.id,
        checked: true,
      });
      // Deliberate historical test-fixture timestamps, not application mutation paths.
      await db.exec("reset role");
      await db.query(
        "update public.requests set first_review_at=original_agreed_due_at+interval '1 hour',accepted_at=accepted_due_at+interval '1 day' where id=$1",
        [x.id],
      );
      await actor(ids.pic);
      let k = (
        await db.query<{
          k: {
            first_sample: number;
            first_on_time: number;
            completed_pic: number;
          };
        }>(
          "select public.get_kpi($1,now()-interval '1 day',now()+interval '20 days') k",
          [ids.pic],
        )
      ).rows[0].k;
      assert.equal(k.first_sample, 2);
      assert.equal(k.first_on_time, 1);
      assert.equal(k.completed_pic, 1);
      await actor(ids.contributor);
      const participation = (
        await db.query<{
          k: {
            completed_pic: number;
            participation: number;
            final_on_time: number;
            final_sample: number;
          };
        }>(
          "select public.get_kpi($1,now()-interval '1 day',now()+interval '20 days') k",
          [ids.contributor],
        )
      ).rows[0].k;
      assert.deepEqual(
        [
          participation.completed_pic,
          participation.participation,
          participation.final_on_time,
          participation.final_sample,
        ],
        [1, 2, 0, 1],
      );
      const accepted = (
        await db.query<{ value: { accepted_at: string } }>(
          "select public.request_by_id($1) value",
          [x.id],
        )
      ).rows[0].value.accepted_at;
      k = (
        await db.query<{ k: typeof k }>(
          "select public.get_kpi($1,now()-interval '1 day',$2::timestamptz) k",
          [ids.contributor, accepted],
        )
      ).rows[0].k;
      assert.equal(k.completed_pic, 0);
    },
  );
  await t.test(
    "versioned constrained extension fields validate and retain immutable v1",
    async () => {
      await actor(ids.super);
      const original = (
        await db.query<{ id: string; config: Record<string, unknown> }>(
          "select id,config from public.template_versions where version_no=1",
        )
      ).rows[0];
      const config = {
        ...original.config,
        extensionFields: [
          { key: "audience", label: "Audiens", type: "text", required: true },
          {
            key: "event_date",
            label: "Tanggal acara",
            type: "date",
            required: false,
          },
        ],
      };
      await db.query("select public.admin_command($1,$2::jsonb)", [
        "template_save",
        JSON.stringify({ id: original.id, config }),
      ]);
      const v = (
        await db.query<{ id: string }>(
          "select id from public.template_versions where published_at is null order by version_no desc",
        )
      ).rows[0];
      await db.query("select public.admin_command($1,$2::jsonb)", [
        "template_publish",
        JSON.stringify({ id: v.id }),
      ]);
      await actor(ids.user);
      let x = await cmd("create", {});
      const b = physical();
      await assert.rejects(
        cmd("submit", {
          request_id: x.id,
          expected_version: x.row_version,
          brief: b,
        }),
      );
      b.extensions = { audience: "Relawan demo", event_date: "2027-01-31" };
      x = await cmd("submit", {
        request_id: x.id,
        expected_version: x.row_version,
        brief: b,
      });
      assert.equal(x.status, "SUBMITTED");
      const same = (
        await db.query<{ config: Record<string, unknown> }>(
          "select config from public.template_versions where version_no=1",
        )
      ).rows[0].config;
      assert.deepEqual(same, original.config);
      const bad = physical();
      bad.extensions = { unknown: "not allowed" };
      const d = await cmd("create", {});
      await assert.rejects(
        cmd("save", {
          request_id: d.id,
          expected_version: d.row_version,
          brief: bad,
        }),
      );
      await actor(ids.pic);
      const projection = (
        await db.query<{ value: Record<string, unknown> }>(
          "select public.request_by_id($1) value",
          [x.id],
        )
      ).rows[0].value;
      assert.ok(!("brief_json" in projection));
    },
  );
  await t.test(
    "server pagination and per-id reads enforce owner scope",
    async () => {
      await actor(ids.user);
      const source = await cmd("create", {});
      const destination = await cmd("create", {});
      const asset = (
        await db.query<{ a: { id: string } }>(
          "select public.register_asset($1::jsonb) a",
          [
            JSON.stringify({
              request_id: source.id,
              purpose: "reference",
              filename: "Private source reference",
              drive_url:
                "https://drive.google.com/file/d/cross-request-reference/view",
            }),
          ],
        )
      ).rows[0].a;
      const malicious = physical();
      malicious.references = [
        {
          id: crypto.randomUUID(),
          label: "Cross request attempt",
          external_url: null,
          asset_id: asset.id,
        },
      ];
      await assert.rejects(
        cmd("save", {
          request_id: destination.id,
          expected_version: destination.row_version,
          brief: malicious,
        }),
        /File referensi tidak diizinkan/,
      );
      for (let i = 0; i < 20; i++) await cmd("create", {});
      const page = (
        await db.query<{
          p: { rows: Record<string, unknown>[]; total: number };
        }>("select public.request_page('mine','','','',1) p")
      ).rows[0].p;
      assert.equal(page.rows.length, 15);
      assert.ok(page.total > 20);
      assert.ok(page.rows.every((row) => !("brief" in row)));
      await assert.rejects(db.query("select public.request_page('all')"));
    },
  );
});
