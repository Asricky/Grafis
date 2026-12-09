import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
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
  id: string;
  email: string;
  password: string;
}[];
test("local invitation email, activation and individual password setup", async ({
  page,
  browser,
}) => {
  const a = accounts.find((x) => x.email === "superadmin1@grafis.test")!;
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(a.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(a.password);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await expect(page).toHaveURL("/admin/overview");
  await page.goto("/admin/users");
  await page.getByText("Undang pengguna", { exact: true }).click();
  const form = page.locator("details .admin-form").first();
  const email = `invite-${randomBytes(6).toString("hex")}@grafis.test`;
  await form
    .getByLabel("Nama", { exact: true })
    .fill("Requester Undangan Demo");
  await form.getByLabel("Email", { exact: true }).fill(email);
  await form.getByRole("button", { name: "Kirim undangan" }).click();
  await expect(form.getByRole("status")).toHaveText("Undangan dikirim.");
  let id = "";
  await expect
    .poll(async () => {
      const res = await fetch("http://127.0.0.1:54324/api/v1/messages");
      const mail = (await res.json()) as {
        messages: { ID: string; To: { Address: string }[] }[];
      };
      id =
        mail.messages.find((m) => m.To.some((t) => t.Address === email))?.ID ??
        "";
      return !!id;
    })
    .toBe(true);
  const res = await fetch(`http://127.0.0.1:54324/api/v1/message/${id}`);
  const mail = (await res.json()) as { HTML: string };
  const links = [...mail.HTML.matchAll(/href="([^"]+)"/g)].map((m) =>
    m[1].replaceAll("&amp;", "&"),
  );
  const verify = links.find((l) => l.includes("/auth/v1/verify"))!;
  expect(!!verify).toBe(true);
  const context = await browser.newContext();
  const invited = await context.newPage();
  await invited.goto(verify);
  await expect(
    invited.getByRole("heading", { name: "Profil Saya" }),
  ).toBeVisible();
  const password = randomBytes(18).toString("base64url") + "aA7!";
  await invited.getByLabel("Kata sandi baru").fill(password);
  await invited.getByRole("button", { name: "Perbarui kata sandi" }).click();
  await expect(
    invited.getByText("Kata sandi diperbarui.", { exact: true }),
  ).toBeVisible();
  await context.close();
});
test("superadmin management pages, named KPI and CSV load from real database", async ({
  page,
}) => {
  const a = accounts.find((x) => x.email === "superadmin1@grafis.test")!;
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(a.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(a.password);
  await page.getByRole("button", { name: "Masuk ke workspace" }).click();
  await expect(page).toHaveURL("/admin/overview");
  for (const [url, heading] of [
    ["/admin/users", "Pengguna"],
    ["/admin/departments", "Departemen"],
    ["/admin/templates", "Templates"],
    ["/admin/settings", "Pengaturan"],
    ["/admin/audit", "Audit Log"],
    ["/dcm/team", "Tim & KPI"],
  ]) {
    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Data belum dapat dimuat", { exact: true }),
    ).toHaveCount(0);
  }
  const csv = await page.request.get("/api/export");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("Deadline awal UTC");
});
test("concurrent demotion preserves one active superadmin atomically", async () => {
  const entries = accounts.filter(
    (a) =>
      a.email === "superadmin1@grafis.test" ||
      a.email === "superadmin2@grafis.test",
  );
  const clients = await Promise.all(
    entries.map(async (a) => {
      const c = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false } },
      );
      expect((await c.auth.signInWithPassword(a)).error).toBeNull();
      return c;
    }),
  );
  const profiles = await Promise.all(
    clients.map((c, i) =>
      c.from("profiles").select("*").eq("id", entries[i].id).single(),
    ),
  );
  let results;
  try {
    results = await Promise.all(
      clients.map((c, i) =>
        c.rpc("admin_command", {
          action: "user",
          payload: { ...profiles[i].data, role: "requester", is_active: true },
        }),
      ),
    );
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.filter((r) => r.error)).toHaveLength(1);
  } finally {
    const survivor = results?.findIndex((r) => r.error) ?? 0;
    for (const profile of profiles)
      await clients[survivor].rpc("admin_command", {
        action: "user",
        payload: profile.data,
      });
  }
});
