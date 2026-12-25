import { readFileSync } from "node:fs";
import { parseCurriculum } from "@harness/contracts";
import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const { lessons } = parseCurriculum(JSON.parse(readFileSync("content/curriculum.json", "utf8")));

// 每课先带着一个误判去核对，再判断另一题。第二课两题都使用第 8 步，不能只靠步号恢复。
type Probe = [id: string, choice: RegExp, step: number];
const checks: [Probe, Probe][] = [
  [["owner", /模型直接/, 4], ["snapshot", /第 6 步，再次请求/, 6]],
  [["pair", /看它是不是最先返回/, 8], ["count", /一条助手消息和两条工具消息/, 8]],
  [["plan", /复用计划批准/, 21], ["proof", /重新读取 hello\.ts/, 27]],
  [["soft", /工具定义不算入预算/, 10], ["summary", /摘要占用一次请求/, 15]],
  [["skill", /最初的系统消息/, 9], ["hook", /观察钩子只接收拒绝结果/, 20]],
  [["budget", /各自重新得到/, 9], ["memory", /查看首次请求中的 memory 来源/, 36]],
];

for (const width of [1440, 390]) {
  test.describe(width + "px 预测题", () => {
    const touch = width === 390;
    const activate = (target: Locator) => touch ? target.tap() : target.press("Enter");
    test.use({ viewport: { width, height: touch ? 844 : 940 }, hasTouch: touch, reducedMotion: "reduce" });

    for (const lesson of lessons) {
      test(lesson.title + "查证后回原题，恢复选择、反馈和焦点", async ({ page }) => {
        const path = sitePath("./learn/" + lesson.slug + "/");
        const primary = lesson.traceIds[0];
        const probes = checks[lesson.order - 1];
        if (!probes || !primary) throw new Error("缺少本课的查证基准");
        await page.goto(path, { waitUntil: "networkidle" });
        for (const [i, [id, choice, step]] of probes.entries()) {
          const key = "exercise-" + id;
          const panel = page.getByTestId(key);
          const status = panel.getByRole("status");
          const option = panel.getByRole("button", { name: choice });
          await expect(status).toBeEmpty();
          await activate(option);
          await expect(status).toContainText(i === 0 ? "再想一想" : "答对了");
          const feedback = await status.innerText();
          const targets: { trace: string; step: number }[] = [{ trace: primary, step }];
          if (id === "memory") targets.unshift({ trace: "lesson-06-next-session", step: 2 });
          await expect(panel.getByRole("link")).toHaveCount(targets.length);
          for (const target of targets) {
            const replay = sitePath("./playground/" + target.trace + "/");
            const href = replay + "?step=" + target.step;
            const link = panel.locator('a[href="' + href + '"]');
            await expect(link).toHaveAttribute("data-seek", String(target.step));
            if (id === "memory") {
              await expect(link).toContainText(target.trace === primary ? "本次保存" : "新会话加载");
            }
            await activate(link);
            await expect(page).toHaveURL(href);
            await expect(page.getByTestId("step-position")).toHaveText(new RegExp("^" + target.step + " / "));
            if (target.trace !== primary) {
              if (touch) await activate(page.getByRole("button", { name: "请求上下文", exact: true }));
              await expect(page.locator(".message-stack")).toBeVisible();
              await expect(page.locator(".message-stack")).toContainText("已确认记忆");
            } else {
              await expect(page.getByTestId("author-note")).not.toBeEmpty();
            }
            await activate(page.getByRole("link", { name: "返回原题", exact: true }));
            await expect(page).toHaveURL(path + "#" + key);
            await expect(panel).toHaveAttribute("id", key);
            await expect(panel.getByRole("button", { pressed: true })).toHaveCount(1);
            await expect(option).toHaveAttribute("aria-pressed", "true");
            await expect(option).toBeFocused();
            await expect(option).toBeInViewport();
            await expect(status).toHaveText(feedback, { useInnerText: true });
          }
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  });
}

test("查证途中切步仍能回原题，分享链接和学习记录不带答案", async ({ page, context }) => {
  // 截取页面交给剪贴板的实际文本，避免改动系统剪贴板。
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (s: string) => {
          document.body.dataset.copied = s;
          return Promise.resolve();
        },
      },
    });
  });
  const path = sitePath("./learn/tools-events/");
  await page.goto(path, { waitUntil: "networkidle" });
  const panel = page.getByTestId("exercise-pair");
  const option = panel.getByRole("button", { name: /list-root 的结果/ });
  await option.click();
  await panel.getByRole("link").click();
  await expect(page.getByTestId("step-position")).toHaveText("8 / 10");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText("9 / 10");
  await page.getByRole("button", { name: "复制步骤链接" }).click();
  const share = new URL(sitePath("./playground/lesson-02-scripted/?step=9"), page.url()).href;
  await expect(page.locator("body")).toHaveAttribute("data-copied", share);
  const other = await context.newPage();
  await other.goto(share);
  await expect(other.getByTestId("step-position")).toHaveText("9 / 10");
  await other.locator(".route-bar a").first().click();
  await expect(other).toHaveURL(path + "?step=9#player");
  await expect(other.getByTestId("exercise-pair").getByRole("status")).toBeEmpty();
  await other.close();
  await page.getByRole("link", { name: "返回原题", exact: true }).click();
  await expect(page).toHaveURL(path + "#exercise-pair");
  await expect(option).toBeFocused();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  const saved = await page.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k) ?? ""));
  expect(saved.map((raw): unknown => JSON.parse(raw))).toEqual([{
    reading: { slug: "tools-events", section: expect.stringMatching(/^[a-z]+$/u) },
    replay: { traceId: "lesson-02-scripted", step: 9 },
    completed: [],
  }]);
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(panel.getByRole("status")).toBeEmpty();
});

test("从上题滚到下题后用浏览器后退，查证位置随原题，主动查看变化则遵循链接", async ({ page }) => {
  const path = sitePath("./learn/tools-events/");
  await page.goto(path + "#exercise-pair", { waitUntil: "networkidle" });
  const panel = page.getByTestId("exercise-count");
  const option = panel.getByRole("button", { name: /一条助手消息和两条工具消息/ });
  await option.click();
  const evidence = panel.getByRole("link");
  const replay = sitePath("./playground/lesson-02-scripted/?step=8");
  await evidence.click();
  await expect(page).toHaveURL(replay);
  await expect(page.getByRole("link", { name: "返回原题" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(path + "#exercise-count");
  await expect(option).toBeFocused();
  await expect(option).toBeInViewport();
  await expect(panel.getByRole("status")).toContainText("答对了");
  await expect(page.getByTestId("exercise-pair").getByRole("status")).toBeEmpty();
  await evidence.click();
  await expect(page).toHaveURL(replay);
  await page.getByRole("link", { name: /本课变化/ }).click();
  await expect(page).toHaveURL(path + "#changes");
  await expect(page.locator("#changes")).toBeInViewport();
  await expect(panel.getByRole("status")).toBeEmpty();
});
