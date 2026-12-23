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
    const link = page.getByRole("link", { name: /进入综合实战/u });
    await expect(link).toHaveAttribute("href", challenge);
    await link.click();
    await expect(page.locator("#open-37")).toBeVisible();
  }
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
    await page.locator('[data-grade="missing"]').getByRole("button", { name: "修改判断" }).click();
    await page.locator('[data-remove="71"]').click();
    await view("records");
    await pin(78);
    await pin(88);
    await view("sheet");
    await page.getByText("返回复盘").click();
    await expect(page.locator("[data-grade=pass]")).toHaveCount(4);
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
  await page.locator("#cite-37").press("Enter");
  await expect(page.locator("#cite-37")).toHaveAttribute("aria-pressed", "true");
});
