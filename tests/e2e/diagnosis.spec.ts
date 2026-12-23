import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const cases = [
  ["minimal-loop", "scope", "只要求读取", "自动执行", "read_file", "lesson-01-scripted", "8"],
  ["tools-events", "timing", "下一次请求", "只有最后", "read-request", "lesson-02-scripted", "8"],
  ["permissions-planning", "approval", "独立决定", "文件系统", "APPROVAL_DENIED", "hello-workspace-denied", "23"],
  ["context-engineering", "budget", "仍要计入", "按消息条数", "27,754", "lesson-04-scripted", "14"],
  ["skills-hooks", "hooks", "只记录观察", "最后一次", "HOOK_DENIED", "lesson-05-scripted", "20"],
  ["subagents-memory", "delegation", "只完成调查", "子任务失败", "main-guide", "repo-review-denied", "50"],
  ["subagents-memory", "memory", "下次运行", "保存失败", "MEMORY_ACCEPTED", "lesson-06-next-session", "2"],
].map(([slug, id, right, wrong, proof, trace, step]) => {
  if (!slug || !id || !right || !wrong || !proof || !trace || !step) throw new Error("缺少诊断基准");
  return { slug, id, right, wrong, proof, trace, step };
});

for (const item of cases) {
  test("诊断练习 " + item.id + " 在判断后核对脚本与源码，并可重新作答", async ({ page }) => {
    await page.goto(sitePath("./learn/" + item.slug + "/#limits"));
    const panel = page.locator("#diagnosis-" + item.id);
    const status = panel.getByRole("status");
    const options = panel.getByRole("button", { pressed: false });
    await expect(panel).toBeVisible();
    await expect(options).toHaveCount(3);
    await expect(panel.getByRole("link")).toHaveCount(0);
    const wrong = panel.getByRole("button", { name: new RegExp(item.wrong) });
    await wrong.press("Enter");
    await expect(status).toContainText("再查一处");
    const feedback = await status.innerText();
    await expect(panel).toContainText(item.proof);
    await expect(panel.locator(".diagnosis-source")).toContainText(/course-v1-0[1-6]/u);
    const reset = panel.getByRole("button", { name: "重新判断" });
    await reset.press("Enter");
    await expect(options.first()).toBeFocused();
    await expect(status).toBeEmpty();
    await expect(panel.getByRole("link")).toHaveCount(0);
    const right = panel.getByRole("button", { name: new RegExp(item.right) });
    await right.press("Space");
    await expect(status).toContainText("判断正确");
    expect(await status.innerText()).not.toEqual(feedback);
    await expect(right).toHaveAttribute("aria-pressed", "true");
    const href = sitePath("./playground/" + item.trace + "/?step=" + item.step);
    const link = panel.locator('a[href="' + href + '"]');
    await expect(link).toHaveAttribute("rel", /noopener/u);
    const [player] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await expect(player.getByTestId("step-position")).toHaveText(new RegExp("^" + item.step + " / "));
    await expect(player).toHaveURL(href);
    await player.close();
    await expect(status).toContainText("判断正确");
    await expect(page).toHaveURL(sitePath("./learn/" + item.slug + "/#limits"));
  });
}

test("窄屏两道诊断互不覆盖，答题状态不写入学习记录", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(sitePath("./learn/subagents-memory/#limits"), { waitUntil: "networkidle" });
  const first = page.locator("#diagnosis-delegation");
  const second = page.locator("#diagnosis-memory");
  await first.getByRole("button", { name: /只完成调查/ }).click();
  await second.getByRole("button", { name: /保存失败/ }).click();
  await expect(first.getByRole("status")).toContainText("判断正确");
  await expect(second.getByRole("status")).toContainText("再查一处");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const saved = await page.evaluate(() => Object.values(localStorage).join(" "));
  expect(saved).not.toMatch(/diagnos|delegation|保存失败|只完成调查|MEMORY_ACCEPTED/u);
  await page.reload();
  await expect(second.getByRole("status")).toBeEmpty();
  await expect(first.getByRole("status")).toBeEmpty();
});
