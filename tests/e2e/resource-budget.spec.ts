import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const route = sitePath("./resource-budget/");

for (const width of [1440, 390, 320]) {
  test("资源预算 · 先判断，再核对被拒绝的申请和迟到回执 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(sitePath("./observability/#practice"));
    const entry = page.getByRole("link", { name: /继续练习.*资源预算与成本控制/u });
    await expect(entry).toHaveAttribute("href", route);
    await entry.click();
    await expect(page).toHaveURL(route);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("36");
    const before = await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const question = page.locator("#prediction");
    const wrong = question.getByRole("button", { name: "两笔都能发" });
    const yes = question.getByRole("button", { name: "只能先发一笔" });
    await expect(wrong).toHaveAttribute("aria-pressed", "false");
    await expect(yes).toHaveAttribute("aria-pressed", "false");
    await expect(question.getByRole("status")).toBeEmpty();
    await wrong.focus();
    await page.keyboard.press("Space");
    await expect(wrong).toBeFocused();
    await expect(question.getByRole("status")).toContainText("预留");
    await expect(question.getByRole("status")).toContainText("43");
    await question.getByRole("link", { name: "核对第 5 毫秒" }).click();
    await expect(page).toHaveURL(route + "#ledger");
    const ledger = page.locator("#ledger");
    const receipt = ledger.getByRole("region", { name: "逐笔账本" });
    await expect(receipt).toContainText("7 + 18 + 18 = 43");
    await expect(receipt).toContainText("还差 7 点");
    await expect(receipt).toContainText("CREDIT_LIMIT");
    await ledger.getByRole("button", { name: /介绍页.*结算/u }).click();
    await expect(receipt).toContainText("16 点");
    await expect(receipt).toContainText("停止后");
    await ledger.getByRole("button", { name: "串行" }).click();
    await expect(receipt).toContainText("16 + 0 + 18 = 34");
    await expect(receipt).toContainText("可以发出");
    await expect(ledger.getByRole("button", { name: /核验链接/u })).toBeVisible();
    await yes.click();
    await expect(question.getByRole("status")).toContainText("判断正确");
    await expect(wrong).toHaveAttribute("aria-pressed", "false");
    await expect(yes).toHaveAttribute("aria-pressed", "true");
    await question.getByRole("link", { name: "核对第 5 毫秒" }).click();
    await expect(receipt).toContainText("还差 7 点");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])).toEqual(before);
    await page.reload();
    await expect(wrong).toHaveAttribute("aria-pressed", "false");
    await expect(yes).toHaveAttribute("aria-pressed", "false");
    await expect(receipt).toContainText("还差 7 点");
  });
}

test("资源预算 · 停止前的结算不被当作迟到回执，展开图标不越界", async ({ page }) => {
  await page.goto(route);
  const ledger = page.locator("#ledger");
  const book = ledger.getByRole("region", { name: "逐笔账本" });
  await expect(ledger.locator("[role=status]")).not.toBeInViewport();
  await page.getByRole("button", { name: "只能先发一笔" }).click();
  await page.getByRole("link", { name: "核对第 5 毫秒" }).click();
  await ledger.getByRole("button", { name: /主任务.*结算/u }).click();
  await expect(book).toContainText("余下的 3 点");
  await expect(book).not.toContainText("停止后");
  const slider = page.getByRole("slider");
  await slider.focus();
  await page.keyboard.press("Home");
  await ledger.getByRole("button", { name: "串行" }).click();
  await ledger.getByRole("button", { name: /介绍页.*结算/u }).click();
  await expect(book).toContainText("余下的 9 点");
  await expect(book).not.toContainText("停止后");
  for (const summary of await page.locator("main details summary").all()) await summary.click();
  const sizes = await page.locator("main details[open]").evaluateAll(items => items.map(el => el.scrollWidth - el.clientWidth));
  expect(sizes).toEqual([0, 0, 0, 0, 0]);
});

test("资源预算 · 键盘跨过两种排程各自的最低点数，边界正确且可复位", async ({ page }) => {
  await page.goto(route + "#ledger");
  const slider = page.getByRole("slider", { name: "点数上限" });
  const status = page.locator("#ledger [role=status]");
  await expect(slider).toHaveValue("36");
  await slider.focus();
  await page.keyboard.press("Home");
  for (let i = 30; i < 42; i += 1) await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("42");
  await expect(status).toContainText("还差 1 点");
  await page.keyboard.press("ArrowRight");
  await expect(status).toContainText("可以发出");
  await expect(slider).toBeFocused();
  await page.getByRole("button", { name: "串行" }).click();
  await slider.focus();
  await page.keyboard.press("Home");
  for (let i = 30; i < 33; i += 1) await page.keyboard.press("ArrowRight");
  await expect(status).toContainText("还差 1 点");
  await page.keyboard.press("ArrowRight");
  await expect(status).toContainText("可以发出");
  await page.getByRole("button", { name: "恢复题设" }).click();
  await expect(slider).toHaveValue("36");
  await expect(page.getByRole("button", { name: "并行", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(status).toContainText("还差 7 点");
  for (const name of ["输出用量缺失", "实际用量超过预留"]) {
    const summary = page.locator("#receipts summary").filter({ hasText: name });
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#receipts details[open]").filter({ hasText: name })).toBeVisible();
  }
  await expect(page.locator("#receipts")).toContainText("USAGE_UNKNOWN");
  await expect(page.locator("#receipts")).toContainText("OVER_RESERVATION");
});

test("资源预算 · 无脚本时可读结论并分别下载两个独立练习包", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "", javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto(route);
    await expect(page.getByText(/需要 JavaScript/u)).toBeVisible();
    await expect(page.locator("#ledger")).toContainText("7 + 18 + 18 = 43");
    await expect(page.locator("#practice")).toContainText("18/18");
    for (const kind of ["Starter", "Reference"]) {
      const name = "Harness-Resource-Budget-" + kind + ".zip";
      const link = page.locator('a[download][href$="' + name + '"]');
      if (kind === "Reference") {
        await expect(link).toBeHidden();
        await page.locator("#practice summary").click();
      }
      await expect(link).toHaveAttribute("href", sitePath("./downloads/" + name));
      const pending = page.waitForEvent("download");
      await link.click();
      const file = await pending;
      expect(file.suggestedFilename()).toBe(name);
      expect((await readFile(await file.path())).equals(await readFile("apps/web/public/downloads/" + name))).toBe(true);
    }
  } finally {
    await context.close();
  }
});
