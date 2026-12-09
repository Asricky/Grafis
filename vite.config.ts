import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { serviceWorker } from "./scripts/vite-sw.ts";

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: {
    port: 5173,
    strictPort: true,
    // Google asks for this header when Sign in with Google is tested over http://localhost.
    // Production keeps strict-origin-when-cross-origin (public/_headers).
    headers: { "Referrer-Policy": "no-referrer-when-downgrade" },
    proxy: { "/api": { target: "http://127.0.0.1:8788", changeOrigin: false } },
  },
  preview: { port: 4173 },
  build: { target: "es2022", chunkSizeWarningLimit: 700 },
});
