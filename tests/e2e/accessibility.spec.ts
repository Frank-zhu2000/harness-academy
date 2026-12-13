import { sitePath } from "../helpers/site-path.js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectReady, readerRoutes } from "./site-routes.js";

for (const route of [...readerRoutes, "unknown-static-route/"]) {
  test("无障碍检查 " + route, async ({ page }, info) => {
    const response = await page.goto(sitePath(route));
    expect(response?.status()).toBe(route === "unknown-static-route/" ? 404 : 200);
    await expectReady(page, route);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await expectReady(page, route);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const result = await new AxeBuilder({ page }).analyze();
      const violations = result.violations.map(v => ({
        id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map(n => ({ target: n.target, reason: n.failureSummary })),
      }));
      await info.attach("axe-" + width, {
        body: JSON.stringify({ width, route, violations, incomplete: result.incomplete.map(r => r.id) }),
        contentType: "application/json",
      });
      const blocking = violations.filter(v => v.impact === "critical" || v.impact === "serious");
      expect.soft(blocking, route + " " + width + "px").toEqual([]);
    }
  });
}

test("减少动态效果时，可从跳过导航入口进入正文并用键盘操作回放", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(sitePath("./playground/lesson-01-scripted/"));
  const player = page.getByTestId("trace-player");
  await expect(player).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "跳到正文" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(url => url.hash === "#main");
  for (let i = 0; i < 6 && !(await player.evaluate(element => element === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(player).toBeFocused();
  await expect(player).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "播放", exact: true })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "暂停", exact: true })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "播放", exact: true })).toBeFocused();
});
