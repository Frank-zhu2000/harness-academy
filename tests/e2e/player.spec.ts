import { sitePath } from "../helpers/site-path.js";
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { parseCourseBundle } from "@harness/contracts";

for (const width of [1440, 390]) {
  test(`${width}px 下直达自测所用的第 6 步，首次加载与刷新只请求该步插图`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const pictures: string[] = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.includes("/illustrations/route-")) pictures.push(path);
    });
    // 禁用缓存，使刷新也能独立核对请求的插图。
    await page.route("**/illustrations/route-*.webp", route => route.continue());
    const path = sitePath("./playground/lesson-01-scripted/?step=6");
    for (const reload of [false, true]) {
      pictures.length = 0;
      const picture = page.waitForResponse("**/illustrations/route-request.webp");
      if (reload) await page.reload();
      else await page.goto(path);
      await expect(page.getByTestId("step-position")).toHaveText("6 / 8");
      await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
      const response = await picture;
      expect(response.status()).toBe(200);
      expect(await response.finished()).toBeNull();
      await page.waitForLoadState("networkidle");
      expect(pictures).toEqual([sitePath("./illustrations/route-request.webp")]);
    }
  });
}

test("深链接刷新保持步骤，暂停后不会继续跳动", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=2&agent=main"));
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await page.reload();
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  const position = await page.getByTestId("step-position").textContent();
  await page.waitForTimeout(2200);
  expect(await page.getByTestId("step-position").textContent()).toBe(position);
});

test("Agent 筛选保留全局序号，父子请求不串看，刷新保留深链接", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-06-scripted/"));
  await page.getByRole("button", { name: /请求模型.*main-readme/ }).first().click();
  const position = await page.getByTestId("step-position").textContent();
  await expect(page.getByTestId("snapshot-id")).toContainText("main-readme");
  await page.getByRole("button", { name: "main（主任务）", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText(position ?? "");
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-1-snapshot");
  await page.getByRole("button", { name: "main-readme（子任务）", exact: true }).click();
  await expect(page).toHaveURL(/agent=main-readme/u);
  const eventSteps = await page.locator(".event-list button").evaluateAll(items => items.map(item => item.getAttribute("data-event-step")));
  expect(eventSteps[0]).not.toBe("1");
  await page.reload();
  await expect(page.getByTestId("step-position")).toHaveText(position ?? "");
  await expect(page.getByTestId("snapshot-id")).toContainText("main-readme");
});

test("按请求检查旧快照，保留完整公开历史和未知用量", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=8"));
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
  await page.getByLabel("检查模型请求", { exact: true }).selectOption("main-request-1");
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-1-snapshot");
  await expect(page.getByTestId("context-usage")).toContainText("未知");
  await page.getByRole("button", { name: "全部历史", exact: true }).click();
  await expect(page.getByTestId("public-history")).toContainText("工具结果");
  await page.getByRole("button", { name: "本次请求", exact: true }).click();
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-1-snapshot");
});

test("固定源码和章节 Diff 来自静态课程包，390px 源码面板不溢出", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=2"));
  await expect(page.getByRole("heading", { name: "固定版本源码", exact: true })).toBeVisible();
  await expect(page.getByTestId("source-version")).toContainText("course-v1-01");
  await expect(page.getByTestId("source-version")).toContainText("4922e79f900f30bfb023f8efd4a609cb3b8ea6ad");
  await expect(page.locator('.source-line[data-highlighted="true"]')).toContainText("@anchor model-request：");
  await expect(page.getByTestId("trace-source-label")).toContainText("录制来源：course-v1-01 · 4922e79f900f30bfb023f8efd4a609cb3b8ea6ad");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "源码定位", exact: true }).click();
  await expect(page.getByRole("heading", { name: "固定版本源码", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("source-mobile.png"), fullPage: true });
  await page.getByRole("link", { name: "查看本课 Diff", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: /代码变化/ })).toBeVisible();
  await expect(page.getByTestId("diff-content")).toContainText("diff --git");
  expect(await page.locator(".diff-line.added").count()).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("轨迹与源码加载失败都有重试入口，损坏数据不展示半份内容", async ({ page }) => {
  let failTrace = true;
  let failCourse = true;
  await page.route("**/academy/traces/lesson-01-scripted.json", async route => {
    if (failTrace) { failTrace = false; await route.fulfill({ json: { schemaVersion: "999" } }); }
    else await route.continue();
  });
  await page.route("**/academy/courses/lesson-01.json", async route => {
    if (failCourse) { failCourse = false; await route.fulfill({ status: 503, body: "missing" }); }
    else await route.continue();
  });
  await page.goto(sitePath("./playground/lesson-01-scripted/"));
  await expect(page.getByRole("alert").filter({ hasText: "轨迹数据未通过校验" })).toBeVisible();
  await page.getByRole("button", { name: "重试加载", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await expect(page.getByRole("alert").filter({ hasText: "课程源码" })).toBeVisible();
  await page.getByRole("button", { name: "重试源码", exact: true }).click();
  await expect(page.getByTestId("source-version")).toContainText("course-v1-01");
});

test("源码与 Diff 中的 HTML 只显示字面文本", async ({ page }) => {
  const text = '<script>window.__sourceInjected=true</script><img src=x onerror="window.__sourceInjected=true">';
  await page.route("**/academy/courses/lesson-01.json", async route => {
    const response = await route.fetch();
    const input: unknown = await response.json();
    const bundle = parseCourseBundle(input);
    const anchor = bundle.anchors["model-request"];
    const file = bundle.files.find(item => item.path === anchor?.path);
    const sourceFile = bundle.source.files.find(item => item.path === file?.path);
    if (!file || !sourceFile) throw new Error("测试课程缺少模型请求源码");
    file.text = file.text.replace("// @anchor model-request：", `// @anchor model-request：${text}`);
    file.sha256 = createHash("sha256").update(file.text).digest("hex");
    sourceFile.sha256 = file.sha256;
    bundle.diff += `\n+${text}\n`;
    await route.fulfill({ json: bundle });
  });
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=2"));
  await expect(page.getByTestId("source-code")).toContainText(text);
  await expect(page.locator(".code-panel script, .code-panel img")).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(window, "__sourceInjected"))).toBe(false);
  await page.getByRole("link", { name: "查看本课 Diff", exact: true }).click();
  await expect(page.getByTestId("diff-content")).toContainText(text);
  await expect(page.locator(".diff-view script, .diff-view img")).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(window, "__sourceInjected"))).toBe(false);
});

test("键盘仅在播放器有焦点时响应，非法 URL 有中文回退提示", async ({ page }) => {
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=wrong&agent=unknown"));
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await expect(page.getByText(/URL 步骤无效.*回退/u)).toBeVisible();
  await page.locator("h1").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("step-position")).toHaveText("1 / 8");
  await page.getByTestId("trace-player").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await page.getByLabel("播放速度", { exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("step-position")).toHaveText("2 / 8");
  await page.goto(sitePath("./playground/lesson-02-scripted/"));
  await expect(page.getByTestId("step-position")).toHaveText("1 / 10");
});
