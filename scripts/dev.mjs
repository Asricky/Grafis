// Local development: the Pages Functions API on :8788 (wrangler, KV-backed storage unless
// Google credentials are set in .dev.vars) and the Vite dev server on :5173, which proxies /api.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

if (!existsSync(".dev.vars")) {
  writeFileSync(
    ".dev.vars",
    [
      `SESSION_SECRET=${randomBytes(32).toString("hex")}`,
      "DEV_LOGIN=1",
      "# ADMIN_EMAILS=you@gmail.com",
      "# GOOGLE_CLIENT_ID=",
      "# SHEET_ID=",
      "# GOOGLE_SERVICE_ACCOUNT={...}",
      "",
    ].join("\n"),
  );
  console.log("Created .dev.vars with a random SESSION_SECRET and DEV_LOGIN=1.");
}

mkdirSync(".wrangler/dev-public", { recursive: true });
writeFileSync(".wrangler/dev-public/index.html", "<!doctype html><title>API</title><p>API server. Open http://localhost:5173</p>");

// Start each CLI's own entry script with this Node binary: no shell, so arguments are passed as-is
// on every platform and stopping the dev script stops both servers.
const run = (pkg, bin, args) => spawn(process.execPath, [fileURLToPath(import.meta.resolve(`${pkg}/package.json`)).replace(/package\.json$/, bin), ...args], { stdio: "inherit" });
const children = [
  run("wrangler", "bin/wrangler.js", ["pages", "dev", ".wrangler/dev-public", "--port", "8788", "--ip", "127.0.0.1", "--kv", "DEV_DB", "--show-interactive-dev-session=false"]),
  run("vite", "bin/vite.js", ["--port", "5173", "--strictPort"]),
];
const stop = () => children.forEach((c) => c.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const c of children) c.on("exit", (code) => { stop(); process.exit(code ?? 0); });
