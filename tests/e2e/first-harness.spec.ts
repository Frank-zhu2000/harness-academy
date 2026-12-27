import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const project = sitePath("./first-harness/");
const entry = /毕业项目.*第一个 Harness/u;

for (const width of [1440, 390]) {
  test.describe(width + "px 毕业项目", () => {
    const mobile = width === 390;
    const activate = (el: Locator) => mobile ? el.tap() : el.press("Enter");
    test.use({ viewport: { width, height: mobile ? 844 : 980 }, hasTouch: mobile, reducedMotion: "reduce" });

    test("从课程目录下载练习，按需查看提示与参考解", async ({ page }) => {
      await page.goto(sitePath("./#curriculum"));
      const link = page.getByRole("link", { name: entry });
      await expect(link).toHaveAttribute("href", project);
      await activate(link);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("第一个 Harness");
      const solution = page.getByRole("link", { name: /下载参考解/u });
      await expect(solution).toBeHidden();
      const download = async (el: Locator, variant: string) => {
        const name = "First-Harness-" + variant + ".zip";
        await expect(el).toHaveAttribute("href", sitePath("./downloads/" + name));
        const waiting = page.waitForEvent("download");
        await activate(el);
        const file = await waiting;
        expect(file.suggestedFilename()).toBe(name);
        expect(await readFile(await file.path())).toEqual(await readFile("apps/web/public/downloads/" + name));
      };
      await download(page.getByRole("link", { name: /下载起始包/u }), "Starter");
      const current = page.locator("[data-project-task]:visible");
      await expect(current).toContainText("node check.ts 1");
      await expect(current).toContainText("通过 0 / 6 项");
      await expect(page.locator("#verification")).toContainText("node demo.ts 6 allow save");
      await expect(current.getByText("查看关键逻辑")).toBeHidden();
      await activate(current.getByText("给我一点提示"));
      await activate(current.getByText("查看关键逻辑"));
      await expect(current.locator("details details p").first()).toBeVisible();
      await activate(page.locator("#step-2"));
      await expect(current.getByText("查看关键逻辑")).toBeHidden();
      await expect(current).toContainText("node check.ts 2");
      await activate(page.getByText("对照参考实现", { exact: true }));
      await download(solution, "Reference");
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
    });

    test("自记六步、刷新、撤销与单独清空，保留原来的学习位置", async ({ page }) => {
      await page.goto(sitePath("./learn/minimal-loop/#source"));
      await page.getByRole("button", { name: "标记本课完成" }).click();
      await page.goto(project + "#step-3");
      await expect(page.locator("#step-3")).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("#task-3 h3")).toBeInViewport();
      const mark = page.getByRole("button", { name: "标记本步完成" });
      const undo = page.getByRole("button", { name: "撤销本步完成" });
      await activate(mark);
      await expect(page.getByText("自记 1 / 6", { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.locator("#task-3 h3")).toBeInViewport();
      await activate(undo);
      await expect(page.getByText("自记 0 / 6", { exact: true })).toBeVisible();
      const requests: string[] = [];
      await page.waitForLoadState("networkidle");
      // 静态预览关闭缓存。Edge 更新步骤锚点时可能重新读取同源站点图标。
      const icon = new URL(sitePath("./academy.svg"), page.url()).href;
      page.on("request", req => {
        if (req.url() !== icon || req.method() !== "GET" || req.postData() !== null) {
          requests.push(req.method() + " " + req.url());
        }
      });
      for (let n = 1; n <= 6; n++) {
        if (n === 1) await activate(page.locator("#step-1"));
        else await activate(page.getByRole("button", { name: /下一步/u }));
        await expect(page.locator("#step-" + n)).toHaveAttribute("aria-expanded", "true");
        const task = page.locator("[data-project-task]:visible");
        await expect(task.locator("pre")).toContainText("node check.ts " + n);
        await expect(task.locator("h3")).toBeInViewport();
        await expect(task.getByRole("link", { name: /^回看/u })).toHaveAttribute("href", /^.*\/learn\/.+\/#.+$/u);
        if (n === 6) await expect(task.getByRole("link", { name: "最终验收" })).toHaveAttribute("href", "#verification");
        await activate(mark);
        await expect(undo).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      await expect(page.getByText("自记 6 / 6", { exact: true })).toBeVisible();
      await expect(page.getByText(/请在本机运行/u)).toBeVisible();
      const reset = page.getByRole("button", { name: "清空项目进度" });
      await activate(reset);
      await page.keyboard.press("Escape");
      await expect(reset).toBeFocused();
      await activate(reset);
      await activate(page.getByRole("button", { name: "确认清空" }));
      await expect(page.getByText("自记 0 / 6", { exact: true })).toBeVisible();
      expect(requests).toEqual([]);
      await page.goto(sitePath("./#curriculum"));
      await expect(page.getByRole("region", { name: "本机学习进度" })).toContainText("已完成 1 / 6 课");
    });
  });
}

test("禁用本地存储时仍能读任务、下载和切换，异常步号回到第一步", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new Error("禁用本地存储"); },
  }));
  await page.goto(project + "#step-7");
  await expect(page.locator("#step-1")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/无法保存项目进度/u)).toBeVisible();
  await expect(page.getByRole("button", { name: "标记本步完成" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /下载起始包/u })).toBeVisible();
  await page.locator("#step-6").click();
  await expect(page.locator("[data-project-task]:visible")).toContainText("node demo.ts 6 allow save");
  await page.evaluate(() => { location.hash = "step-7"; });
  await expect(page.locator("#step-1")).toHaveAttribute("aria-expanded", "true");
});

test("只标记项目时也能确认首页清空范围，取消不丢记录", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(project + "#step-5");
  await expect(page.locator("#task-5 h3")).toBeInViewport();
  await page.getByRole("button", { name: "标记本步完成" }).click();
  await expect(page.getByText("自记 1 / 6", { exact: true })).toBeVisible();
  await page.goto(sitePath("./#curriculum"));
  const state = page.getByRole("region", { name: "本机学习进度" });
  await expect(state).toContainText("毕业项目自记 1 / 6 步");
  await expect(state).toContainText("已完成 0 / 6 课");
  await state.getByText("清空进度").click();
  await expect(state).toContainText("也会清空毕业项目标记");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await state.getByText("取消").click();
  await expect(state).toContainText("毕业项目自记 1 / 6 步");
  await state.getByText("清空进度").click();
  await state.getByText("确认清空").click();
  await expect(state).toHaveCount(0);
  await page.goto(project);
  await expect(page.getByText("自记 0 / 6", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("窄屏折叠后清空失败能重试，保留原标记", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(project);
  await page.getByRole("button", { name: "标记本步完成" }).click();
  await expect(page.getByText("自记 1 / 6", { exact: true })).toBeVisible();
  await page.locator("#step-1").click();
  await expect(page.locator("[data-project-task]:visible")).toHaveCount(0);
  await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(Storage.prototype, "setItem");
    if (!original) throw new Error("浏览器未实现 Storage.setItem");
    Storage.prototype.setItem = () => {
      Object.defineProperty(Storage.prototype, "setItem", original);
      throw new Error("本次写入失败");
    };
  });
  await page.getByText("清空项目进度", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("确认清空").click();
  await expect(dialog.getByRole("alert")).toContainText("未能清空");
  await expect(page.getByText("自记 1 / 6", { exact: true })).toBeAttached();
  await dialog.getByText("确认清空").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("自记 0 / 6", { exact: true })).toBeVisible();
});
