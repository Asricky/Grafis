import { test, expect, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { sevenSlide } from "../fixtures";
import { toWib } from "../../lib/domain";
try {
  process.loadEnvFile(".env.local");
} catch {}
if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname,
  )
)
  throw Error("Local only");
const accounts = JSON.parse(readFileSync(".local/accounts.json", "utf8")) as {
  id: string;
  email: string;
  password: string;
}[];
const acct = (email: string) => accounts.find((a) => a.email === email)!;
async function client(email: string) {
  const c = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  expect((await c.auth.signInWithPassword(acct(email))).error).toBeNull();
  return c;
}
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page
    .getByLabel("Kata sandi", { exact: true })
    .fill(acct(email).password);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await expect(page).not.toHaveURL(/login/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
test("v03 proker/format persists, seven-page PDF guard, PJ Sosmed publication and filtered calendar", async ({
  page,
}) => {
  const owner = await client("user2@grafis.test"),
    pic = await client("admin01@grafis.test"),
    superadmin = await client("superadmin1@grafis.test");
  const { data: profile } = await owner
    .from("profiles")
    .select("department_id")
    .eq("id", acct("user2@grafis.test").id)
    .single();
  const proker = await superadmin.rpc("eskalasi_admin", {
    action: "program",
    payload: {
      name: "Synthetic v03 e2e program",
      department_id: profile!.department_id,
      kind: "ad_hoc",
      is_active: true,
    },
  });
  expect(proker.error).toBeNull();
  let r = (await owner.rpc("grafis_command", { action: "create", payload: {} }))
    .data;
  const b = sevenSlide();
  b.title = "E2E Eskalasi seven-page PDF";
  b.work_program_id = proker.data.id;
  b.format_code = "ig_feed_carousel";
  let result = await owner.rpc("grafis_command", {
    action: "save",
    payload: { request_id: r.id, expected_version: r.row_version, brief: b },
  });
  expect(result.error).toBeNull();
  r = result.data;
  await login(page, "user2@grafis.test");
  await page.goto(`/requests/${r.id}/edit`);
  await expect(
    page.getByRole("combobox", { name: "Program Kerja", exact: true }),
  ).toHaveValue(proker.data.id);
  await page
    .getByRole("textbox", { name: "Copywriting Slide 1", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Simpan draft", exact: true }).click();
  await expect(
    page.getByText("Draft tersimpan.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Format", exact: true }),
  ).toHaveValue("ig_feed_carousel");
  await page
    .getByRole("button", { name: "Ajukan request", exact: true })
    .click();
  await expect(page.getByText("Diajukan", { exact: true })).toBeVisible();
  r = (await owner.rpc("request_by_id", { rid: r.id })).data;
  for (const [action, extra] of [
    [
      "queue",
      {
        pic_id: acct("admin01@grafis.test").id,
        contributors: [],
        agreed_due_at: b.requested_due_at,
      },
    ],
    ["start", {}],
    [
      "responsibility",
      {
        responsibility: "social_publisher",
        member_id: acct("admin02@grafis.test").id,
        reason: "Synthetic publication handoff",
      },
    ],
  ] as const) {
    result = await pic.rpc("grafis_command", {
      action,
      payload: { request_id: r.id, expected_version: r.row_version, ...extra },
    });
    expect(result.error).toBeNull();
    r = result.data;
  }
  await login(page, "admin01@grafis.test");
  await page.goto(`/requests/${r.id}`);
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 7; i++) pdf.addPage([300, 400]);
  const bytes = await pdf.save();
  const res = await page.request.post("/api/assets", {
    headers: { origin: new URL(page.url()).origin },
    multipart: {
      request_id: r.id,
      purpose: "review",
      file: {
        name: "Synthetic seven outputs.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(bytes),
      },
    },
  });
  expect(res.status()).toBe(200);
  const asset = await res.json();
  const { data: outputs } = await pic
    .from("request_deliverables")
    .select("id")
    .eq("request_id", r.id)
    .order("sort_order");
  const mappings = outputs!.map((o, i) => ({
    deliverable_id: o.id,
    asset_id: asset.id,
    page_number: i + 1,
  }));
  const invalid = await pic.rpc("grafis_command", {
    action: "publish",
    payload: {
      request_id: r.id,
      expected_version: r.row_version,
      mappings: mappings.map((m, i) =>
        i === 6 ? { ...m, page_number: 8 } : m,
      ),
    },
  });
  expect(invalid.error).not.toBeNull();
  result = await pic.rpc("grafis_command", {
    action: "publish",
    payload: { request_id: r.id, expected_version: r.row_version, mappings },
  });
  expect(result.error).toBeNull();
  r = result.data;
  const { data: versions } = await owner
    .from("review_versions")
    .select("id")
    .eq("request_id", r.id);
  result = await owner.rpc("grafis_command", {
    action: "approve",
    payload: {
      request_id: r.id,
      expected_version: r.row_version,
      version_id: versions![0].id,
      checked: true,
    },
  });
  expect(result.error).toBeNull();
  await login(page, "admin02@grafis.test");
  await page.goto(`/requests/${r.id}`);
  await page.getByText("Catat publikasi manual", { exact: true }).click();
  await page
    .getByLabel("Waktu aktual (WIB)")
    .fill(toWib(new Date(Date.now() - 60000).toISOString()));
  await page
    .getByLabel("URL posting HTTPS")
    .fill("https://example.com/synthetic-publication");
  await page
    .getByRole("button", { name: "Catat publikasi", exact: true })
    .click();
  await expect(
    page.getByText("Dipublikasikan · catatan manual", { exact: true }),
  ).toBeVisible();
  await page.goto("/calendar?kind=actual_publication");
  await expect(page.getByText(b.title, { exact: true }).first()).toBeVisible();
  await page.goto(
    `/dcm/requests?format=ig_feed_carousel&program=${proker.data.id}`,
  );
  await expect(
    page.getByRole("link", { name: new RegExp(b.title) }),
  ).toBeVisible();
  await page.setViewportSize({ width: 360, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
});
test("keyboard drawer, reduced transparency, all new admin pages and five viewport visual gate", async ({
  page,
}) => {
  await login(page, "superadmin1@grafis.test");
  mkdirSync("docs/design-evidence/final", { recursive: true });
  for (const route of [
    "/admin/programs",
    "/admin/liaisons",
    "/admin/policies",
    "/admin/settings",
    "/dcm/team",
    "/calendar",
  ])
    for (const width of [360, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        route + " " + width,
      ).toBe(false);
      await page.screenshot({
        path: `docs/design-evidence/final/${route.replaceAll("/", "_")}-${width}.png`,
      });
    }
  await page.setViewportSize({ width: 360, height: 900 });
  await page
    .getByRole("button", { name: "Buka navigasi", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Navigasi workspace" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Buka navigasi", exact: true }),
  ).toBeFocused();
  await page.evaluate(
    () => (document.documentElement.dataset.reduceTransparency = "true"),
  );
  expect(
    await page
      .locator(".topbar")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toBe("none");
});
