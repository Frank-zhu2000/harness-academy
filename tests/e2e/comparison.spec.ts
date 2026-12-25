import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

for (const exercise of [
  { slug: "context-engineering", right: "能否完成", wrong: "任务一定成功", alt: "两次都要", result: "MODEL_REFUSAL", links: 2, path: "lesson-04-scripted/?step=18" },
  { slug: "subagents-memory", right: "只有第二次", wrong: "都能看到，子任务", alt: "两个子任务都能", result: "新确认 0 次", links: 4, path: "lesson-06-next-session/?step=10" },
]) {
  test(exercise.slug + " 独立判断后核对实测、打开对应回放，重试不写入进度", async ({ page }) => {
    await page.goto(sitePath("./learn/" + exercise.slug + "/#exercise"), { waitUntil: "networkidle" });
    const panel = page.locator("#exercise ~ .comparison");
    await expect(panel).toHaveCount(1);
    const answer = panel.getByRole("status");
    const links = panel.getByRole("link");
    await expect(links).toHaveCount(0);
    await expect(answer).toBeEmpty();
    for (const wrong of [exercise.wrong, exercise.alt]) {
      await panel.getByRole("button", { name: new RegExp(wrong) }).press("Enter");
      await expect(answer).toContainText("再想一步");
      await expect(panel).toContainText(exercise.result);
    }
    await panel.getByRole("button", { name: new RegExp(exercise.right) }).press("Space");
    await expect(answer).toContainText("判断正确");
    await expect(links).toHaveCount(exercise.links);
    const [replay] = await Promise.all([page.waitForEvent("popup"), links.last().click()]);
    await expect(replay).toHaveURL(sitePath("./playground/" + exercise.path));
    await expect(replay.getByTestId("step-position")).toContainText(exercise.path.split("=").at(-1) + " / ");
    await replay.close();
    await page.setViewportSize({ width: 320, height: 820 });
    await expect(panel).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await panel.getByRole("button", { name: "重新预测" }).press("Enter");
    await expect(panel.getByRole("button").first()).toBeFocused();
    await expect(links).toHaveCount(0);
    await panel.getByRole("button", { name: new RegExp(exercise.right) }).click();
    expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain(exercise.right);
    await page.reload();
    await expect(answer).toBeEmpty();
    await expect(links).toHaveCount(0);
  });
}
