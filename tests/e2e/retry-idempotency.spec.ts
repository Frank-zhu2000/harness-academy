import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { sitePath } from "../helpers/site-path.js";

const sectionId = "retry-idempotency";
const route = sitePath("./fault-lab/#" + sectionId);
const budget = sitePath("./resource-budget/#recovery");

for (const width of [1440, 390]) {
  test("故障重试 · " + width + "px，先预测并核对迟到的首发", async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    const section = page.locator("#" + sectionId);
    await expect(section.getByRole("heading", { name: "超时之后，这一笔能重发吗？" })).toBeInViewport();
    const persist = () => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const stored = await persist();
    const ledger = section.getByRole("region", { name: "事后账本" });
    const options = section.getByRole("group", { name: "选择下一步" });
    const noRetry = options.getByRole("button", { name: "停下，转人工核对" });
    const sameKey = options.getByRole("button", { name: "保留原键，按条件重发" });
    const feedback = section.locator(".retry-prediction").getByRole("status");
    await expect(ledger).toHaveCount(0);
    await expect(section.getByText("暂无记录", { exact: true })).toBeVisible();
    await noRetry.focus();
    await page.keyboard.press("Enter");
    await expect(feedback).toContainText("判断有误");
    await sameKey.click();
    await expect(feedback).toContainText("判断正确");
    await expect(ledger).toContainText("4 点");
    await expect(section.getByRole("list", { name: "时间线" })).toContainText("12 ms");
    await expect(section.getByRole("list", { name: "时间线" })).toContainText("复用回执");
    await section.getByRole("button", { name: "起始策略", exact: true }).click();
    await expect(ledger).toContainText("8 点");
    await section.getByText("同键和换键的区别", { exact: true }).click();
    await expect(section.getByRole("table", { name: "两次发送的结果" }).getByRole("row", { name: /同键/u })).toContainText("R1 → R1");
    await expect(section.getByRole("table", { name: "两次发送的结果" }).getByRole("row", { name: /换键/u })).toContainText("R1 → R2");
    const a11y = await new AxeBuilder({ page }).include("#" + sectionId).analyze();
    await info.attach("retry-axe-" + width, { body: JSON.stringify({ violations: a11y.violations.map(x => x.id), incomplete: a11y.incomplete.map(x => x.id) }), contentType: "application/json" });
    expect(a11y.violations).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await persist()).toEqual(stored);
    await page.reload();
    await expect(ledger).toHaveCount(0);
    await expect(sameKey).toHaveAttribute("aria-pressed", "false");
  });
}

test("故障重试 · 从预算交接直达，切换情境清空选择并解释不同故障", async ({ page }) => {
  await page.goto(budget);
  const entry = page.getByRole("link", { name: "继续练习 · 故障重试与幂等" });
  await expect(entry).toHaveAttribute("href", route);
  await entry.click();
  await expect(page).toHaveURL(route);
  const section = page.locator("#" + sectionId);
  const ledger = section.getByRole("region", { name: "事后账本" });
  const feedback = section.locator(".retry-prediction").getByRole("status");
  for (const row of [
    { name: "丢回执", choice: "直接复用已核对的回执", verdict: "复用 R1", evidence: "已提交", counts: ["1 次", "1 条", "4 点"] },
    { name: "丢请求", choice: "保留原键，按条件重发", verdict: "收到 R1", evidence: "暂无记录", counts: ["2 次", "1 条", "4 点"] },
    { name: "执行中", choice: "等待当前操作", verdict: "等待结果", evidence: "执行中", counts: ["1 次", "1 条", "4 点"] },
    { name: "旧工具", choice: "停下，转人工核对", verdict: "停下核对", evidence: "无法查询", counts: ["1 次", "1 条", "4 点"] },
  ]) {
    await section.getByRole("group", { name: "切换故障情境" }).getByRole("button", { name: row.name, exact: true }).click();
    await expect(ledger).toHaveCount(0);
    await expect(section.locator("[data-retry-lookup]")).toHaveText(row.evidence);
    await section.getByRole("button", { name: row.choice, exact: true }).click();
    await expect(feedback).toContainText("判断正确");
    await expect(section.locator("[data-retry-result]")).toContainText(row.verdict);
    for (const count of row.counts) await expect(ledger).toContainText(count);
  }
  await section.getByRole("button", { name: "重新判断", exact: true }).click();
  await expect(ledger).toHaveCount(0);
  await expect(section.getByRole("button", { name: "直接复用已核对的回执" })).toBeFocused();
});

test("故障重试 · 关闭脚本仍可下载两份原样练习包，旧练习保留", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "", javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(route);
    const section = page.locator("#" + sectionId);
    await expect(page.locator("#practice").getByRole("link", { name: "下载起始包" })).toBeVisible();
    await expect(section.getByRole("group", { name: "选择下一步" })).toBeHidden();
    const starter = section.getByRole("link", { name: "下载重试起始包" });
    const reference = section.getByRole("link", { name: "下载重试参考解" });
    await expect(reference).toBeHidden();
    await section.getByText("查看重试参考解", { exact: true }).click();
    for (const [link, kind] of [[starter, "Starter"], [reference, "Reference"]] satisfies [typeof starter, string][]) {
      const filename = "Harness-Retry-Idempotency-" + kind + ".zip";
      await expect(link).toHaveAttribute("href", sitePath("./downloads/" + filename));
      const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
      expect(download.suggestedFilename()).toBe(filename);
      expect(await readFile(await download.path())).toEqual(await readFile("apps/web/public/downloads/" + filename));
    }
  } finally { await context.close(); }
});
