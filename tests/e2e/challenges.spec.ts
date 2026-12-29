import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const path = sitePath("./challenges/");
const checks = [
  { id: 1, target: "readAll", command: "once", name: "文件查询", section: "minimal-loop/#result-code", replay: "lesson-01-scripted/?step=6", score: 7 },
  { id: 2, target: "deliver", command: "deny", name: "写入审批", section: "permissions-planning/#read-2", replay: "hello-workspace-denied/?step=23", score: 8 },
  { id: 3, target: "startSession", command: "blocked", name: "记忆加载", section: "subagents-memory/#memory", replay: "lesson-06-next-session/?step=2", score: 8 },
];

test("从课程目录和毕业项目的最终验收均能进入开发挑战", async ({ page }) => {
  for (const from of ["./#curriculum", "./first-harness/#verification"]) {
    await page.goto(sitePath(from));
    const link = page.getByRole("link", { name: /开发挑战/u });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Harness");
    await expect(page.getByText("自记 0 / 3", { exact: true })).toBeVisible();
    await expect(page.locator("main")).toContainText("23 / 23");
  }
});

test("七份下载与离线练习原件相同，参考解默认收起", async ({ page }) => {
  await page.goto(path);
  async function download(label: string, file: string) {
    const link = page.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", sitePath("./downloads/" + file));
    const pending = page.waitForEvent("download");
    await link.click();
    const result = await pending;
    expect(result.suggestedFilename()).toBe(file);
    expect(readFileSync(await result.path()).equals(readFileSync("exercises/first-harness/challenges/downloads/" + file))).toBe(true);
  }
  await download("下载连做包", "My-Harness-Starter.zip");
  for (const item of checks) {
    const prefix = "First-Harness-Challenge-0" + item.id;
    await page.locator("#challenge-" + item.id).click();
    await download("下载本题起始包", prefix + "-Starter.zip");
    await expect(page.getByRole("link", { name: "下载本题参考解" })).toHaveCount(0);
    await page.getByText("对照参考实现", { exact: true }).click();
    await download("下载本题参考解", prefix + "-Reference.zip");
  }
});

for (const width of [1440, 390]) {
  test.describe(width + "px 开发挑战", () => {
    test.use({ viewport: { width, height: 844 } });
    test("深链接、提示、错因、回看与键盘切题都不自动计分", async ({ page }) => {
      await page.goto(path + "#challenge-1");
      const unexpected: string[] = [];
      await page.waitForLoadState("networkidle");
      page.on("request", request => {
        if (request.method() !== "GET" || request.postData() !== null || new URL(request.url()).origin !== new URL(page.url()).origin) {
          unexpected.push(request.url());
        }
      });
      for (const item of checks) {
        const select = page.locator("#challenge-" + item.id);
        await expect(select).toHaveAttribute("aria-expanded", "true");
        await expect(select).toContainText(item.name);
        if (item.id > 1) await expect(select).toBeFocused();
        const task = page.locator("article:visible");
        await expect(task.locator("h3")).toBeInViewport();
        await expect(task).toContainText(item.target);
        await expect(task).toContainText(item.score + " 项检查");
        await expect(task).toContainText("node 0" + item.id + "/check.ts");
        await expect(task).toContainText("node 0" + item.id + "/demo.ts " + item.command);
        const hint = task.getByText("给我一点提示", { exact: true });
        const logic = task.getByText("查看关键逻辑", { exact: true });
        await expect(logic).toBeHidden();
        await hint.press("Enter");
        await logic.press("Space");
        await expect(task.locator(".task-clue details > p")).toBeVisible();
        const quiz = task.getByRole("group");
        const choices = quiz.getByRole("button");
        await expect(choices).toHaveCount(3);
        await expect(quiz.getByRole("status")).toBeEmpty();
        const messages = new Set<string>();
        for (let i = 0; i < 3; i++) {
          const option = choices.nth(i);
          await option.press("Enter");
          await expect(option).toHaveAttribute("aria-pressed", "true");
          await expect(quiz.locator('[aria-pressed="true"]')).toHaveCount(1);
          const feedback = quiz.getByRole("status");
          await expect(feedback).toContainText(i === [1, 2, 0][item.id - 1] ? "判断正确" : "再想一想");
          messages.add(await feedback.innerText());
          await expect(task.locator('a[href="' + sitePath("./learn/" + item.section) + '"]')).toBeVisible();
          await expect(task.locator('a[href="' + sitePath("./playground/" + item.replay) + '"]')).toBeVisible();
        }
        expect(messages.size).toBe(3);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await expect(page.getByText("自记 0 / 3", { exact: true })).toBeVisible();
        if (item.id < 3) await task.getByRole("button", { name: "下一题" }).press("Enter");
      }
      expect(unexpected).toEqual([]);
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
      await page.reload();
      await expect(page.locator("#challenge-3")).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByRole("group").getByRole("status")).toBeEmpty();
      if (width === 390) {
        await page.locator("#challenge-3").click();
        await expect(page.locator("article:visible")).toHaveCount(0);
        await page.locator("#challenge-2").press("Enter");
        await expect(page.locator("article:visible h3")).toBeInViewport();
      }
    });
    test("三题可以自记、撤销、独立清空，保留六步和课数", async ({ page }) => {
      await page.goto(sitePath("./first-harness/#step-2"));
      await page.getByRole("button", { name: "标记本步完成" }).click();
      await page.goto(path);
      const mark = page.getByRole("button", { name: "标记本题完成" });
      await mark.click();
      await page.getByRole("button", { name: "撤销本题完成" }).click();
      await expect(page.getByText("自记 0 / 3", { exact: true })).toBeVisible();
      for (const item of checks) {
        if (item.id > 1) await page.getByRole("button", { name: "下一题" }).click();
        await mark.click();
      }
      await page.reload();
      await expect(page.getByText("自记 3 / 3", { exact: true })).toBeVisible();
      await page.goto(sitePath("./#curriculum"));
      const state = page.getByRole("region", { name: "本机学习进度" });
      await expect(state).toContainText("已完成 0 / 6 课");
      await expect(state).toContainText("毕业项目自记 1 / 6 步");
      await expect(state).toContainText("开发挑战自记 3 / 3 题");
      await state.getByText("清空进度").click();
      await expect(state).toContainText("也会清空开发挑战标记");
      await state.getByText("取消").click();
      await page.goto(path + "#challenge-2");
      const clear = page.getByRole("button", { name: "清空挑战进度" });
      await clear.click();
      await page.keyboard.press("Escape");
      await expect(clear).toBeFocused();
      await clear.click();
      await page.getByRole("dialog").getByText("确认清空").click();
      await expect(page.getByText("自记 0 / 3", { exact: true })).toBeVisible();
      await page.goto(sitePath("./#curriculum"));
      await expect(state).not.toContainText("开发挑战自记");
      await expect(state).toContainText("毕业项目自记 1 / 6 步");
    });
  });
}

test("无效题号回到第一题，禁用存储后仍可选择和下载", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new Error("禁用存储"); },
  }));
  await page.goto(path + "#challenge-99");
  await expect(page.getByText(/无法保存挑战进度/u)).toBeVisible();
  await expect(page.locator("#challenge-1")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "标记本题完成" })).toHaveCount(0);
  await page.locator("#challenge-3").click();
  await page.getByRole("group").getByRole("button").first().click();
  await expect(page.getByText(/判断正确/u)).toBeVisible();
  await expect(page.getByRole("link", { name: "下载本题起始包" })).toBeVisible();
  await page.evaluate(() => { location.hash = "challenge-0"; });
  await expect(page.locator("#challenge-1")).toHaveAttribute("aria-expanded", "true");
});

for (const width of [1440, 390]) {
  test.describe(width + "px 挑战页首次作答", () => {
    const touch = width === 390;
    test.use({ viewport: { width, height: 844 }, hasTouch: touch, reducedMotion: "reduce" });
    test("脚本就绪前只保留当前题最后一次选择，改选和切题不记分", async ({ page }) => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>(resolve => { release = resolve; });
      let held = 0;
      await page.route("**/_next/static/chunks/**/*.js", async route => {
        held++;
        await gate;
        await route.continue();
      });
      const group = page.locator("#task-1").getByRole("group");
      const options = group.getByRole("button");
      try {
        await page.goto(path, { waitUntil: "commit" });
        if (touch) {
          await options.first().tap();
          await options.nth(1).press("Enter");
        } else {
          await options.first().locator("span").click();
        }
        expect(held).toBeGreaterThan(0);
      } finally {
        release();
      }
      await expect(options.nth(touch ? 1 : 0)).toHaveAttribute("aria-pressed", "true");
      await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1);
      await expect(group.getByRole("status")).toContainText(touch ? "判断正确" : "再想一想");
      await options.last().press("Space");
      await expect(options.last()).toHaveAttribute("aria-pressed", "true");
      await expect(group.getByRole("status")).toContainText("再想一想");
      await page.locator("#challenge-2").click();
      await expect(page.locator("#task-2").getByRole("group").getByRole("status")).toBeEmpty();
      await page.locator("#challenge-1").click();
      await expect(group.getByRole("status")).toBeEmpty();
      await expect(page.getByText("自记 0 / 3", { exact: true })).toBeVisible();
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
    });
  });
}

test("窄屏函数名完整，连做包与单题包各有明确目录", async ({ page }) => {
  for (const width of [320, 390, 801]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const labels = page.locator(".challenge-art span");
    await expect(labels).toHaveText(checks.map(item => item.target));
    for (const label of await labels.all()) {
      const lines = await label.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      });
      expect(lines, width + "px " + await label.textContent()).toBe(1);
    }
  }
  for (const item of checks) {
    if (item.id > 1) await page.locator("#challenge-" + item.id).click();
    const guide = page.locator("article:visible .single-download");
    await expect(guide).toContainText("0" + item.id + "/README.md");
    await expect(guide).toContainText("去掉 0" + item.id + "/");
  }
});
