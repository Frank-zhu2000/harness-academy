import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { sitePath } from "../helpers/site-path.js";
import { faults } from "../../apps/web/lib/fault-questions.js";
import { samples, normal } from "../../apps/web/lib/fault-samples.js";

const route = sitePath("./fault-lab/");
for (const width of [1440, 390]) {
  test("从课程首页与交班任务进入实验室 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const entry of ["./#curriculum", "./handoff/"]) {
      await page.goto(sitePath(entry));
      const link = page.getByRole("link", { name: /故障注入实验室/u });
      await expect(link).toHaveAttribute("href", route);
      await link.click();
      await expect(page.locator("h1")).toContainText("故障注入实验室");
      await expect(page.locator("[data-fault-option]")).toHaveCount(3);
    }
  });
}

for (const q of faults) {
  test("故障实验 · " + q.label + " · 先判断、逐步查证、重试与复现", async ({ page }) => {
    await page.goto(route + "#" + q.id);
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    const choices = page.locator("[data-fault-option]");
    await expect(page.getByRole("heading", { name: q.title })).toBeVisible();
    await expect(page.locator("[data-fault-evidence]")).toHaveCount(0);
    const picked = q.choices.findIndex(c => !c.right);
    await choices.nth(picked).click();
    await expect(page.locator("[data-fault-feedback]")).toContainText(q.choices[picked]?.why ?? "missing");
    await expect(page.locator("[data-fault-feedback]")).toContainText("判断有误");
    await expect(page.getByRole("link", { name: q.lesson })).toHaveAttribute("href", sitePath("." + q.href));
    const sample = samples[q.id];
    for (const [label, trace] of [["注入故障", sample.broken], ["修复后", sample.fixed], ["正常运行", normal]] satisfies [string, typeof normal | typeof sample.broken | typeof sample.fixed][]) {
      const mode = page.getByRole("button", { name: label, exact: true });
      await mode.click();
      await expect(mode).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("[data-fault-summary]")).toContainText(trace.status);
      await expect(page.locator("[data-fault-summary]")).toContainText(trace.writes + " 次写入尝试");
      if (label !== "正常运行" && ["context", "memory"].includes(q.id)) {
        const current = page.locator(".fault-line");
        await expect(current).toContainText("约定 · " + trace.request.memory.join("、"));
        for (const msg of trace.request.messages) {
          await expect(current).toContainText([msg.role === "tool" ? "回执" : "调用", msg.id, msg.text].join(" · "));
        }
      }
      if (q.id === "timeout" && label !== "正常运行") {
        await expect(page.locator(".fault-line")).toContainText(label === "注入故障" ? "再次写入" : "先读回");
      }
      const log = page.locator("[data-fault-log]");
      await expect(log).toHaveText(trace.events);
      await expect(page.locator("[data-fault-file]")).toContainText(trace.file);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("button", { name: "第一步", exact: true }).click();
    await expect(page.locator("[data-fault-log][aria-current]")).toHaveText(normal.events[0] ?? "missing");
    await page.getByRole("button", { name: "下一步", exact: true }).click();
    await expect(page.locator("[data-fault-log][aria-current]")).toHaveText(normal.events[1] ?? "missing");
    await page.getByRole("button", { name: "上一步", exact: true }).click();
    await expect(page.getByRole("button", { name: "上一步", exact: true })).toBeDisabled();
    await expect(page.locator(".fault-reproduce pre")).toHaveText([
      "node lab-cli.ts " + q.key, "node lab-cli.ts " + q.probe, "node lab-cli.ts check " + q.id,
    ].join("\n"));
    await expect(page.locator("#practice pre")).toHaveText("node lab-cli.ts\nnode lab-cli.ts lost-ack\nnode lab-cli.ts check");
    await page.getByRole("button", { name: "重新判断" }).click();
    await expect(page.locator("[data-fault-evidence]")).toHaveCount(0);
    await choices.nth(q.choices.findIndex(c => c.right)).click();
    await expect(page.locator("[data-fault-feedback]")).toContainText("判断正确");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
    await page.reload();
    await expect(page.getByRole("heading", { name: q.title })).toBeVisible();
    await expect(page.locator("[data-fault-evidence]")).toHaveCount(0);
  });
}

test("窄屏换关、键盘回退和无效锚点不串题", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(route + "#unknown");
  await expect(page.getByRole("heading", { name: /写入超时/u })).toBeVisible();
  const choice = page.locator("[data-fault-option]").first();
  await choice.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-fault-evidence]")).toBeVisible();
  await page.getByRole("button", { name: /下一关/u }).click();
  await expect(page).toHaveURL(route + "#duplicate");
  await expect(page.locator("[data-fault-feedback]")).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: /写入超时/u })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("关闭脚本后能下载原始练习与参考实现", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL ?? "", javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(route);
    for (const kind of ["Starter", "Reference"]) {
      const name = "Fault-Lab-" + kind + ".zip";
      const link = page.locator('a[download][href$="' + name + '"]').first();
      if (kind === "Reference") {
        await expect(link).toBeHidden();
        await page.locator("#practice summary").filter({ hasText: "参考解" }).click();
      }
      await expect(link).toHaveAttribute("href", sitePath("./downloads/" + name));
      const pending = page.waitForEvent("download");
      await link.click();
      const download = await pending;
      expect(download.suggestedFilename()).toBe(name);
      expect((await readFile(await download.path())).equals(await readFile("apps/web/public/downloads/" + name))).toBe(true);
    }
  } finally {
    await context.close();
  }
});
