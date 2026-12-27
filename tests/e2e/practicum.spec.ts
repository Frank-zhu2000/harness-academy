import { readFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/repo-review-live.json", "utf8")));
const challenge = sitePath("./practicum/");
const recorded = "**/academy/traces/repo-review-live.json";

test("第六课与修复案例通向同一实战，回放精确到原始记录", async ({ page }) => {
  for (const from of ["learn/subagents-memory/", "cases/repo-review/"]) {
    await page.goto(sitePath("./" + from));
    if (from === "learn/subagents-memory/") {
      const entry = page.getByRole("listitem").filter({ hasText: "查看真实模型录制" });
      await expect(entry).toHaveCount(1);
      await expect(entry).not.toContainText(/37|43|读取失败|不存在的目标/u);
    }
    const link = page.getByRole("link", { name: /进入综合实战/u });
    await expect(link).toHaveAttribute("href", challenge);
    await link.click();
    await expect(page.locator("#open-37")).toBeVisible();
  }
  await page.getByRole("button", { name: "显示引导" }).click();
  await page.getByRole("button", { name: "全部 108" }).click();
  const entries = page.locator("#log .entry");
  await expect(entries).toHaveCount(108);
  expect(await entries.locator("a.replay").evaluateAll(links => links.map(a => a.getAttribute("href")))).toEqual(
    trace.events.map(e => sitePath("./playground/repo-review-live/") + "?step=" + e.seq),
  );
  await page.locator("#toggleSearch").click();
  await page.locator("#search").fill("FILE_NOT_FOUND");
  await expect(page.getByText("工具报错", { exact: true })).toHaveCount(2);
  await page.locator("#search").fill("#106");
  await page.locator("#open-106").click();
  await page.getByText("请求快照", { exact: true }).click();
  const event = trace.events[105];
  if (event?.type !== "model.requested") throw new Error("核对请求快照");
  await expect(page.locator(".raw-snapshot")).toHaveText(
    JSON.stringify(
      trace.snapshots.find(s => s.id === event.payload.snapshotId),
      null,
      2,
    ),
  );
  await page.locator("#cite-106").click();
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.locator(".entry a.replay").click()]);
  await expect(popup.getByTestId("step-position")).toHaveText("106 / 108");
  await popup.close();
  await expect(page.locator("#cite-106")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("#cite-106")).toHaveAttribute("aria-pressed", "false");
});

for (const width of [1440, 390]) {
  test(width + "px 四项实战允许补证、重新判断，完成标记与六课分开", async ({ page }) => {
    const mobile = width < 860;
    await page.setViewportSize({ width, height: 844 });
    await page.goto(challenge);
    const view = async (name: string) => {
      if (!mobile || (await page.locator("#" + name).isVisible())) return;
      // 用视口坐标点击固定栏。自动滚动到元素在文档流中的位置会改变待验证的阅读位置。
      const button = page.locator('.switch [data-view="' + name + '"]');
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = await button.boundingBox();
      if (!box) throw new Error("缺少实战切换按钮");
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator("#" + name)).toBeVisible();
    };
    const pin = async (n: number) => page.locator("#cite-" + n).click();
    const guide = page.getByRole("button", { name: "显示引导" });
    await expect(guide).toBeEnabled();
    await guide.press("Enter");
    await page.locator('[data-jump="37"]').press("Enter");
    await expect(page.locator("#open-37")).toBeFocused();
    await pin(37);
    const offset = await page.evaluate(() => scrollY);
    await view("sheet");
    await view("records");
    if (mobile) expect(Math.abs(offset - (await page.evaluate(() => scrollY)))).toBeLessThan(6);
    for (const { choice, pins } of [
      { choice: 1, pins: [43] },
      { choice: 2, pins: [71] },
      { choice: 0, pins: [39, 49, 97] },
      { choice: 1, pins: [105, 106] },
    ]) {
      await view("records");
      for (const n of pins) await pin(n);
      await view("sheet");
      await page.getByRole("radio").nth(choice).check();
      await page.locator("#next").click();
    }
    await expect(page.locator("[data-grade=missing]")).toHaveCount(1);
    await expect(page.getByText("标记实战完成")).toHaveCount(0);
    await expect(page.locator("[data-grade=missing]")).toContainText("第 78、88 步");
    await expect(page.locator("[data-grade=missing] details")).toHaveCount(0);
    await page.locator('[data-grade="missing"]').getByRole("button", { name: "修改判断" }).click();
    await page.locator('[data-remove="71"]').click();
    await view("records");
    await pin(78);
    await pin(88);
    await view("sheet");
    await page.getByText("返回复盘").click();
    await expect(page.locator("[data-grade=pass]")).toHaveCount(4);
    await expect(page.getByRole("link", { name: /毕业项目/u })).toHaveAttribute("href", sitePath("./first-harness/"));
    await page.getByText("标记实战完成").click();
    await expect(page.getByText("撤销实战完成")).toBeVisible();
    expect(
      await page.evaluate(() => Object.values(localStorage).map((value: string): unknown => JSON.parse(value))),
    ).toEqual([{ reading: null, replay: null, completed: ["repo-review-practicum"] }]);
    await page.getByText("重新开始", { exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#reset")).toBeFocused();
    await page.locator("#reset").click();
    await page.getByText("清空并重试").click();
    await expect(page.locator("#cite-37")).toHaveAttribute("aria-pressed", "false");
    await page.goto(sitePath("./"));
    await expect(page.getByText("已完成 0 / 6 课")).toBeVisible();
    await page.getByRole("link", { name: /综合实战已完成/u }).click();
    await page.getByText("撤销实战完成").first().click();
    await page.goto(sitePath("./"));
    await expect(page.getByLabel("本机学习进度")).toHaveCount(0);
  });
}

test("错误版本停止评分，恢复录制后可以重试，禁用存储也可查证", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("禁止存储");
      },
    }),
  );
  await page.route(recorded, route =>
    route.fulfill({ json: { ...trace, capture: { ...trace.capture, mode: "scripted" } } }),
  );
  await page.goto(challenge);
  await expect(page.locator(".practicum").getByRole("alert")).toContainText("实战");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.unroute(recorded);
  await page.getByRole("button", { name: "重新加载" }).click();
  await page.getByRole("button", { name: "显示引导" }).click();
  await page.locator("#cite-37").press("Enter");
  await expect(page.locator("#cite-37")).toHaveAttribute("aria-pressed", "true");
});

for (const width of [1440, 390]) {
  test(width + "px 独立查证默认收起全部记录，切换引导保留判断和引用", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(challenge);
    const guide = page.getByRole("button", { name: "显示引导" });
    const entries = page.locator("#log .entry");
    await expect(entries).toHaveCount(108);
    await expect(page.locator("#log .open[aria-expanded=true], #log .failed, [data-jump]")).toHaveCount(0);
    await expect(page.locator(".banner")).not.toContainText(/读取错误|37|43/u);
    await expect(page.locator("#open-37")).toContainText("README 子任务 · 工具结果");
    await expect(page.locator("#open-104")).toContainText("主任务 · 记忆更新");
    await page.locator("#toggleSearch").click();
    await page.locator("#search").fill("读取失败");
    await expect(entries).toHaveCount(0);
    await page.locator("#search").fill("主任务 · 记忆更新");
    await expect(entries).toHaveCount(2);
    await page.locator("#search").fill("FILE_NOT_FOUND");
    await expect(entries).toHaveCount(10);
    await expect(page.locator("#log .failed, #log .title small")).toHaveCount(0);
    await page.locator("#open-37").press("Enter");
    await expect(page.locator("#detail-37")).toContainText("FILE_NOT_FOUND");
    await page.locator("#cite-37").click();
    if (width < 860) await page.locator('button[data-view="sheet"]').click();
    await page.getByRole("radio").nth(1).check();
    await guide.press("Enter");
    await expect(page.locator("#toggleGuide")).toBeFocused();
    await expect(page.locator('.practicum .sr[role="status"]')).toHaveText("已显示引导和精选记录，保留你的作答。");
    await expect(page.locator("#records")).toBeVisible();
    await expect(entries).toHaveCount(22);
    await expect(page.locator("#detail-37")).toBeVisible();
    await expect(page.locator("[data-jump]")).toHaveCount(2);
    await expect(page.locator("#open-37")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#open-37")).toContainText("读取失败");
    await page.getByRole("button", { name: "收起引导" }).click();
    await expect(entries).toHaveCount(108);
    await expect(page.locator("#log .open[aria-expanded=true], #log .failed, [data-jump]")).toHaveCount(0);
    await expect(page.locator("#cite-37")).toHaveAttribute("aria-pressed", "true");
    if (width < 860) await page.locator('button[data-view="sheet"]').press("Enter");
    await expect(page.locator("#citations button").first()).toBeVisible();
    await expect(page.locator("#citations button").first()).not.toHaveAccessibleName(/读取失败/u);
    await expect(page.locator("#sheet input:checked")).toHaveCount(1);
    await expect(page.locator("#sheet input").nth(1)).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(width + "px 独立复盘先给线索，可按需查阅解析，补一条前证后再交卷", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(challenge);
    const view = async (name: "sheet" | "records") => {
      if (width < 860 && !(await page.locator("#" + name).isVisible())) {
        await page.locator('button[data-view="' + name + '"]').press("Enter");
      }
      await expect(page.locator("#" + name)).toBeVisible();
    };
    for (const { choice, pins } of [
      { choice: 1, pins: [37, 43] },
      { choice: 2, pins: [78, 88] },
      { choice: 0, pins: [97] },
      { choice: 1, pins: [104, 106] },
    ]) {
      await view("records");
      for (const n of pins) await page.locator("#cite-" + n).click();
      await view("sheet");
      await page.getByRole("radio").nth(choice).check();
      await page.locator("#next").click();
    }
    const missing = page.locator("[data-grade=missing]");
    const reviewTitle = page.getByRole("heading", { level: 2, name: "还有 1 项需要复查。", exact: true });
    await expect(reviewTitle).toBeFocused();
    await expect(page.locator("#report details[open]")).toHaveCount(0);
    const toggle = page.locator("#toggleGuide");
    const announcement = page.locator('.practicum .sr[role="status"]');
    await toggle.press("Enter");
    await expect(announcement).toHaveText("已展开全部解析，保留你的作答。");
    await expect(page.locator("#records")).toBeHidden();
    const references = page.locator("#report .refs");
    await expect(references.filter({ hasText: "参考证据" })).toHaveCount(4);
    await expect(references.filter({ hasText: "你的引用" })).toHaveCount(4);
    await expect(missing.locator(".refs").filter({ hasText: "参考证据" })).toBeVisible();
    await toggle.press("Enter");
    await expect(announcement).toHaveText("已收起解析，可逐题查看。保留你的作答。");
    await expect(toggle).toBeFocused();
    await expect(page.locator("#report details")).toHaveCount(4);
    await expect(page.locator("#report details[open]")).toHaveCount(0);
    await expect(missing.locator(".review-hint")).toBeVisible();
    await expect(missing.locator(".review-hint")).not.toContainText(/\d/u);
    expect(await page.locator("#report").innerText()).not.toMatch(/第 (39|49|61) 步|参考证据/u);
    await missing.getByText("查看解析", { exact: true }).press("Enter");
    await expect(missing.locator("details")).toContainText("第 61 步");
    await expect(missing.locator('a[href$="?step=61"]')).toBeVisible();
    await missing.getByRole("button", { name: "修改判断" }).click();
    await view("records");
    await expect(page.locator("#cite-97")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#cite-61").click();
    await view("sheet");
    await expect(page.getByRole("radio").first()).toBeChecked();
    await page.getByText("返回复盘").click();
    await expect(page.locator("[data-grade=pass]")).toHaveCount(4);
    await expect(page.getByText("标记实战完成")).toBeVisible();
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });
}

test("实战保留配对的调用和申请，分别补全决定与移除无关引用", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(challenge);
  await expect(page.locator("#sheet")).toContainText("先引用直接证据。查报错或授权时，可附上对应的调用或申请。");
  const cite = async (n: number) => page.locator("#cite-" + n).press("Enter");
  for (const { choice, pins } of [
    { choice: 1, pins: [36, 37, 42, 43, 61] },
    { choice: 2, pins: [77, 87] },
    { choice: 0, pins: [39, 49, 97] },
    { choice: 1, pins: [105, 106] },
  ]) {
    for (const n of pins) await cite(n);
    await page.getByRole("radio").nth(choice).check();
    await page.locator("#next").press("Enter");
  }
  const missing = page.locator("[data-grade=missing]");
  const extra = page.locator("[data-grade=extra]");
  await expect(missing.locator(".review-hint")).toContainText("审批编号");
  await expect(missing.locator(".review-hint")).not.toContainText(/\d/u);
  await expect(extra.locator(".review-hint")).toContainText("直接证据已齐");
  await expect(page.getByText("标记实战完成")).toHaveCount(0);
  await extra.getByText("查看解析", { exact: true }).press("Enter");
  await expect(extra.locator("details")).toContainText("第 61 步没有直接回答");
  await extra.getByRole("button", { name: "修改判断" }).press("Enter");
  await page.locator('[data-remove="61"]').press("Enter");
  await page.getByText("返回复盘").press("Enter");
  await expect(page.locator("[data-grade=pass]")).toHaveCount(3);
  await missing.getByRole("button", { name: "修改判断" }).press("Enter");
  await cite(78);
  await cite(88);
  await page.getByText("返回复盘").press("Enter");
  await expect(page.locator("[data-grade=pass]")).toHaveCount(4);
  for (const i of [0, 1]) {
    await expect(page.locator("#report article").nth(i).locator(".refs").first().locator("a")).toHaveCount(4);
  }
  await expect(page.getByText("标记实战完成")).toBeVisible();
});
