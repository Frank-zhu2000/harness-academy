import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const route = sitePath("./observability/");
const replay = (step: number) => sitePath("./playground/repo-review-live/?step=" + step);

for (const width of [1440, 390, 320]) {
  test("运行分析 · 从评测检查并行耗时、审批、同参调用和输入增长 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(sitePath("./evaluation/#practice"));
    const entry = page.getByRole("link", { name: /继续练习.*可观测性与运行分析/u });
    await expect(entry).toHaveAttribute("href", route);
    await entry.click();
    await expect(page).toHaveURL(route);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("63 秒");
    const before = await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const writes: string[] = [];
    page.on("request", request => { if (!["GET", "HEAD"].includes(request.method()) || request.postData()) writes.push(request.method()); });
    await page.getByRole("link", { name: "核对时间线" }).click();
    await expect(page).toHaveURL(route + "#timing");
    const timing = page.getByRole("region", { name: "哪些时间算了两次？" });
    const original = timing.getByRole("button", { name: "逐段累计" });
    const merged = timing.getByRole("button", { name: "合并去重" });
    await expect(original).toHaveAttribute("aria-pressed", "true");
    await expect(timing.getByRole("status")).toContainText("63,134");
    await merged.focus();
    await page.keyboard.press("Space");
    await expect(merged).toBeFocused();
    await expect(merged).toHaveAttribute("aria-pressed", "true");
    await expect(timing.getByRole("status")).toContainText("41,018");
    await expect(timing.getByRole("status")).toContainText("59 毫秒");
    await expect(timing).toContainText("22,116");
    await original.click();
    await expect(timing.getByRole("status")).toContainText("63,134");
    await timing.getByText("并行委派", { exact: true }).click();
    await expect(timing.locator('a[href$="?step=21"]')).toHaveAttribute("href", replay(21));
    await expect(timing.locator('a[href$="?step=22"]')).toBeVisible();
    const approval = timing.getByText("写入审批", { exact: true });
    await approval.focus();
    await page.keyboard.press("Enter");
    await expect(timing.locator('a[href$="?step=77"]')).toBeVisible();
    await expect(timing).toContainText("3,419");
    await expect(timing).toContainText("3,211");
    const tools = page.locator("#tools");
    await expect(tools.locator('a[href$="?step=12"]')).toBeVisible();
    await tools.getByRole("button", { name: /docs\/guide.md/u }).click();
    await expect(tools.getByRole("status")).toContainText("86");
    await expect(tools.locator('a[href$="?step=92"]')).toHaveAttribute("href", replay(92));
    await tools.getByRole("button", { name: /check_links/u }).click();
    await expect(tools.getByRole("status")).toContainText("两条");
    await expect(tools.getByRole("status")).toContainText("0/2");
    await expect(tools.getByRole("status")).toContainText("2/2");
    await expect(tools.locator('a[href$="?step=61"]')).toBeVisible();
    await expect(tools.locator('a[href$="?step=97"]')).toHaveAttribute("href", replay(97));
    const context = page.locator("#context");
    await expect(context.getByRole("status")).toContainText("2,034");
    await context.getByRole("button", { name: "只看主任务" }).click();
    await expect(context.getByRole("status")).toContainText("1,671");
    await expect(context.locator('a[href$="?step=10"]')).toBeVisible();
    await expect(context.locator('a[href$="?step=58"]')).toHaveAttribute("href", replay(58));
    await expect(context).toContainText("4、8、12、14、16");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])).toEqual(before);
    expect(writes).toEqual([]);
    await context.locator('a[href$="?step=58"]').click();
    await expect(page.getByTestId("step-position")).toHaveText("58 / 108");
    await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-4-snapshot");
    await page.goBack();
    await expect(page).toHaveURL(route + "#timing");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("63 秒");
    await page.getByRole("link", { name: "回到评测与回归" }).click();
    await expect(page).toHaveURL(sitePath("./evaluation/"));
  });
}

test("运行分析 · 时间刻度与委派说明不拆行，最小屏也不遮挡", async ({ page }) => {
  await page.goto(route);
  for (const width of [320, 390, 800, 801, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await page.evaluate(() => document.fonts.ready);
    const labels = page.locator(".obs-axis > div span, .obs-fork figcaption span");
    await expect(labels).toHaveCount(7);
    const broken = await labels.evaluateAll(nodes => nodes.filter(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const bounds = node.getBoundingClientRect();
      return range.getBoundingClientRect().height > 23 || bounds.left < 0 || bounds.right > innerWidth;
    }).map(node => node.textContent));
    expect.soft(broken, width + "px").toEqual([]);
  }
});

test("运行分析 · 关闭脚本仍可查阅时间证据、回放和两份下载", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "", javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.getByText(/运行分析的切换操作需要 JavaScript/u)).toBeVisible();
    await expect(page.getByText("写入审批", { exact: true })).toBeVisible();
    await page.getByText("写入审批", { exact: true }).click();
    await expect(page.locator('a[href$="?step=76"]')).toHaveAttribute("href", replay(76));
    await expect(page.locator("#practice")).toContainText("3/12");
    for (const kind of ["Starter", "Reference"]) {
      const name = "Harness-Observability-" + kind + ".zip";
      const link = page.locator('a[download][href$="' + name + '"]');
      if (kind === "Reference") {
        await expect(link).toBeHidden();
        await page.locator("#practice summary").click();
      }
      await expect(link).toHaveAttribute("href", sitePath("./downloads/" + name));
      const download = page.waitForEvent("download");
      await link.click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(name);
      expect((await readFile(await file.path())).equals(await readFile("apps/web/public/downloads/" + name))).toBe(true);
    }
  } finally {
    await context.close();
  }
});
