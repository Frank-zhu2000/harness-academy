import { defineConfig } from "@playwright/test";

// 由静态服务器传入实际监听端口。单独启动 Playwright 时兼容手动预览。
const port = Number(process.env.HARNESS_E2E_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("静态预览端口无效");
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const stamp = process.env.HARNESS_E2E_RUN ?? new Date().toISOString().replace(/[:.]/gu, "-");
if (!/^[0-9TZ-]+$/u.test(stamp)) throw new Error("验收时间戳格式无效");
process.env.HARNESS_E2E_RUN = stamp;
const run = ".verification/browser-" + (prefix ? "pages-" : "root-") + stamp;
export default defineConfig({
  testDir: "./tests/e2e", workers: 1, fullyParallel: false,
  outputDir: run + "/artifacts",
  reporter: [["list"], ["json", { outputFile: run + "/report.json" }]], timeout: 30_000,
  use: { baseURL: "http://127.0.0.1:" + port, viewport: { width: 1440, height: 1000 },
    channel: "msedge", headless: true, screenshot: "only-on-failure", trace: "retain-on-failure" },
});
