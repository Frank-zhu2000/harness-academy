import { sitePath } from "../helpers/site-path.js";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

async function fits(page: Page) {
  const width = await page.evaluate(() => ({
    viewport: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(width.viewport).toBe(390);
  expect(width.scroll).toBeLessThanOrEqual(width.viewport);
}

test("竖屏触控切换事件、上下文、历史和源码，刷新保留同一次请求", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=6"));
  const position = page.getByTestId("step-position");
  const panel = page.getByRole("group", { name: "回放面板" });
  await expect(position).toHaveText("6 / 8");
  await expect(panel).toBeVisible();
  const context = panel.getByRole("button", { name: "请求上下文" });
  await context.tap();
  await expect(context).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
  await expect(page.getByRole("heading", { name: "运行时间线" })).toBeHidden();
  await page.getByRole("button", { name: "全部历史" }).tap();
  await expect(page.getByTestId("public-history").locator("li")).toHaveCount(6);
  await fits(page);
  await panel.getByRole("button", { name: "源码定位" }).tap();
  const source = page.getByRole("region", { name: "固定版本源码正文" });
  await expect(source).toBeVisible();
  await page.getByRole("button", { name: "查看文件全文" }).tap();
  await expect(source.locator('[data-line-number="1"]')).toHaveCount(1);
  await fits(page);
  await panel.getByRole("button", { name: "事件与结果" }).tap();
  await expect(page.getByTestId("event-content")).toBeVisible();
  await expect(source).toBeHidden();
  await page.reload();
  await expect(position).toHaveText("6 / 8");
  await context.tap();
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
  await fits(page);
});

test("长 Diff 在自身区域滚动，文档宽度不受影响", async ({ page }) => {
  await page.goto(sitePath("./diff/lesson-06/"));
  const diff = page.getByRole("region", { name: "章节代码差异" });
  await expect(diff).toContainText("diff --git");
  await expect(diff).toHaveAttribute("tabindex", "0");
  await diff.focus();
  await expect(diff).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => diff.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await fits(page);
});
