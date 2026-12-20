import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5175,
    strictPort: true,
    host: true,
  },
  preview: {
    port: 5175,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: "./src/test-setup.ts",
    css: true,
  },
});
