import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { serviceWorker } from "./scripts/vite-sw.ts";

// public/motion keeps fixed file names and is cached for a week, so a new render would not reach
// browsers that already have the old one. Each file's URL carries a short hash of its bytes instead
// (see src/lib/motion.ts). Restart the dev server after copying a new render in.
function motionRevisions(): Record<string, string> {
  const dir = new URL("./public/motion/", import.meta.url);
  const revs: Record<string, string> = {};
  for (const file of readdirSync(dir)) revs[file] = createHash("sha256").update(readFileSync(new URL(file, dir))).digest("hex").slice(0, 10);
  return revs;
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  define: { __MOTION_REVS__: JSON.stringify(motionRevisions()) },
  server: {
    port: 5173,
    strictPort: true,
    // Google asks for this header when Sign in with Google is tested over http://localhost.
    // Production keeps strict-origin-when-cross-origin (public/_headers).
    headers: { "Referrer-Policy": "no-referrer-when-downgrade" },
    proxy: { "/api": { target: "http://127.0.0.1:8788", changeOrigin: false } },
  },
  preview: { port: 4173 },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 700,
    // Fonts always ship as files: the CSP allows `font-src 'self'` only, which blocks data: URLs.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/i.test(file) ? false : undefined),
  },
});
