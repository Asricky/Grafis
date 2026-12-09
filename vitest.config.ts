import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts so tests do not load the React, Tailwind and service worker plugins.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
