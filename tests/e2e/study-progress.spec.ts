import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

for (const input of ["键盘", "鼠标"]) {
  test(input + "选中首页主入口后只提前加载第一课", async ({ page }) => {
    // 路由从部署前缀开始。共享脚本的文件名也可能带 /app/learn/。
    const routes = ["learn", "playground", "cases", "diff"].map(folder => sitePath("./" + folder + "/"));
    const downloads: string[] = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (routes.some(route => path.startsWith(route))) downloads.push(path);
    });
    await page.goto(sitePath("./"), { waitUntil: "networkidle" });
    const start = page.getByRole("link", { name: "开始第一课", exact: true });
    expect(downloads).toEqual([]);
    if (input === "键盘") await start.focus();
    else await start.hover();
    await expect.poll(() => downloads.some(path => path.endsWith(".txt"))).toBe(true);
    await page.waitForLoadState("networkidle");
    expect(downloads.every(path => path.startsWith(sitePath("./learn/minimal-loop/")))).toBe(true);
    if (input === "键盘") await start.press("Enter");
    else await start.click();
    await expect(page.locator(".reader h1")).toContainText("最小 Agent Loop");
  });
}

for (const width of [1440, 390]) {
  test(width + "px 保存阅读位置、手动完成与独立回放，按分享链接定位并清空", async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const home = sitePath("./#curriculum");
    const progress = page.getByRole("region", { name: "本机学习进度" });
    const read = progress.getByRole("link", { name: /继续阅读/ });
    const replay = progress.getByRole("link", { name: /继续回放/ });
    await page.goto(home);
    await expect(progress).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem("unrelated", "保留"));
    const lesson = sitePath("./learn/tools-events/");
    await page.goto(lesson + "#source");
    const complete = page.getByRole("button", { name: "标记本课完成" });
    await complete.click();
    await page.reload();
    const undo = page.getByRole("button", { name: "撤销本课完成" });
    await undo.click();
    await complete.click();
    await expect(undo).toBeVisible();
    await page.locator("#source").evaluate(el => el.scrollIntoView());
    await expect(page.locator('#rail [aria-current="location"]')).toHaveAttribute("href", "#source");
    await page.goto(sitePath("./playground/repo-review-live/?step=102"));
    await expect(page.getByTestId("step-position")).toHaveText("102 / 108");
    await page.getByRole("button", { name: "下一步", exact: true }).click();
    await expect(page).toHaveURL(/\?step=103$/u);
    await page.goto(home);
    await expect(progress).toContainText("已完成 1 / 6 课");
    await expect(read).toHaveAttribute("href", lesson + "#source");
    await expect(read).toContainText("固定版本源码");
    await expect(replay).toHaveAttribute("href", sitePath("./playground/repo-review-live/?step=103"));
    await expect(replay).toContainText("真实录制");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await read.click();
    await expect(page.locator("#source")).toBeInViewport();
    await page.goto(home);
    await replay.click();
    await expect(page.getByTestId("step-position")).toHaveText("103 / 108");
    await page.goto(sitePath("./playground/repo-review-live/?step=6"));
    await expect(page.getByTestId("step-position")).toHaveText("6 / 108");
    await page.goto(home);
    await expect(replay).toHaveAttribute("href", sitePath("./playground/repo-review-live/?step=6"));
    await progress.getByRole("button", { name: "清空进度" }).click();
    await progress.getByRole("button", { name: "取消" }).click();
    await expect(read).toBeVisible();
    await progress.getByRole("button", { name: "清空进度" }).click();
    await progress.getByRole("button", { name: "确认清空" }).press("Enter");
    await expect(progress).toHaveCount(0);
    await expect(page.locator("#lesson-list")).toBeFocused();
    await page.reload();
    await expect(progress).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("unrelated"))).toBe("保留");
  });
}

test("浏览器拒绝本地存储时仍能读课、答题和查看分享的回放", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("禁止存储", "SecurityError");
      },
    }),
  );
  await page.goto(sitePath("./learn/minimal-loop/"));
  await expect(page.getByText(/无法保存学习进度/)).toBeVisible();
  const question = page.getByTestId("exercise-owner");
  await question.getByRole("button", { name: /宿主检查/ }).click();
  await question.getByRole("link").click();
  await expect(page.getByTestId("step-position")).toHaveText("4 / 8");
  expect(errors).toEqual([]);
});

test("课内操作更新回放，跨标签清空后另一页不会继续显示陈旧数据", async ({ page, context }) => {
  await page.goto(sitePath("./learn/minimal-loop/"));
  const home = await context.newPage();
  await home.goto(sitePath("./#curriculum"));
  const progress = home.getByRole("region", { name: "本机学习进度" });
  await expect(progress).toContainText("已完成 0 / 6 课");
  await expect(progress.getByRole("link", { name: /继续回放/ })).toHaveCount(0);
  await page.locator("#player #step").selectOption("5");
  await expect(progress.getByRole("link", { name: /继续回放/ })).toHaveAttribute(
    "href",
    sitePath("./playground/lesson-01-scripted/?step=6"),
  );
  await page.getByRole("button", { name: "标记本课完成" }).click();
  await expect(progress).toContainText("已完成 1 / 6 课");
  await progress.getByRole("button", { name: "清空进度" }).click();
  await progress.getByRole("button", { name: "确认清空" }).click();
  await expect(page.getByRole("button", { name: "标记本课完成" })).toBeVisible();
  await expect(progress).toHaveCount(0);
  await home.close();
});

test("存储空间不足时不误报完成，也不丢失之前的阅读位置", async ({ page }) => {
  await page.goto(sitePath("./learn/minimal-loop/#source"));
  await expect(page.locator('#rail [aria-current="location"]')).toHaveAttribute("href", "#source");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("已满", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "标记本课完成" }).click();
  await expect(page.getByText(/无法保存学习进度/)).toBeVisible();
  await page.goto(sitePath("./#curriculum"));
  const progress = page.getByRole("region", { name: "本机学习进度" });
  await expect(progress).toContainText("已完成 0 / 6 课");
  await expect(progress.getByRole("link", { name: /继续阅读/ })).toHaveAttribute(
    "href",
    sitePath("./learn/minimal-loop/#source"),
  );
});

test("过期课程、小节和越界步骤都不能生成继续链接", async ({ page }) => {
  const key = "harness-academy:study:v1:" + (process.env.NEXT_PUBLIC_BASE_PATH || "/");
  await page.goto(sitePath("./#curriculum"));
  await page.evaluate(
    key =>
      localStorage.setItem(
        key,
        JSON.stringify({
          reading: { slug: "minimal-loop", section: "removed-section" },
          replay: { traceId: "lesson-01-scripted", step: 9 },
          completed: ["minimal-loop", "minimal-loop", "missing-lesson"],
        }),
      ),
    key,
  );
  await page.reload();
  const progress = page.getByRole("region", { name: "本机学习进度" });
  await expect(progress).toContainText("已完成 1 / 6 课");
  await expect(progress.getByRole("link")).toHaveCount(0);
});
