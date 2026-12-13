import { sitePath } from "../helpers/site-path.js";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { parseTrace } from "@harness/contracts";

async function openReplayAndRefresh(page: Page, traceId: string) {
  await page.getByRole("link", { name: /查看运行回放/ }).click();
  // 等待客户端路由切换且首帧可用，避免刷新仍在显示的课程文章。
  await expect(page).toHaveURL(url => url.pathname.endsWith(`/playground/${traceId}/`));
  await expect(page.getByTestId("trace-player")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("trace-player")).toBeVisible();
}

test("第六课区分父子上下文、记忆审批与新会话，再检查完整案例", async ({ page }) => {
  await page.goto(sitePath("./"));
  await page.getByRole("link", { name: "只读子任务与记忆", exact: true }).click();
  await expect(page.getByRole("heading", { name: "只读委派：共享预算，隔离上下文", exact: true })).toBeVisible();
  await openReplayAndRefresh(page, "lesson-06-scripted");
  await page.getByRole("button", { name: /子任务开始.*main-readme/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("只读");
  await page.getByRole("button", { name: /请求模型.*main-readme/ }).first().click();
  await expect(page.locator(".snapshot-label")).toContainText("main-readme");
  await expect(page.getByText("本轮工具定义 · 3 个", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /记忆提议.*已确认保存/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("下次");
  await page.screenshot({ path: test.info().outputPath("t08-delegation-desktop.png"), fullPage: true });
  await page.goto(sitePath("./learn/subagents-memory/"));
  await page.getByRole("link", { name: "检查新会话的已确认记忆", exact: true }).click();
  await page.getByRole("button", { name: /请求模型/ }).first().click();
  await expect(page.locator(".message-stack .source-badge").filter({ hasText: "已确认记忆" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "请求上下文", exact: true }).click();
  await page.screenshot({ path: test.info().outputPath("t08-memory-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(sitePath("./learn/subagents-memory/"));
  await page.getByRole("link", { name: "检查 repo-review 脚本回放", exact: true }).click();
  await expect(page.getByRole("button", { name: /请求确认/ })).toHaveCount(4);
  await page.getByRole("button", { name: /请求确认/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("跨会话记忆原文");
  await page.getByRole("button", { name: /运行结束/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("本地链接检查");
  await page.goto(sitePath("./learn/subagents-memory/"));
  await page.getByRole("link", { name: "检查 repo-review 拒绝回放", exact: true }).click();
  await page.getByRole("button", { name: /运行结束/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("未声明整体完成");
});

test("第五课展示按需技能与钩子拒绝，资料来源和未执行结果清楚", async ({ page }) => {
  await page.goto(sitePath("./"));
  await page.getByRole("link", { name: "Skills 与 Hooks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "资料与宿主行为的边界", exact: true })).toBeVisible();
  await openReplayAndRefresh(page, "lesson-05-scripted");
  await page.getByRole("button", { name: /技能载入.*document-review/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("只读资料，不授予权限");
  await page.getByRole("button", { name: /请求模型/ }).nth(1).click();
  await expect(page.locator(".message-stack .source-badge").filter({ hasText: /^技能$/u })).toBeVisible();
  await page.getByRole("button", { name: /钩子结果.*before-1.*拒绝/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("PRESERVE_README");
  await page.getByRole("button", { name: /工具结果/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("HOOK_DENIED");
  await page.screenshot({ path: test.info().outputPath("t07-skills-desktop.png"), fullPage: true });
  await page.getByRole("button", { name: /运行结束/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("未写入");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "请求上下文", exact: true }).click();
  await page.screenshot({ path: test.info().outputPath("t07-skills-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(sitePath("./learn/skills-hooks/"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("第四课回放保留清理与摘要前后快照，摘要来源可辨认", async ({ page }) => {
  await page.goto(sitePath("./"));
  await page.getByRole("link", { name: "上下文工程", exact: true }).click();
  await expect(page.getByRole("heading", { name: "历史记录与请求工作集", exact: true })).toBeVisible();
  await openReplayAndRefresh(page, "lesson-04-scripted");
  await page.getByRole("button", { name: /请求模型/ }).nth(1).click();
  await expect(page.locator(".message-stack")).toContainText("演示记录 a");
  await page.getByRole("button", { name: /上下文变化.*清理旧结果/ }).click();
  await expect(page.getByTestId("context-comparison")).toContainText("处理前");
  await expect(page.getByTestId("context-comparison")).toContainText("处理后");
  await page.getByRole("button", { name: /请求模型.*摘要请求/ }).click();
  await expect(page.getByText("本轮工具定义 · 0 个", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /上下文变化.*摘要旧轮次/ }).click();
  await expect(page.getByTestId("context-comparison")).toContainText("source=summary");
  await page.getByTestId("context-comparison").locator(":scope > details > summary").nth(1).click();
  await page.screenshot({ path: test.info().outputPath("t06-context-desktop.png"), fullPage: true });
  await page.getByRole("button", { name: /请求模型/ }).last().click();
  await expect(page.locator(".message-stack .source-badge").filter({ hasText: "历史摘要" })).toBeVisible();
  await page.getByRole("button", { name: /请求模型/ }).nth(1).click();
  await expect(page.locator(".message-stack")).toContainText("演示记录 a");
  await expect(page.locator(".message-stack")).not.toContainText("已清理");
  await page.getByRole("button", { name: /运行结束/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("不可变快照");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /上下文变化.*摘要旧轮次/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("t06-context-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "请求上下文", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(sitePath("./learn/context-engineering/"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("从首页读第一课并检查单步、回退、上下文与播放", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => { failures.push(error.message); });
  page.on("response", response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  await page.goto(sitePath("./"));
  await page.getByRole("link", { name: /开始第一课/ }).click();
  await expect(page.getByRole("heading", { name: "最小 Agent Loop", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "本地复现", exact: true })).toBeVisible();
  await page.getByRole("link", { name: /查看运行回放/ }).click();
  await expect(page.getByText("确定性演示 · 真实内核执行", { exact: true })).toBeVisible();
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await expect(page.getByText("快照尚未产生", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await expect(page.getByText("main-request-1-snapshot", { exact: true })).toBeVisible();
  const firstContext = await page.locator(".context-panel").innerText();
  await page.getByRole("button", { name: /05 工具结果/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("生成第一个问候文件");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByText("main-request-2-snapshot", { exact: true })).toBeVisible();
  await expect(page.locator(".context-panel")).toContainText("你好，<name>！");
  await page.getByRole("button", { name: /02 请求模型/ }).click();
  await expect(page.locator(".context-panel")).toHaveText(firstContext, { useInnerText: true });
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await expect(page.getByRole("button", { name: "暂停", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  expect(failures).toEqual([]);
});

test("390px 手机用标签切换上下文，页面无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(sitePath("./playground/lesson-01-scripted/"));
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "请求上下文", exact: true }).click();
  await expect(page.getByText("main-request-1-snapshot", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "事件与结果", exact: true }).click();
  await expect(page.getByRole("heading", { name: "运行时间线" })).toBeVisible();
  await page.goto(sitePath("./learn/minimal-loop/"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(sitePath("./"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("静态深层页面刷新仍可加载，错误轨迹有中文提示", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/"));
  await page.reload();
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await page.route("**/academy/traces/lesson-01-scripted.json", route => route.fulfill({ json: { schemaVersion: "999" } }));
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "轨迹数据未通过校验" })).toBeVisible();
  await expect(page.getByRole("link", { name: /返回第一课/ })).toBeVisible();
});

test("轨迹里的 HTML 与脚本标签只作为文本显示", async ({ page }) => {
  const text = '<img src=x onerror="window.__harnessInjected=true"><script>window.__harnessInjected=true</script>';
  await page.route("**/academy/traces/lesson-01-scripted.json", async route => {
    const response = await route.fetch();
    const data: unknown = await response.json();
    const trace = parseTrace(data);
    const first = trace.events[0];
    if (first?.type !== "run.started") throw new Error("测试轨迹缺少运行开始事件");
    first.payload.input = text;
    await route.fulfill({ json: trace });
  });
  await page.goto(sitePath("./playground/lesson-01-scripted/"));
  await expect(page.getByTestId("event-content")).toHaveText(text);
  await expect(page.locator(".event-detail img, .event-detail script")).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(window, "__harnessInjected"))).toBe(false);
});

test("第二课从清单进入，回放两个注册工具并保留结果调用 ID", async ({ page }) => {
  await page.goto(sitePath("./"));
  await expect(page.getByRole("link", { name: "工具与事件", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "工具与事件", exact: true }).click();
  await expect(page.getByRole("heading", { name: "工具与事件", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "注册表是唯一入口", exact: true })).toBeVisible();
  await page.getByRole("link", { name: /查看运行回放/ }).click();
  await expect(page.getByText("10 个事件", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /请求模型/ }).nth(0).click();
  await expect(page.getByText("list_dir", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: /请求工具 list_dir/ }).click();
  await page.getByRole("button", { name: /工具结果/ }).first().click();
  await expect(page.getByTestId("event-content")).toContainText("request.md");
  await page.getByRole("button", { name: /请求模型/ }).nth(1).click();
  await expect(page.locator(".snapshot-label")).toContainText("main-request-2-snapshot");
  await expect(page.locator(".message-stack")).toContainText("list-root");
  await expect(page.locator(".message-stack")).toContainText("read-request");
  await expect(page.getByText("本轮工具定义 · 2 个", { exact: true })).toBeVisible();
});

test("第三课能分别检查计划与写入审批，再查看拒绝分支", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => { failures.push(error.message); });
  page.on("response", response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  await page.goto(sitePath("./"));
  await page.getByRole("link", { name: "权限与计划", exact: true }).click();
  await expect(page.getByRole("heading", { name: "批准计划之后，写入仍要确认", exact: true })).toBeVisible();
  await page.getByRole("link", { name: /查看运行回放/ }).click();
  const approvals = page.getByRole("button", { name: /请求确认/ });
  await expect(approvals).toHaveCount(2);
  await approvals.nth(0).click();
  await expect(page.getByTestId("event-content")).toContainText("完整计划");
  await expect(page.getByTestId("event-content")).toContainText("callId");
  await approvals.nth(1).click();
  await expect(page.getByTestId("event-content")).toContainText("完整写入内容");
  await expect(page.getByTestId("event-content")).toContainText("export function greet");
  await page.getByRole("button", { name: /运行结束/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("文件内容符合要求");
  await page.goto(sitePath("./learn/permissions-planning/"));
  await page.getByRole("link", { name: "检查写入被拒绝的回放", exact: true }).click();
  await page.getByRole("button", { name: /工具结果/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("APPROVAL_DENIED");
  await page.getByRole("button", { name: /运行结束/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("尚未完成");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(sitePath("./learn/permissions-planning/"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(failures).toEqual([]);
});
