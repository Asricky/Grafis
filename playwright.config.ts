import { defineConfig } from "@playwright/test";
const port = Number(process.env.GRAFIS_TEST_PORT ?? 3000);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run start -- --port ${port}`,
    url: baseURL + "/login",
    reuseExistingServer: true,
    timeout: 120000,
  },
});
