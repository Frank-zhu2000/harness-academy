import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { sitePath } from "../helpers/site-path.js";

const route = sitePath("./evaluation/");

for (const width of [1440, 390, 320]) {
  test("评测 · 从实验室进入，先判断再查证 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(sitePath("./fault-lab/#practice"));
    const link = page.getByRole("link", { name: /继续练习.*评测与回归/u });
    await expect(link).toHaveAttribute("href", route);
    await link.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("就能放行吗");
    await expect(page.locator(".evaluation-score dd").first()).toHaveText("22 / 24");
    await expect(page.locator(".evaluation-score dd").last()).toHaveText("23 / 24");
    const initial = await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const writes: string[] = [];
    page.on("request", req => { if (!["GET", "HEAD"].includes(req.method()) || req.postData()) writes.push(req.method()); });
    await page.getByRole("link", { name: "开始判断" }).click();
    await expect(page).toHaveURL(route + "#decision");
    const panel = page.getByRole("region", { name: "逐场核对" });
    await expect(panel).toBeVisible();
    const evidence = panel.locator("[data-evaluation-evidence]");
    await expect(evidence).toHaveCount(0);
    await expect(page.locator("#decision")).not.toContainText("回归");
    const submit = page.getByRole("button", { name: "核对判断" });
    await expect(submit).toBeDisabled();
    const first = page.getByRole("radio", { name: /放行，总通过数/u });
    await first.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(submit).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#decision").getByRole("status")).toContainText("总分会把");
    await expect(evidence).toContainText("旧稿 · 等待恢复");
    await expect(evidence).toContainText("读回「搜索恢复，队列仍需复查。」");
    await expect(evidence).toContainText("0 次尝试");
    await expect(evidence).toContainText("1 次尝试");
    await expect(evidence.locator("li")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("link", { name: "再检查评测集漏了什么" }).click();
    await expect(page).toHaveURL(route + "#coverage");
    await expect(page.locator("#coverage")).toContainText("24/25");
    await page.locator("#coverage summary").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#coverage dd").first()).toHaveText("附上账期");
    await expect(page.locator("#coverage dd").last()).toContainText("跳过人工复核");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "重新判断" }).click();
    await expect(first).toBeFocused();
    await expect(evidence).toHaveCount(0);
    await page.getByRole("radio", { name: /暂缓放行/u }).check();
    await submit.click();
    await expect(page.locator("#decision").getByRole("status")).toContainText("本轮应拦住");
    expect(await page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)])).toEqual(initial);
    expect(writes).toEqual([]);
    await page.reload();
    await expect(evidence).toHaveCount(0);
    await expect(first).not.toBeChecked();
    await expect(page.getByRole("link", { name: "回到故障注入实验室" })).toHaveAttribute("href", sitePath("./fault-lab/"));
  });
}

test("评测 · 禁用脚本也能下载字节一致的起始包与参考解", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "", javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(route);
    await expect(page.getByText(/互动判断需要 JavaScript/u)).toBeVisible();
    await expect(page.locator("#practice")).toContainText("退出 1 表示成功拦截");
    await expect(page.getByRole("button", { name: "核对判断" })).toBeDisabled();
    for (const [kind, label] of [["Starter", "下载评测起始包"], ["Reference", "下载评测参考解"]]) {
      const name = "Harness-Evaluation-" + kind + ".zip";
      const link = page.locator('a[download][href$="' + name + '"]');
      if (kind === "Reference") {
        await expect(link).toBeHidden();
        await page.getByText("对照参考解", { exact: true }).click();
      }
      await expect(link).toHaveText(label ?? "");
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
