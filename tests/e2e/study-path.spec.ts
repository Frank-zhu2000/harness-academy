import { readFileSync } from "node:fs";
import { parseCurriculum } from "@harness/contracts";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const { lessons } = parseCurriculum(JSON.parse(readFileSync("content/curriculum.json", "utf8")));

// 这里独立给出读者的判断，避免从题库反查正确选项再把它当作教学质量的证据。
const answers = [
  [/宿主检查参数和路径/, /第 6 步，再次请求/],
  [/list-root 的结果/, /一条助手消息和两条工具消息/],
  [/单独展示完整文本/, /重新读取 hello.ts/],
  [/当时两轮都要保留/, /摘要占用一次请求/],
  [/带有 skill 来源/, /观察钩子只接收拒绝结果/],
  [/主任务和两个子任务共同扣减/, /查看首次请求中的 memory 来源/],
];

for (const width of [1440, 390]) {
  test(width + "px 从首页连读六课，答题后核对回放再进入下一课", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400) errors.push(response.status() + " " + response.url());
    });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(sitePath("./"));
    await page.getByRole("link", { name: "开始第一课", exact: true }).click();
    expect(lessons).toHaveLength(answers.length);
    for (const lesson of lessons) {
      await test.step(lesson.title, async () => {
        const path = sitePath("./learn/" + lesson.slug + "/");
        await expect(page).toHaveURL(path);
        await expect(page.locator("article h2[id]")).toHaveCount(9);
        const questions = page.locator("article .prediction");
        await expect(questions).toHaveCount(2);
        const checks = answers[lesson.order - 1];
        if (!checks) throw new Error("缺少本课的独立判断");
        for (const [i, answer] of checks.entries()) {
          const question = questions.nth(i);
          await question.getByRole("button", { name: answer }).click();
          await expect(question.getByRole("status")).toContainText("答对了");
        }
        const last = questions.last();
        const key = await last.getAttribute("data-testid");
        if (!key?.startsWith("exercise-")) throw new Error("缺少原题标识");
        const primary = sitePath("./playground/" + lesson.traceIds[0] + "/");
        const verify = last.locator('a[href*="' + primary + '"]');
        const step = await verify.getAttribute("data-seek");
        expect(step).toMatch(/^[1-9][0-9]*$/u);
        await verify.click();
        await expect(page).toHaveURL(primary + "?step=" + step);
        await expect(page.getByTestId("step-position")).toContainText(step + " / ");
        await expect(page.getByTestId("author-note")).not.toBeEmpty();
        await page.getByRole("link", { name: "返回原题", exact: true }).click();
        await expect(page).toHaveURL(path + "#" + key);
        await expect(last.getByRole("button", { pressed: true })).toBeFocused();
        await expect(last.getByRole("status")).toContainText("答对了");
        await expect(last).toBeInViewport();
        await page.getByText("查看练习答案", { exact: true }).click();
        await expect(page.locator("article details[open]").filter({ hasText: "查看练习答案" })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.locator("nav.next a").last().click();
      });
    }
    await expect(page).toHaveURL(sitePath("./#curriculum"));
    await expect(page.locator("#curriculum")).toBeInViewport();
    expect(errors).toEqual([]);
  });
}
