import { sitePath } from "../helpers/site-path.js";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseCurriculum, parseTrace } from "@harness/contracts";

function json(path: string): unknown { return JSON.parse(readFileSync(path, "utf8")); }
const { lessons } = parseCurriculum(json("content/curriculum.json"));
const sectionIds = ["goals", "changes", "loop", "source", "context", "practice", "limits", "exercise", "answers"];

for (const lesson of lessons.filter(item => item.order > 1)) {
  const traceId = lesson.traceIds[0];
  if (!traceId) throw new Error("缺少课程短演示");
  const trace = parseTrace(json(`apps/web/public/academy/traces/${traceId}.json`));
  test(`${lesson.title}的源码、讲解、练习、分支与上下课导航`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
    await page.goto(sitePath(`./learn/${lesson.slug}/`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(lesson.title);
    const article = page.locator("article");
    expect(await article.locator("h2[id]").evaluateAll(items => items.map(el => el.id))).toEqual(sectionIds);
    const prefix = new URL(page.url()).pathname.split("/learn/")[0];
    const nav = page.getByRole("navigation", { name: "本课目录" });
    await expect(nav.getByRole("link")).toHaveCount(sectionIds.length);
    const neighbors = lessons.filter(entry => Math.abs(entry.order - lesson.order) === 1);
    for (const neighbor of neighbors) {
      await expect(article.getByRole("link", { name: new RegExp((neighbor.order < lesson.order ? "上一课" : "下一课") + ".*" + neighbor.title) }))
        .toHaveAttribute("href", `${prefix}/learn/${neighbor.slug}/`);
    }
    for (const id of lesson.traceIds) {
      await expect(article.locator(`a[href="${prefix}/playground/${id}/"]`)).toHaveCount(1);
    }
    const readings = article.locator("figure.reading");
    expect(await readings.count()).toBeGreaterThanOrEqual(3);
    await readings.first().locator("summary").click();
    await expect(readings.first().locator("dd").first()).toBeVisible();
    const quiz = article.locator("fieldset.prediction");
    await expect(quiz).toHaveCount(2);
    for (const item of await quiz.all()) {
      await item.getByRole("button").first().click();
      await expect(item.getByRole("status")).toContainText(/答对了|再想一想/u);
    }
    const steps = article.locator(".guided-steps a");
    expect(await steps.evaluateAll(items => items.map(link => link.getAttribute("href"))))
      .toEqual(trace.events.map((_, i) => `${prefix}/playground/${traceId}/?step=${i + 1}`));
    await article.locator(".step-group summary").first().click();
    await expect(steps.first()).toBeVisible();
    await expect(steps.first()).toContainText("01");
    const flow = article.locator(".loop-study");
    await expect(flow.getByRole("button")).toHaveCount(5);
    await flow.getByRole("button").last().click();
    const note = await flow.locator(".loop-observation p").innerText();
    await flow.getByRole("link").click();
    await expect(page.getByTestId("author-note")).toContainText(note);
    await expect(page).toHaveURL(url => url.pathname.endsWith(`/playground/${traceId}/`));
    await page.reload();
    await expect(page.getByTestId("author-note")).toContainText(note);
    expect(errors).toEqual([]);
  });

  test(`${lesson.title}在 390px 下可操作目录、完整源码和两种实验手册`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(sitePath(`./learn/${lesson.slug}/`));
    await page.getByText("展开本课目录", { exact: true }).click();
    await page.getByRole("link", { name: /固定版本源码/ }).click();
    await expect(page).toHaveURL(url => url.hash === "#source");
    await page.getByRole("button", { name: "查看文件全文" }).first().click();
    await page.locator("article .step-group summary").last().click();
    await expect(page.locator(".guided-steps a").last()).toBeVisible();
    for (const system of ["Windows PowerShell", "macOS / Linux"]) {
      const lab = page.locator("details.lab").filter({ hasText: system });
      await lab.locator("summary").click();
      await expect(lab).toContainText(`course-v1-0${lesson.order}`);
      await expect(lab).toContainText("--model scripted");
    }
    await page.getByText("查看练习答案", { exact: true }).click();
    await expect(page.locator("details[open]").filter({ hasText: "查看练习答案" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("第二课从配对题进入下一次请求，核对目录调用和工具结果", async ({ page }) => {
  await page.goto(sitePath("./learn/tools-events/"));
  const pair = page.getByTestId("exercise-pair");
  await pair.getByRole("button", { name: /list-root/u }).click();
  await expect(pair.getByRole("status")).toContainText("答对了");
  await pair.getByRole("link").click();
  await expect(page).toHaveURL(url => url.pathname.endsWith("/playground/lesson-02-scripted/") && url.searchParams.get("step") === "8");
  await expect(page.getByTestId("snapshot-id")).toHaveText("main-request-2-snapshot");
  const messages = page.locator(".context-message");
  const assistant = messages.filter({ has: page.getByText("模型", { exact: true }) });
  await assistant.locator("summary").click();
  const call = assistant.locator("pre").filter({ hasText: "list-root" });
  await expect(call).toBeVisible();
  await expect(call).toContainText("list_dir");
  const result = messages.filter({ has: page.getByText("list-root", { exact: true }) });
  await expect(result.locator("pre")).toHaveText("file request.md");
});
