import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const project = sitePath("./first-harness/");
const archive = "First-Harness-Adapter.zip";

for (const width of [1440, 390]) {
  test.describe(width + "px 选做练习", () => {
    const mobile = width === 390;
    test.use({ viewport: { width, height: mobile ? 844 : 980 }, hasTouch: mobile, reducedMotion: "reduce" });

    test("从六步验收进入进阶篇，下载后保留原进度", async ({ page }) => {
      await page.goto(project + "#step-6");
      await expect(page.locator("#step-6")).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("button", { name: "标记本步完成" }).click();
      const progress = page.getByText("自记 1 / 6", { exact: true });
      await expect(progress).toBeVisible();
      const saved = await page.evaluate(() => Object.entries(localStorage));
      await page.getByRole("link", { name: "最终验收" }).click();
      await expect(page.locator("#verification summary")).toHaveText("对照参考实现");
      const adapter = page.locator("#verification ~ details#model-adapter");
      const toggle = adapter.locator("summary");
      await expect(toggle).toHaveText("选做 · 接入真实模型");
      await expect(adapter).toHaveJSProperty("open", false);
      const download = adapter.locator("a[download]");
      await expect(download).toBeHidden();
      if (mobile) await toggle.tap();
      else await toggle.press("Enter");
      await expect(adapter).toHaveJSProperty("open", true);
      await expect(download).toBeVisible();
      await expect(download).toHaveAccessibleName("下载进阶练习包");
      await expect(download).toHaveAttribute("href", sitePath("./downloads/" + archive));
      await expect(adapter.locator("pre")).toHaveText("node adapter/demo.ts\nnode adapter/check.ts");
      await expect(adapter).toContainText("node adapter/demo.ts once");
      await expect(adapter).toContainText("adapter/bridge.ts");
      await expect(adapter).toContainText("adapter/README.md");
      await expect(adapter).toContainText("可能产生费用");
      await expect(adapter.locator("input, textarea, form")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (!mobile) {
        await page.keyboard.press("Tab");
        await expect(download).toBeFocused();
      }
      const waiting = page.waitForEvent("download");
      if (mobile) await download.tap();
      else await page.keyboard.press("Enter");
      const file = await waiting;
      expect(file.suggestedFilename()).toBe(archive);
      expect(await readFile(await file.path())).toEqual(await readFile("apps/web/public/downloads/" + archive));
      if (mobile) await toggle.tap();
      else await toggle.press("Space");
      await expect(download).toBeHidden();
      await expect(adapter).toHaveJSProperty("open", false);
      await expect(progress).toBeVisible();
      expect(await page.evaluate(() => Object.entries(localStorage))).toEqual(saved);
    });
  });
}
