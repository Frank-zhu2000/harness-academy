import { sitePath } from "../helpers/site-path.js";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const cases = [
  {
    id: "hello-workspace", title: "写出第一个问候文件", lesson: "permissions-planning",
    tag: "course-v1-03", endStep: 32, approvalCount: 2, artifacts: ["hello.ts"],
    branches: [
      { name: "允许执行", trace: "hello-workspace-scripted", end: "文件内容符合要求" },
      { name: "拒绝执行", trace: "hello-workspace-denied", end: "尚未完成" },
    ],
  },
  {
    id: "repo-review", title: "修复仓库里的文档链接", lesson: "subagents-memory",
    tag: "course-v1-06", endStep: 108, approvalCount: 4, artifacts: ["README.md", "docs/guide.md"],
    branches: [
      { name: "允许执行", trace: "repo-review-scripted", end: "本地链接检查" },
      { name: "拒绝执行", trace: "repo-review-denied", end: "未声明整体完成" },
    ],
  },
];

function observe(page: Page, baseURL: string) {
  const errors: string[] = [];
  const origin = new URL(baseURL).origin;
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on("request", request => {
    if (new URL(request.url()).origin !== origin || !["GET", "HEAD"].includes(request.method())) errors.push(request.method() + " " + request.url());
  });
  return errors;
}

for (const entry of cases) {
  test(entry.id + " 真实回放可用键盘进入并核对来源、审批和终态", async ({ page, baseURL }) => {
    if (!baseURL) throw new Error("缺少静态站点地址");
    const errors = observe(page, baseURL);
    await page.goto(sitePath("./cases/" + entry.id + "/"));
    const link = page.getByRole("link", { name: "查看真实模型录制" });
    await link.focus();
    await page.keyboard.press("Enter");
    const target = sitePath("./playground/" + entry.id + "-live/");
    await expect(page).toHaveURL(url => url.pathname === target);
    await expect(page.locator(".capture-label")).toHaveText("真实模型录制");
    const caption = page.locator(".capture-caption");
    await expect(caption).toContainText("deepseek/deepseek-v4.1-flash-fast");
    await expect(caption).toContainText("2026-12-13");
    await expect(caption).toContainText(entry.tag);
    await expect(page.getByRole("button", { name: /请求确认/u })).toHaveCount(entry.approvalCount);
    await page.getByRole("button", { name: /运行结束/u }).last().click();
    await expect(page.getByTestId("step-position")).toHaveText(entry.endStep + " / " + entry.endStep);
    await expect(page.getByTestId("event-content")).toContainText(entry.id === "repo-review" ? "失效链接 0 条" : "hello.ts");
    await page.reload();
    await expect(page.getByTestId("step-position")).toHaveText(entry.endStep + " / " + entry.endStep);
    expect(errors).toEqual([]);
  });

  test("从首页打开" + entry.id + "并进入允许与拒绝回放", async ({ page, baseURL }) => {
    if (!baseURL) throw new Error("缺少静态站点地址");
    const errors = observe(page, baseURL);
    await page.goto(sitePath("./"));
    const directory = page.getByRole("region", { name: "案例导读" });
    await expect(directory).toBeVisible();
    const home = new URL(page.url());
    await expect(page.locator(".hero").getByRole("link", { name: "开始第一课" })).toHaveAttribute("href", new URL("learn/minimal-loop/", home).pathname);
    await expect(page.locator(".hero").getByRole("link", { name: "先看一次运行" })).toHaveAttribute("href", new URL("playground/lesson-01-scripted/", home).pathname);
    expect(await directory.evaluate(section => {
      const curriculum = document.getElementById("curriculum");
      return curriculum !== null && (curriculum.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    })).toBe(true);
    await directory.getByRole("link", { name: entry.title }).click();

    const intro = new URL("cases/" + entry.id + "/", home);
    const heading = page.getByRole("heading", { name: entry.title, level: 1 });
    await expect(page).toHaveURL(intro.href);
    await expect(heading).toBeVisible();
    await page.reload();
    await expect(heading).toBeVisible();
    await expect(page.getByText("确定性案例回放", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "查看真实模型录制" }))
      .toHaveAttribute("href", new URL("playground/" + entry.id + "-live/", home).pathname);
    await expect(page.getByText("尚未录制", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /相关课程/u })).toHaveAttribute("href", new URL("learn/" + entry.lesson + "/", home).pathname);

    const practice = page.getByRole("region", { name: "本地复现" });
    await expect(practice).toContainText("examples/" + entry.id);
    for (const artifact of entry.artifacts) await expect(practice).toContainText(artifact);
    if (entry.id === "repo-review") await expect(practice).toContainText("仓库和示例工作区之外");
    await practice.getByRole("link", { name: "查看本地复现步骤" }).click();
    await expect(page).toHaveURL(new URL("learn/" + entry.lesson + "/#practice", home).href);
    await expect(page.getByRole("heading", { name: "本地复现" })).toBeVisible();
    await page.goto(intro.href);

    const first = page.getByRole("region", { name: "允许执行" });
    const second = page.getByRole("region", { name: "拒绝执行" });
    const left = await first.boundingBox();
    const right = await second.boundingBox();
    expect(left && right && right.x >= left.x + left.width && Math.abs(left.y - right.y) < 1).toBe(true);

    for (const branch of entry.branches) {
      const target = new URL("playground/" + branch.trace + "/", home);
      const replayLink = page.getByRole("region", { name: branch.name }).getByRole("link", { name: /查看.*回放/u });
      await expect(replayLink).toHaveAttribute("href", target.pathname);
      await replayLink.click();
      // 播放器初始化后会补入第一步的位置参数。
      await expect(page).toHaveURL(actual =>
        actual.origin === target.origin && actual.pathname === target.pathname && actual.hash === "" &&
        (actual.search === "" || actual.search === "?step=1")
      );
      await expect(page.locator(".capture-label")).toHaveText("确定性演示 · 真实内核执行");
      await page.getByRole("button", { name: /运行结束/u }).last().click();
      await expect(page.getByTestId("event-content")).toContainText(branch.end);
      await page.goto(intro.href);
      await expect(heading).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

test("从补充阅读用键盘进入术语表与关于页，并回到对应课程", async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("缺少静态站点地址");
  const errors = observe(page, baseURL);
  await page.goto(sitePath("./"));
  const home = new URL(page.url());
  const footer = page.getByRole("navigation", { name: "补充阅读" });
  await expect(footer).toBeVisible();
  const casesLink = footer.getByRole("link", { name: "查看案例" });
  await casesLink.click();
  await expect(page).toHaveURL(new URL("#cases", home).href);
  await expect(page.getByRole("heading", { name: "案例导读" })).toBeInViewport();
  await casesLink.focus();
  await page.keyboard.press("Tab");
  const glossary = footer.getByRole("link", { name: "术语表" });
  await expect(glossary).toBeFocused();
  await expect(glossary).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new URL("glossary/", home).href);
  await expect(page.getByRole("heading", { name: "术语表", level: 1 })).toBeVisible();
  await expect(page.getByText("请求快照", { exact: true })).toBeVisible();
  const agentLoop = page.getByRole("list", { name: "Agent Loop（智能体循环）相关课程" });
  await expect(agentLoop.getByRole("link", { name: "最小 Agent Loop", exact: true })).toHaveAttribute("href", new URL("learn/minimal-loop/", home).pathname);
  await page.getByRole("main").getByRole("link", { name: "上下文工程", exact: true }).first().click();
  await expect(page).toHaveURL(new URL("learn/context-engineering/", home).href);
  await expect(page.getByRole("heading", { name: "上下文工程", level: 1 })).toBeVisible();
  await footer.getByRole("link", { name: "关于" }).click();
  await expect(page).toHaveURL(new URL("about/", home).href);
  await expect(page.getByRole("heading", { name: "关于 Harness Academy", level: 1 })).toBeVisible();
  await page.reload();
  const license = page.getByRole("region", { name: "参考来源与许可" });
  await expect(license).toContainText("公开展示");
  await expect(license).toContainText("教学源码");
  await expect(license).toContainText("保留其他权利");
  await expect(page.getByRole("heading", { name: "脚本演示与真实录制" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "参考来源与许可" })).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("390px 触控阅读", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

  test("案例分支竖排，术语与关于不溢出，未登记案例可返回首页", async ({ page }) => {
    for (const entry of cases) {
      await page.goto(sitePath("./"));
      const directory = page.getByRole("region", { name: "案例导读" });
      await expect(directory).toBeVisible();
      await directory.getByRole("link", { name: entry.title }).tap();
      const first = page.getByRole("region", { name: "允许执行" });
      const second = page.getByRole("region", { name: "拒绝执行" });
      await expect(first).toBeVisible();
      await expect(second).toBeVisible();
      const live = page.getByRole("link", { name: "查看真实模型录制" });
      await expect(live).toBeVisible();
      expect((await live.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      const top = await first.boundingBox();
      const bottom = await second.boundingBox();
      expect(top && bottom && bottom.y >= top.y + top.height && Math.abs(top.x - bottom.x) < 1).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
      await live.tap();
      await expect(page.locator(".capture-label")).toHaveText("真实模型录制");
      await expect(page.getByTestId("step-position")).toHaveText("1 / " + entry.endStep);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    const footer = page.getByRole("navigation", { name: "补充阅读" });
    for (const { link, heading } of [{ link: "术语表", heading: "术语表" }, { link: "关于", heading: "关于 Harness Academy" }]) {
      await footer.getByRole("link", { name: link }).tap();
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    const missing = await page.goto(sitePath("./cases/not-a-case/"));
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole("link", { name: "返回学习路径" })).toBeVisible();
  });
});
