import { expect, test } from "@playwright/test";
import { parseTrace } from "@harness/contracts";

test("从首页读第一课并检查单步、回退、上下文与播放", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => { failures.push(error.message); });
  page.on("response", response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  await page.goto("./");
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
  await page.goto("./playground/lesson-01-scripted/");
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "请求上下文", exact: true }).click();
  await expect(page.getByText("main-request-1-snapshot", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "事件与结果", exact: true }).click();
  await expect(page.getByRole("heading", { name: "运行时间线" })).toBeVisible();
  await page.goto("./learn/minimal-loop/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("./");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("静态深层页面刷新仍可加载，错误轨迹有中文提示", async ({ page }) => {
  await page.goto("./playground/lesson-01-scripted/");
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
  await page.goto("./playground/lesson-01-scripted/");
  await expect(page.getByTestId("event-content")).toHaveText(text);
  await expect(page.locator(".event-detail img, .event-detail script")).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(window, "__harnessInjected"))).toBe(false);
});

test("第二课从清单进入，回放两个注册工具并保留结果调用 ID", async ({ page }) => {
  await page.goto("./");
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
  await page.goto("./");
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
  await page.goto("./learn/permissions-planning/");
  await page.getByRole("link", { name: "检查写入被拒绝的回放", exact: true }).click();
  await page.getByRole("button", { name: /工具结果/ }).last().click();
  await expect(page.getByTestId("event-content")).toContainText("APPROVAL_DENIED");
  await page.getByRole("button", { name: /运行结束/ }).click();
  await expect(page.getByTestId("event-content")).toContainText("尚未完成");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("./learn/permissions-planning/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(failures).toEqual([]);
});
