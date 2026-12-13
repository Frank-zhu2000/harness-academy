import { sitePath } from "../helpers/site-path.js";
import { expect, test } from "@playwright/test";

test("首页保留学习入口，键盘可展开总览并检查三条运行路径", async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("缺少静态站点地址");
  const origin = new URL(baseURL).origin;
  const errors: string[] = [];
  const unexpectedRequests: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on("request", request => {
    if (!["GET", "HEAD"].includes(request.method()) || new URL(request.url()).origin !== origin) {
      unexpectedRequests.push(request.url());
    }
  });

  await page.goto(sitePath("./"));
  const home = new URL(page.url());
  const hero = page.locator(".hero");
  const firstLesson = hero.getByRole("link", { name: "开始第一课" });
  const firstReplay = hero.getByRole("link", { name: "先看一次运行" });
  await expect(firstLesson).toHaveAttribute("href", new URL("learn/minimal-loop/", home).pathname);
  await expect(firstReplay).toHaveAttribute("href", new URL("playground/lesson-01-scripted/", home).pathname);
  await expect(page.getByRole("link", { name: "学习路径" })).toHaveAttribute("href", home.pathname + "#curriculum");
  const overview = page.getByRole("region", { name: "系统总览" });
  await expect(overview).toBeVisible();
  expect(await overview.evaluate(section => {
    const heroSection = document.querySelector(".hero");
    const curriculum = document.getElementById("curriculum");
    return heroSection !== null && curriculum !== null
      && (heroSection.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
      && (section.compareDocumentPosition(curriculum) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  })).toBe(true);

  const toggle = overview.locator("summary");
  const flow = overview.getByRole("list", { name: "当前路径的步骤" });
  await expect(toggle).toBeVisible();
  await expect(flow).toBeHidden();
  await firstReplay.focus();
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await expect(toggle).toBeInViewport();
  await expect(toggle).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");

  const allow = overview.getByRole("radio", { name: "允许执行" });
  const deny = overview.getByRole("radio", { name: "权限拒绝" });
  const direct = overview.getByRole("radio", { name: "模型直接回答" });
  const expectedSteps = ["任务输入", "模型决定", "发起工具请求", "检查权限", "执行工具", "回填结果", "准备下一轮"];
  const headings = flow.getByRole("heading");
  await expect(headings).toHaveText(expectedSteps);
  await expect(allow).toBeChecked();
  await expect(flow).toContainText("同一个调用编号");
  await expect(overview).toContainText("不会改写之前的快照");
  expect(await flow.getByRole("listitem").evaluateAll(items => new Set(items.map(item => item.getBoundingClientRect().top)).size)).toBe(1);

  await page.keyboard.press("Tab");
  await expect(allow).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(deny).toBeFocused();
  await expect(deny).toBeChecked();
  await expect(deny).toHaveCSS("outline-style", "solid");
  await expect(headings).toHaveText(expectedSteps.map(step => step === "执行工具" ? "跳过执行" : step));
  await expect(flow).toContainText("不执行本次工具调用");
  await expect(flow).toContainText("拒绝结果");

  await page.keyboard.press("ArrowRight");
  await expect(direct).toBeChecked();
  await expect(headings).toHaveText(["任务输入", "模型决定", "直接返回回答"]);
  await expect(flow).toContainText("没有工具调用，也没有工具结果或下一轮请求");
  await expect(overview.getByRole("status")).toContainText("模型直接回答");

  await page.keyboard.press("Shift+Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Space");
  await expect(flow).toBeHidden();
  expect(errors).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
});

test.describe("触控与降低动态效果", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

  test("390px 下按顺序竖排阅读总览，支持触控和减少动态效果", async ({ page }) => {
    await page.goto(sitePath("./"));

    const overview = page.getByRole("region", { name: "系统总览" });
    await overview.locator("summary").tap();
    await overview.getByRole("radio", { name: "权限拒绝" }).tap();
    await expect(overview.getByRole("status")).toContainText("权限拒绝");
    const flow = overview.getByRole("list", { name: "当前路径的步骤" });
    const steps = flow.getByRole("listitem");
    await expect(steps).toHaveCount(7);
    const positions = await steps.evaluateAll(items => items.map(item => {
      const { left, top, bottom } = item.getBoundingClientRect();
      return { left, top, bottom };
    }));
    expect(positions.every((pos, index) => {
      if (index === 0) return true;
      const previous = positions[index - 1];
      return previous !== undefined && pos.top >= previous.bottom && Math.abs(pos.left - previous.left) < 1;
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
    await expect(flow).toHaveCSS("animation-name", "none");
    await expect(overview.getByRole("radio", { name: "模型直接回答" })).toBeVisible();
    await page.getByRole("link", { name: "学习路径" }).click();
    await expect(page).toHaveURL(url => url.hash === "#curriculum");
    await expect(page.getByRole("heading", { name: "六课，逐步接上运行机制。" })).toBeInViewport();
  });
});
