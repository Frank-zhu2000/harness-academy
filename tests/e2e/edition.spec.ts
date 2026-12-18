import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

test("首页的事件流、六课目录和两份快照联动", async ({ page }) => {
  await page.goto(sitePath("./"));
  const demo = page.getByRole("region", { name: "第一课脚本回放" });
  await expect(demo.getByRole("heading")).toHaveText("工具结果");
  await demo.getByRole("button", { name: "下一步" }).click();
  await expect(demo.getByRole("heading")).toHaveText("再次请求");
  const comparison = page.getByRole("region", { name: "模型看到了什么？" });
  await expect(comparison).toContainText("4 条消息");
  await comparison.getByRole("button", { name: "工具返回" }).click();
  await expect(comparison).toContainText("2 条消息");
  await page.getByRole("button", { name: "预览上下文工程" }).click();
  await page.getByRole("link", { name: "本课变化" }).click();
  await expect(page).toHaveURL(sitePath("./learn/context-engineering/#changes"));
});

test("第四课引用候选快照，播放器返回原有选择", async ({ page }) => {
  await page.goto(sitePath("./learn/context-engineering/"));
  const lab = page.getByRole("region", { name: "请求发出前，内容怎样变短？" });
  await expect(lab).toContainText("31,339");
  await lab.getByRole("button", { name: "替换为摘要" }).click();
  await expect(lab).toContainText("21,519 个字符");
  await lab.getByRole("link", { name: /任务请求/ }).click();
  await expect(page.getByTestId("step-position")).toHaveText("18 / 20");
  await page.getByRole("link", { name: /返回上下文工程/ }).click();
  await expect(lab.getByRole("button", { name: "替换为摘要" })).toHaveAttribute("aria-pressed", "true");
});

test("案例记忆批准跳转并回到保存步骤", async ({ page }) => {
  await page.goto(sitePath("./cases/repo-review/"));
  await page.getByRole("button", { name: "真实录制", exact: true }).click();
  await page.getByRole("button", { name: /保存项目约定/ }).click();
  await page.getByRole("link", { name: /批准保存/ }).click();
  await expect(page.getByTestId("step-position")).toHaveText("103 / 108");
  await page.getByRole("link", { name: "返回案例", exact: true }).click();
  await expect(page.getByRole("button", { name: /保存项目约定/ })).toHaveAttribute("aria-pressed", "true");
});

test("双案例保留脚本与真实分支，代码与链接证据可以往返", async ({ page }) => {
  await page.goto(sitePath("./#cases"));
  const shelf = page.getByRole("region", { name: "案例导读" });
  await shelf.getByRole("button", { name: "真实录制" }).click();
  await shelf.getByRole("link", { name: "案例详情" }).first().click();
  await expect(page.locator(".case-study .file-text")).toContainText("export function greet");
  await page.getByRole("button", { name: "脚本拒绝" }).click();
  await expect(page.locator("#detail")).toContainText("APPROVAL_DENIED");
  await page.getByRole("link", { name: /拒绝决定/ }).click();
  await expect(page.getByTestId("step-position")).toHaveText("22 / 26");
  await page.getByRole("link", { name: "返回案例", exact: true }).click();
  await expect(page.getByRole("button", { name: "脚本拒绝" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#detail")).toContainText("没有生成 hello.ts");
});

test("第五课钩子结果与第六课后续会话各自可核对", async ({ page }) => {
  await page.goto(sitePath("./learn/skills-hooks/#lab"));
  await page.getByRole("button", { name: "后置观察", exact: true }).first().click();
  await expect(page.locator("#lab")).toContainText("HOOK_DENIED");
  await page.goto(sitePath("./learn/subagents-memory/#lab"));
  await page.locator("#lab").getByRole("button", { name: "记忆" }).click();
  await page
    .locator("#lab")
    .getByRole("link", { name: /新会话/ })
    .click();
  await expect(page).toHaveURL(/lesson-06-next-session\/\?step=2/);
  await expect(page.locator(".message-stack")).toContainText("已确认记忆");
  await page.getByRole("link", { name: /返回只读子任务与记忆/ }).click();
  await expect(page.locator("#lab").getByRole("button", { name: "记忆" })).toHaveAttribute("aria-pressed", "true");
});

test("按键进入源码面板、切换指定录制与恢复当前事件", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=6"));
  await page.getByRole("group", { name: "并排查看" }).getByRole("button", { name: "源码" }).press("Enter");
  await expect(page.locator('.source-line[data-highlighted="true"]')).toContainText("@anchor model-request");
  await page.getByLabel("切换录制", { exact: true }).selectOption("repo-review-live");
  await expect(page.getByTestId("step-position")).toHaveText("1 / 108");
  await page.getByRole("slider", { name: "选择回放步骤" }).press("End");
  await expect(page.getByTestId("step-position")).toHaveText("108 / 108");
  await page.getByText("事件原文", { exact: true }).click();
  await expect(page.locator(".event-detail details pre")).toContainText("run.finished");
});

test("折叠菜单和小屏实验面板可用键盘操作", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(sitePath("./learn/tools-events/#lab"));
  const menu = page.getByRole("button", { name: "展开导航" });
  await menu.click();
  await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  const panel = page.locator("#lab");
  await panel.getByRole("button", { name: "列出目录" }).press("ArrowRight");
  await expect(panel.getByRole("button", { name: "读取文件" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel).toContainText("read-request");
});

test("课程短演示切换步骤后回到同一讲解", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-02-scripted/?step=7"));
  await expect(page.getByTestId("step-position")).toHaveText("7 / 10");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText("8 / 10");
  await page.getByRole("link", { name: "返回工具与事件" }).click();
  await expect(page).toHaveURL(/tools-events\/\?step=8#player$/);
  await expect(page.getByLabel("选择回放步骤")).toHaveValue("7");
  await expect(page.getByRole("link", { name: "完整回放" })).toHaveAttribute(
    "href",
    sitePath("./playground/lesson-02-scripted/?step=8"),
  );
});
