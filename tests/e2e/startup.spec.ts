import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

for (const { width, height, scale } of [
  { width: 390, height: 844, scale: 2 },
  { width: 1440, height: 940, scale: 1 },
]) {
  test.describe(width + "px 首屏", () => {
    const touch = width === 390;
    test.use({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: scale,
      reducedMotion: "reduce",
    });

    test("首页尚未接管交互时的第一次操作仍生效一次", async ({ page }) => {
      let resume: () => void = () => undefined;
      const gate = new Promise<void>(resolve => {
        resume = resolve;
      });
      await page.route("**/_next/static/chunks/**/*.js", async route => {
        await gate;
        await route.continue();
      });
      try {
        await page.goto(sitePath("./"), { waitUntil: "commit" });
        const demo = page.getByRole("region", { name: "第一课脚本回放" });
        const next = demo.getByRole("button", { name: "下一步" });
        await expect(demo.getByRole("heading")).toHaveText("工具结果");
        if (touch) await next.tap();
        else await next.click();
      } finally {
        resume();
      }
      const heading = page.getByRole("region", { name: "第一课脚本回放" }).getByRole("heading");
      await expect(heading).toHaveText("再次请求");
      await expect(page.locator(".packet")).toContainText("4 条消息");
      await page.getByRole("button", { name: "上一步", exact: true }).click();
      await expect(heading).toHaveText("工具结果");
    });

    test("按屏幕选图，不重复请求原图或提前下载课文", async ({ page }) => {
      const images: string[] = [];
      const chapters: string[] = [];
      page.on("request", request => {
        const path = new URL(request.url()).pathname;
        if (/\/illustrations\/.*silk-.*\.webp$/u.test(path)) images.push(path);
        if (/\/(?:learn|playground|cases)\/.+\/__next.+txt$/u.test(path)) chapters.push(path);
      });
      await page.goto(sitePath("./"), { waitUntil: "networkidle" });
      const loaded = await page.locator(".silk img").evaluateAll(async elements =>
        Promise.all(
          elements.map(async element => {
            if (!(element instanceof HTMLImageElement)) throw new Error("流线图不是图片");
            await element.decode();
            return new URL(element.currentSrc).pathname;
          }),
        ),
      );
      expect(loaded).toHaveLength(5);
      expect(images.sort()).toEqual(loaded.sort());
      for (const link of loaded) expect(link).toContain("/illustrations/" + (touch ? "700" : "1050") + "/");
      expect(chapters).toEqual([]);
    });
  });
}
