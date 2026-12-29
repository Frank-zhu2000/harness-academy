import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const pagePath = sitePath("./handoff/");
const reviews: [string, string][] = [
  ["once", "minimal-loop/#result-code"],
  ["deny", "permissions-planning/#read-2"],
  ["stale", "permissions-planning/#replay"],
  ["next", "subagents-memory/#memory"],
];

for (const width of [1440, 390]) {
  test("从课程目录和三题复盘进入独立构建挑战 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    for (const origin of ["./#curriculum", "./challenges/#verification"]) {
      await page.goto(sitePath(origin));
      const link = page.getByRole("link", { name: /独立构建挑战/u });
      await expect(link).toHaveAttribute("href", pagePath);
      await link.click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("交接助手");
      await expect(page.locator("main")).toContainText("runShift");
      await expect(page.locator("main pre")).toHaveText("node demo.ts\nnode check.ts");
      await expect(page.locator("main details[open]")).toHaveCount(0);
    }
  });

  test("提示只在主动展开后显示，保留任务与独立的终端验收 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto(pagePath);
    const initial = await page.evaluate(() => JSON.stringify(localStorage));
    const scenes = page.locator("#evidence details");
    await expect(scenes).toHaveCount(reviews.length);
    for (const [i, [command, target]] of reviews.entries()) {
      const scene = scenes.nth(i);
      const toggle = scene.locator("summary");
      await expect(toggle).toContainText("node demo.ts " + command);
      const link = scene.getByRole("link", { includeHidden: true });
      await expect(link).toBeHidden();
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", sitePath("./learn/" + target));
      await expect(toggle).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.keyboard.press("Space");
      await expect(link).toBeHidden();
    }
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(initial);
    const count = page.getByText("20 / 20", { exact: true });
    await expect(count).toBeVisible();
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await count.evaluate(node => node.getClientRects().length)).toBe(1);
  });
}

test("即使禁用脚本也可读任务书、展开提示并下载两个独立项目", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL ?? "" });
  try {
    const page = await context.newPage();
    await page.goto(pagePath);
    const starter = page.getByRole("link", { name: "下载起始包" });
    await expect(starter).toBeVisible();
    const reference = page.locator('a[download][href*="Reference"]');
    await expect(reference).toBeHidden();
    for (const kind of ["Starter", "Reference"]) {
      if (kind === "Reference") await page.locator("summary").filter({ hasText: "参考解" }).click();
      const link = kind === "Starter" ? starter : reference;
      const file = "Shift-Handoff-" + kind + ".zip";
      await expect(link).toHaveAttribute("href", sitePath("./downloads/" + file));
      const ready = page.waitForEvent("download");
      await link.click();
      const download = await ready;
      expect(download.suggestedFilename()).toBe(file);
      expect(readFileSync(await download.path()).equals(readFileSync("apps/web/public/downloads/" + file))).toBe(true);
    }
  } finally {
    await context.close();
  }
});
