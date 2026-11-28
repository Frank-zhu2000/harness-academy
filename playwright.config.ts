import { defineConfig } from "@playwright/test";

const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export default defineConfig({
  testDir: "./tests/e2e", workers: 1, fullyParallel: false,
  outputDir: `.verification/browser-${new Date().toISOString().replace(/[:.]/gu, "-")}`,
  reporter: "list", timeout: 30_000,
  use: { baseURL: `http://127.0.0.1:4173${prefix}/`, viewport: { width: 1440, height: 1000 },
    channel: "msedge", headless: true, screenshot: "only-on-failure", trace: "retain-on-failure" },
});
