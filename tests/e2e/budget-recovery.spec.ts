import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const path = (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/resource-budget/";

for (const width of [1440, 390]) {
  test("预算恢复 · " + width + "px，先判断、再比较证据并核对模拟批准", async ({page}) => {
    await page.setViewportSize({width, height: 900});
    await page.goto(path + "#recovery");
    const lesson=page.getByRole("region", {name:"预算拦下来之后，下一班能接着做吗？"});
    await expect(lesson.getByRole("heading", {name:"预算拦下来之后，下一班能接着做吗？"})).toBeVisible();
    const wait=lesson.getByRole("button", {name:/5 ms.*等待回执/u});
    const settled=lesson.getByRole("button", {name:/10 ms.*收齐回执/u});
    const wrong=lesson.getByRole("button", {name:"指南页已经发出"});
    const right=lesson.getByRole("button", {name:"核实介绍页，指南页仍待启动"});
    await expect(lesson.getByText("已核实成果", {exact:true})).toHaveCount(0);
    await wrong.focus(); await page.keyboard.press("Enter");
    await expect(lesson.getByText(/指南页在发出前就被拦下/u)).toBeVisible();
    await right.click();
    await expect(right).toHaveAttribute("aria-pressed", "true");
    await expect(wait).toHaveAttribute("aria-pressed", "true");
    await expect(lesson.getByText("OPEN_USAGE", {exact:true})).toBeVisible();
    await expect(lesson.getByRole("button", {name:"模拟批准指南页"})).toBeDisabled();
    await settled.click();
    await expect(lesson.getByText("已核实成果", {exact:true})).toBeVisible();
    await expect(lesson.getByText("APPROVAL", {exact:true})).toBeVisible();
    await lesson.getByRole("button", {name:"模拟批准指南页"}).click();
    await expect(lesson.getByText("允许另行启动，指南页尚未发出。", {exact:true})).toBeVisible();
    await wait.click(); await settled.click();
    await expect(lesson.getByText("APPROVAL", {exact:true})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.reload();
    await expect(wrong).toHaveAttribute("aria-pressed", "false");
    await expect(lesson.getByText("已核实成果", {exact:true})).toHaveCount(0);
  });
}

test("预算恢复 · 禁用 JavaScript 仍可下载原样的两个独立练习包", async ({ browser, baseURL }) => {
  const context=await browser.newContext({javaScriptEnabled: false, baseURL: baseURL ?? ""});
  try {
    const page=await context.newPage();
    await page.goto(path+"#recovery");
    const scope=page.locator("#recovery");
    await scope.getByText("查看恢复参考解", {exact:true}).click();
    for (const [label, kind] of [["下载恢复起始包","Starter"],["下载恢复参考解","Reference"]]) {
      if (!label || !kind) throw new Error("测试下载项不完整");
      const [download]=await Promise.all([page.waitForEvent("download"),scope.getByRole("link", {name:label}).click()]);
      const filename="Harness-Budget-Recovery-"+kind+".zip";
      expect(download.suggestedFilename()).toBe(filename);
      const downloaded=await download.path();
      const digest=(raw:Buffer)=>createHash("sha256").update(raw).digest("hex");
      expect(digest(await readFile(downloaded))).toBe(digest(await readFile("apps/web/public/downloads/"+filename)));
    }
  } finally { await context.close(); }
});
