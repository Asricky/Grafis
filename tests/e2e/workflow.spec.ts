import { test, expect, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { sevenSlide } from "../fixtures";
import { syntheticPng } from "../../scripts/synthetic-png";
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
  role: string;
}[];
const account = (email: string) => accounts.find((a) => a.email === email)!;
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page
    .getByLabel("Kata sandi", { exact: true })
    .fill(account(email).password);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await expect(page).not.toHaveURL(/login/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
async function client(email: string) {
  const c = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await c.auth.signInWithPassword(account(email));
  if (error) throw error;
  return c;
}
test("requester seven-slide editor persists duplicate/reorder and submit, DCM publishes, owner approves", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const adminContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const owner = await ownerContext.newPage();
  const admin = await adminContext.newPage();
  const c = await client("user2@grafis.test");
  const draft = await c.rpc("grafis_command", {
    action: "create",
    payload: {},
  });
  expect(draft.error).toBeNull();
  const b = sevenSlide();
  b.title = "E2E — Tujuh slide kolaborasi";
  const saved = await c.rpc("grafis_command", {
    action: "save",
    payload: {
      request_id: draft.data.id,
      expected_version: draft.data.row_version,
      brief: b,
    },
  });
  expect(saved.error).toBeNull();
  const id = draft.data.id;
  await login(owner, "user2@grafis.test");
  await owner.goto(`/requests/${id}/edit`);
  await expect(owner.locator(".unit-row")).toHaveCount(7);
  await expect(
    owner.getByRole("textbox", { name: "Copywriting Slide 3", exact: true }),
  ).toContainText("🌱");
  await owner
    .locator(".unit-row")
    .first()
    .locator("input[type=file]")
    .setInputFiles({
      name: "Synthetic reference.png",
      mimeType: "image/png",
      buffer: syntheticPng(1),
    });
  await expect(
    owner
      .locator(".unit-row")
      .first()
      .getByRole("link", { name: "Lihat file privat" }),
  ).toBeVisible();
  await expect(
    owner.getByRole("textbox", { name: "Copywriting Slide 3", exact: true }),
  ).toContainText("🌱");
  await owner
    .getByRole("button", { name: "Duplikat Slide 2", exact: true })
    .click();
  await expect(owner.locator(".unit-row")).toHaveCount(8);
  await owner
    .getByRole("button", { name: "Naikkan Slide 3", exact: true })
    .click();
  owner.once("dialog", (d) => d.accept());
  await owner
    .getByRole("button", { name: "Hapus Slide 3", exact: true })
    .click();
  await expect(owner.locator(".unit-row")).toHaveCount(7);
  await owner
    .getByRole("button", { name: "Simpan draft", exact: true })
    .click();
  await expect(
    owner.getByText("Draft tersimpan.", { exact: true }),
  ).toBeVisible();
  await owner.reload();
  await expect(owner.locator(".unit-row")).toHaveCount(7);
  await owner.setViewportSize({ width: 360, height: 900 });
  await owner.waitForLoadState("networkidle");
  await expect(
    owner.getByRole("heading", { name: "Ceritakan kebutuhanmu." }),
  ).toBeVisible();
  await owner.evaluate(() => scrollTo(0, 0));
  expect(
    await owner.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  mkdirSync("docs/screenshots", { recursive: true });
  await owner.screenshot({
    path: "docs/screenshots/brief-editor-360.png",
    fullPage: true,
  });
  await owner.setViewportSize({ width: 1440, height: 1000 });
  await owner
    .getByRole("button", { name: "Ajukan request", exact: true })
    .click();
  await expect(owner).toHaveURL(`/requests/${id}`);
  await expect(owner.getByText("Diajukan", { exact: true })).toBeVisible();
  const { data: references } = await c
    .from("assets")
    .select("id")
    .eq("request_id", id)
    .eq("purpose", "reference");
  const preview = await owner.request.get(`/api/assets/${references![0].id}`);
  expect(preview.status()).toBe(200);
  expect(preview.headers()["content-type"]).toContain("image/png");
  await login(admin, "admin01@grafis.test");
  await admin.goto(`/requests/${id}`);
  await admin
    .getByLabel("PIC DCM *")
    .selectOption(account("admin01@grafis.test").id);
  await admin.getByRole("button", { name: "Masukkan antrean" }).click();
  await expect(admin.getByText("Dalam Antrean", { exact: true })).toBeVisible();
  await admin
    .getByRole("button", { name: "Mulai produksi", exact: true })
    .click();
  await expect(
    admin.getByText("Sedang Dikerjakan", { exact: true }),
  ).toBeVisible();
  const pic = await client("admin01@grafis.test");
  const { data: outputs } = await pic
    .from("request_deliverables")
    .select("*")
    .eq("request_id", id)
    .order("sort_order");
  for (let i = 0; i < 7; i++) {
    const { data: a, error } = await pic.rpc("register_asset", {
      payload: {
        request_id: id,
        purpose: "review",
        filename: `Review ${i + 1}`,
        drive_url: `https://drive.google.com/file/d/synthetic${i}/view`,
      },
    });
    expect(error).toBeNull();
    await admin.reload();
    await admin.locator(`select[name="${outputs![i].id}"]`).selectOption(a.id);
  }
  // Reload resets unsubmitted mappings, so assign complete mapping after all assets exist.
  const { data: assets } = await pic
    .from("assets")
    .select("*")
    .eq("request_id", id)
    .order("filename");
  for (let i = 0; i < 7; i++)
    await admin
      .locator(`select[name="${outputs![i].id}"]`)
      .selectOption(assets![i].id);
  await admin.getByRole("button", { name: "Terbitkan versi lengkap" }).click();
  await expect(
    admin.getByText("Menunggu Review", { exact: true }),
  ).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole("tab")).toHaveCount(7);
  await owner.setViewportSize({ width: 360, height: 900 });
  expect(
    await owner.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await owner.screenshot({
    path: "docs/screenshots/review-360.png",
    fullPage: true,
  });
  await owner.setViewportSize({ width: 1440, height: 1000 });
  await owner
    .getByLabel("Komentar", { exact: true })
    .fill("Output pertama sudah sesuai brief.");
  await owner.getByRole("button", { name: "Kirim komentar" }).click();
  await expect(
    owner.getByText("Output pertama sudah sesuai brief."),
  ).toBeVisible();
  await owner
    .getByLabel("Saya menyetujui seluruh hasil desain versi ini.")
    .check();
  await owner.getByRole("button", { name: "Konfirmasi persetujuan" }).click();
  await expect(owner.getByText("Selesai", { exact: true })).toBeVisible();
  await owner.reload();
  await expect(owner.getByText("Selesai", { exact: true })).toBeVisible();
  await expect(
    owner.getByText(
      "Persetujuan tersimpan. Arsip Drive final masih perlu dikonfirmasi.",
    ),
  ).toBeVisible();
  await admin.reload();
  await admin
    .getByLabel("Tautan arsip versi final")
    .fill("https://drive.google.com/drive/folders/synthetic-final");
  await admin
    .getByLabel(
      "Saya telah memeriksa versi final dan akses Drive terbatas yang sesuai.",
    )
    .check();
  await admin.getByRole("button", { name: "Catat konfirmasi manual" }).click();
  await expect(admin.locator(".archive-section .success")).toContainText(
    "Dikonfirmasi manual oleh DCM",
  );
  const { data: jobs } = await pic
    .from("integration_jobs")
    .select("id")
    .eq("request_id", id);
  expect(jobs).toHaveLength(1);
  await ownerContext.close();
  await adminContext.close();
});
test("role logins, protected URL, mobile and desktop overflow", async ({
  browser,
}) => {
  mkdirSync("docs/screenshots", { recursive: true });
  for (const email of [
    "user1@grafis.test",
    "admin01@grafis.test",
    "superadmin1@grafis.test",
  ]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, email);
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      if (email.startsWith("user")) await page.goto("/requests");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      expect(overflow, `${email} ${width}`).toBe(false);
      if (width === 360 || width === 1440)
        await page.screenshot({
          path: `docs/screenshots/${email.split("@")[0]}-${width}.png`,
          fullPage: true,
        });
    }
    if (email.startsWith("user")) {
      await page.goto("/admin/users");
      await expect(
        page.getByRole("heading", { name: "Halaman tidak tersedia" }),
      ).toBeVisible();
    }
    await context.close();
  }
});
test("direct Supabase API rejects other owner, escalation, inactive and private storage", async () => {
  const other = await client("user3@grafis.test");
  const list = await other.rpc("list_requests");
  expect(list.error).toBeNull();
  expect(
    list.data.every(
      (r: { requester_id: string }) =>
        r.requester_id === account("user3@grafis.test").id,
    ),
  ).toBe(true);
  expect(
    (
      await other
        .from("profiles")
        .update({ role: "super_admin" })
        .eq("id", account("user3@grafis.test").id)
    ).error,
  ).not.toBeNull();
  const pic = await client("admin01@grafis.test");
  const { data: a } = await pic.from("assets").select("*").limit(1).single();
  expect(
    (
      await other.storage
        .from("grafis-private")
        .createSignedUrl(a.private_object_path, 60)
    ).error,
  ).not.toBeNull();
  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
  expect(
    (await anon.rpc("grafis_command", { action: "create", payload: {} })).error,
  ).not.toBeNull();
  expect(
    (
      await anon.auth.signUp({
        email: "unauthorized@grafis.test",
        password: "Synthetic!123456",
      })
    ).error,
  ).not.toBeNull();
});
