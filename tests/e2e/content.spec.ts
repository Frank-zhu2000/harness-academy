import { expect, test } from "@playwright/test";

test("第一课的目录、历史源码和行级讲解可交叉检查", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.goto("./learn/minimal-loop/");
  const icon = await page.locator('link[rel="icon"]').first().getAttribute("href");
  if (!icon) throw new Error("缺少站点图标路径");
  const expected = new URL("../../academy.svg", page.url());
  expect(new URL(icon, page.url()).href).toBe(expected.href);
  const response = await page.request.get(expected.href);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/svg+xml");
  const toc = page.getByRole("navigation", { name: "本课目录" });
  await expect(toc.getByRole("link")).toHaveCount(9);
  const ids = await toc.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(ids).toEqual(await page.locator("article h2[id]").evaluateAll(nodes => nodes.map(node => "#" + node.id)));
  await toc.getByRole("link", { name: /固定版本源码/ }).click();
  const sample = page.getByTestId("excerpt-tool-execute");
  await expect(sample).toContainText("course-v1-01");
  await expect(sample.locator('[data-line-number="78"]')).toContainText("toolCallId: call.id");
  await sample.getByText("逐行讲解", { exact: false }).click();
  await expect(sample.getByText(/把结果交回/)).toBeVisible();
  await sample.getByRole("button", { name: "查看文件全文" }).click();
  await expect(sample.locator('[data-line-number="1"]')).toContainText("import");
  await sample.getByRole("button", { name: "只看选段" }).click();
  await expect(sample.locator('[data-line-number="1"]')).toHaveCount(0);
  await expect(page.locator("article h3")).not.toHaveCount(0);
  await page.getByRole("link", { name: /下一课.*工具与事件/ }).click();
  await expect(page.getByRole("heading", { name: "工具与事件", level: 1 })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("先判断再看证据，第五步和第六步对应不同的真实快照", async ({ page }) => {
  await page.goto("./learn/minimal-loop/");
  const question = page.getByTestId("exercise-owner");
  await question.getByRole("button", { name: /模型直接/ }).click();
  await expect(question.getByRole("status")).toContainText("再想一想");
  await question.getByRole("button", { name: /宿主/ }).click();
  await expect(question.getByRole("status")).toContainText("答对了");
  const flow = page.getByRole("group", { name: "两次请求之间" });
  await flow.getByRole("button", { name: /提出调用/ }).click();
  await expect(flow).toContainText("还没有打开文件");
  await expect(flow.getByRole("link")).toHaveAttribute("href", /\/playground\/lesson-01-scripted\/\?step=3$/u);
  await flow.getByRole("button", { name: /工具结果/ }).click();
  await expect(flow).toContainText("2 条消息");
  await flow.getByRole("button", { name: /再次请求/ }).click();
  await expect(flow).toContainText("4 条消息");
  const snapshot = page.getByTestId("exercise-snapshot");
  await snapshot.getByRole("button", { name: /第 5 步/ }).click();
  await expect(snapshot.getByRole("status")).toContainText("再想一想");
  await snapshot.getByRole("button", { name: /第 6 步/ }).click();
  await expect(snapshot.getByRole("status")).toContainText("答对了");
  const steps = page.getByRole("list", { name: "八步运行记录" });
  await expect(steps.getByRole("link")).toHaveCount(8);
  const prefix = new URL(page.url()).pathname.replace(/\/learn\/minimal-loop\/$/u, "");
  for (let n = 1; n <= 8; n++) {
    await expect(steps.getByRole("link").nth(n - 1)).toHaveAttribute("href", `${prefix}/playground/lesson-01-scripted/?step=${n}`);
  }
  await steps.getByRole("link", { name: /05.*工具结果/ }).click();
  await expect(page.getByTestId("step-position")).toHaveText("5 / 8");
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-1-snapshot");
  await expect(page.getByTestId("author-note")).toContainText("第一次请求");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
  await expect(page.getByTestId("author-note")).toContainText("read-request");
  await expect(page.locator(".context-panel")).toContainText("生成第一个问候文件");
  await expect(page).toHaveURL(url => url.searchParams.get("step") === "6");
  await page.reload();
  await expect(page.getByTestId("step-position")).toHaveText("6 / 8");
});

test("手机可读九节目录、实验和答案，展开源码不撑宽页面", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./learn/minimal-loop/");
  await page.getByText("展开本课目录", { exact: true }).click();
  await page.getByRole("link", { name: /固定版本源码/ }).click();
  await expect(page).toHaveURL(url => url.hash === "#source");
  await page.getByTestId("excerpt-read-file").getByRole("button", { name: "查看文件全文" }).click();
  for (const name of ["Windows PowerShell", "macOS / Linux"]) {
    const lab = page.locator("details").filter({ has: page.getByText(name, { exact: true }) });
    await lab.locator("summary").click();
    await expect(lab.locator("pre").first()).toContainText("course-v1-01");
    await expect(lab).toContainText("--model scripted");
  }
  const answer = page.getByText("查看练习答案", { exact: true });
  await answer.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/只运行一轮/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
