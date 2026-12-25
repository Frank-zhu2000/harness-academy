import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const path = sitePath("./self-check/");
const rounds = [
  { right: 1, lesson: "minimal-loop/#result-code", replay: "lesson-01-scripted/?step=6", next: "下一题" },
  { right: 2, lesson: "permissions-planning/#planning", replay: "lesson-03-denied/?step=22", next: "下一题" },
  { right: 0, lesson: "subagents-memory/#memory", replay: "lesson-06-next-session/?step=2", next: "开始复测" },
  { right: 2, lesson: "tools-events/#read-3", replay: "lesson-02-scripted/?step=8", next: "下一题" },
  { right: 0, lesson: "permissions-planning/#approval", replay: "lesson-03-scripted/?step=27", next: "下一题" },
  { right: 1, lesson: "subagents-memory/#exercise", replay: "lesson-06-next-session/?step=9", next: "查看结果" },
];

async function checkPage(page: Page) {
  await expect(page).toHaveURL(path);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function reference(page: Page, destination: string, open: boolean) {
  const target = sitePath("./" + destination);
  const link = page.locator('.check-review a[href="' + target + '"]');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/u);
  if (!open) return;
  const [other] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  try {
    await expect(other).toHaveURL(target);
    const url = new URL(other.url());
    if (url.hash) await expect(other.locator(url.hash)).toBeInViewport();
    else await expect(other.getByTestId("step-position")).toContainText(url.searchParams.get("step") + " / ");
  } finally {
    await other.close();
  }
  await checkPage(page);
}

for (const width of [1440, 390]) {
  test.describe(width + "px 课后自测", () => {
    const touch = width === 390;
    const act = (target: Locator) => touch ? target.tap() : target.press("Enter");
    test.use({ viewport: { width, height: touch ? 844 : 940 }, hasTouch: touch, reducedMotion: "reduce" });

    test("首页与第六课均能进入首测", async ({ page }) => {
      for (const source of ["./", "./learn/subagents-memory/"]) {
        await page.goto(sitePath(source));
        const entry = page.locator((source === "./" ? "#curriculum" : "main") + ' a[href="' + path + '"]');
        await expect(entry).toHaveAccessibleName(/课后自测/u);
        await expect(entry).toBeVisible();
        await act(entry);
        await checkPage(page);
        await expect(page.getByRole("heading", { level: 1, name: /课后自测/u })).toBeVisible();
        await expect(page.getByRole("radio")).toHaveCount(3);
      }
    });

    for (const allRight of [false, true]) {
      const scenario = allRight ? "全部答对不提示复习，成绩不写入进度" : "核对错因与两类出处，分别统计首测和复测";
      test(scenario, async ({ page, context, baseURL }) => {
        if (!baseURL) throw new Error("缺少静态预览地址");
        const base = new URL(sitePath("./"), baseURL);
        const errors: string[] = [];
        context.on("weberror", error => errors.push(error.error().message));
        context.on("request", request => {
          const url = new URL(request.url());
          if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !["GET", "HEAD"].includes(request.method())) {
            errors.push(request.method() + " " + url.pathname);
          }
        });
        await page.goto(path);
        // 等首屏依赖完成，整轮答题和重测均不应触发本页的额外请求。
        await page.waitForLoadState("networkidle");
        const requests: string[] = [];
        page.on("request", request => requests.push(request.url()));
        const title = page.locator("main h2").first();
        const first = await title.innerText();
        const radios = page.getByRole("radio");
        const confirm = page.getByRole("button", { name: "确认判断", exact: true });
        const feedback = page.getByRole("status");
        const explanations = new Set<string>();
        for (const [i, item] of rounds.entries()) {
          await expect(radios).toHaveCount(3);
          await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
          await expect(confirm).toBeDisabled();
          const storage = () => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
          const baseline = await storage();
          const wrong = !allRight && [0, 1, 3].includes(i);
          const answer = radios.nth(wrong ? (item.right + 1) % 3 : item.right);
          if (touch) await answer.tap();
          else await answer.press("Space");
          await expect(answer).toBeChecked();
          await act(confirm);
          const verdict = wrong ? "再想一想" : "答对了";
          await expect(feedback).toContainText(verdict);
          const reason = await feedback.innerText();
          expect(reason.replace(verdict, "").trim().length).toBeGreaterThan(4);
          explanations.add(reason);
          expect(await storage()).toEqual(baseline);
          for (const option of await radios.all()) await expect(option).toBeDisabled();
          await checkPage(page);
          // 逐题检查目的地址，两种宽度均实际打开首题的两个新标签页。
          await reference(page, "learn/" + item.lesson, !allRight && i === 0);
          await reference(page, "playground/" + item.replay, !allRight && i === 0);
          await expect(answer).toBeChecked();
          await expect(feedback).toHaveText(reason, { useInnerText: true });
          const before = await title.innerText();
          await act(page.getByRole("button", { name: item.next, exact: true }));
          await expect(title).not.toHaveText(before);
          await expect(title).toBeFocused();
          await expect(title).toBeInViewport();
          await checkPage(page);
          // 新标签页里的课文和播放器会记正常学习进度，因此只在未离开的场景检查空存储。
          if (allRight) expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
        }
        expect(explanations.size).toBe(rounds.length);
        await expect(title).toHaveText("本次结果");
        const summary = page.locator(".check-summary");
        await expect(summary).toContainText(allRight ? "首测 3 / 3" : "首测 1 / 3");
        await expect(summary).toContainText(allRight ? "复测 3 / 3" : "复测 2 / 3");
        const topics = summary.getByRole("listitem");
        await expect(topics).toHaveCount(3);
        for (const [index, topic] of ["工具结果", "写入审批", "跨会话记忆"].entries()) {
          const row = topics.nth(index);
          await expect(row).toContainText(topic);
          if (allRight || index === 2) await expect(row).not.toContainText("建议复习");
          else await expect(row).toContainText("建议复习");
        }
        if (allRight) await expect(summary).not.toContainText("建议复习");
        await act(page.getByRole("button", { name: "重新自测", exact: true }));
        await expect(title).toHaveText(first);
        await expect(title).toBeFocused();
        await expect(confirm).toBeDisabled();
        await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
        await expect(summary).toHaveCount(0);
        await radios.first().check();
        await act(confirm);
        await expect(feedback).toContainText("再想一想");
        expect(requests).toEqual([]);
        await page.reload();
        await expect(title).toHaveText(first);
        await expect(confirm).toBeDisabled();
        await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
        await expect(page.locator(".check-review")).toHaveCount(0);
        await checkPage(page);
        expect(errors).toEqual([]);
      });
    }
  });
}
