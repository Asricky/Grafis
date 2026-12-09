import { chromium } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
try {
  process.loadEnvFile(".env.local");
} catch {}
const phase = process.argv[2] ?? "after";
const base = process.env.GRAFIS_PREVIEW_URL ?? "http://127.0.0.1:3000";
const accounts = JSON.parse(await readFile(".local/accounts.json", "utf8"));
const browser = await chromium.launch();
await mkdir(`docs/design-evidence/${phase}`, { recursive: true });
const pages = [
  ["user1@grafis.test", ["/requests"]],
  ["user2@grafis.test", []],
  ["admin01@grafis.test", ["/dcm/dashboard", "/dcm/requests"]],
  ["superadmin1@grafis.test", ["/admin/settings", "/dcm/team"]],
];
try {
  const login = await browser.newPage();
  for (const width of [360, 390, 768, 1280, 1440]) {
    await login.setViewportSize({ width, height: 1000 });
    await login.goto(base + "/login");
    await login.screenshot({
      path: `docs/design-evidence/${phase}/login-${width}.png`,
      fullPage: true,
    });
  }
  await login.close();
  for (const [email, routes] of pages) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const a = accounts.find((x) => x.email === email);
    await page.goto(base + "/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Kata sandi", { exact: true }).fill(a.password);
    await page
      .getByRole("button", { name: /Masuk ke workspace|Masuk ke GRAFIS/ })
      .click();
    await page.waitForURL((u) => !u.pathname.includes("/login"));
    if (email === "user2@grafis.test") {
      if (
        !["127.0.0.1", "localhost"].includes(
          new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname,
        )
      )
        throw Error("Synthetic local evidence only");
      const client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        { auth: { persistSession: false } },
      );
      const { error } = await client.auth.signInWithPassword({
        email,
        password: a.password,
      });
      if (error) throw Error("Evidence login failed");
      const { data, error: queryError } = await client.rpc(
        "filtered_requests",
        { scope: "mine", filters: { q: "E2E Eskalasi seven-page PDF" } },
      );
      if (queryError) throw Error(queryError.message);
      const examples = [
        ["editor", data.find((r) => r.status === "DRAFT")],
        ["review", data.find((r) => r.status === "COMPLETED")],
      ];
      for (const [label, r] of examples) {
        if (!r) throw Error("Missing synthetic " + label + " evidence");
        for (const width of [360, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.goto(
            `${base}/requests/${r.id}${label === "editor" ? "/edit" : ""}`,
          );
          await page.waitForLoadState("networkidle");
          if (label === "editor")
            await page
              .getByRole("textbox", {
                name: "Copywriting Slide 1",
                exact: true,
              })
              .waitFor();
          if (
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            )
          )
            throw Error("Overflow " + label + " " + width);
          await page.screenshot({
            path: `docs/design-evidence/${phase}/workflow-${label}-${width}.png`,
          });
          await page
            .locator(label === "editor" ? ".unit-row" : "#review")
            .first()
            .scrollIntoViewIfNeeded();
          await page.screenshot({
            path: `docs/design-evidence/${phase}/workflow-${label}-content-${width}.png`,
          });
        }
      }
    }
    for (const route of routes)
      for (const width of [360, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(base + route);
        await page.getByRole("heading", { level: 1 }).waitFor();
        await page.waitForLoadState("networkidle");
        await page.screenshot({
          path: `docs/design-evidence/${phase}/${email.split("@")[0]}-${route.replaceAll("/", "_")}-${width}.png`,
          fullPage: true,
        });
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error("Overflow " + route + " " + width);
      }
    await context.close();
  }
  console.log("Captured real " + phase + " UI.");
} finally {
  await browser.close();
}
