import { sitePath } from "../helpers/site-path.js";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { parseCurriculum } from "@harness/contracts";

test("第一课的目录、历史源码和行级讲解可交叉检查", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.goto(sitePath("./learn/minimal-loop/"));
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
  await page.goto(sitePath("./learn/minimal-loop/"));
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
  await page.goto(sitePath("./learn/minimal-loop/"));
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


const readerManifestInput: unknown = JSON.parse(readFileSync("content/curriculum.json", "utf8"));
const readerManifest = parseCurriculum(readerManifestInput);
const readerLessons = [...readerManifest.lessons].sort((a, b) => a.order - b.order);
const readerTraces = readerLessons.flatMap(lesson => lesson.traceIds.map(id => ({ id, lesson })));
const readerScope = process.env.HARNESS_E2E_READER_SCOPE;
if (readerScope !== undefined && readerScope !== "candidate" && readerScope !== "integration") {
  throw new Error("HARNESS_E2E_READER_SCOPE 必须是 candidate 或 integration");
}
const sourceHasEditorial = existsSync("apps/web/app/about/page.tsx") || existsSync("apps/web/app/glossary/page.tsx") ||
  existsSync("apps/web/app/cases/[caseId]/page.tsx");
const expectsEditorial = readerScope === "integration" || (readerScope === undefined && sourceHasEditorial);
const expectsOverview = readerScope === "integration" ||
  (readerScope === undefined && existsSync("apps/web/components/SystemOverview.tsx"));
const extraReaderPages = expectsEditorial ? [
  { route: "cases/hello-workspace/", title: "写出第一个问候文件" },
  { route: "cases/repo-review/", title: "修复仓库里的文档链接" },
  { route: "glossary/", title: "术语表" },
  { route: "about/", title: "关于 Harness Academy" },
] : [];

function readerBase(baseURL: string | undefined): URL {
  if (!baseURL) throw new Error("缺少预览站点地址");
  return new URL(sitePath("./"), baseURL);
}

function readerHref(base: URL, relative: string) {
  const target = new URL(relative, base);
  return target.pathname + target.hash;
}

async function openReaderPage(page: Page, base: URL, route: string, title: string | RegExp) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const res = await page.goto(new URL(route, base).href);
  expect(res?.status(), route).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}

async function readerFitsBothWidths(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("学习路径从课程清单逐页验证标题、邻课、回放和双宽度布局", async ({ page, baseURL }) => {
  test.setTimeout(100_000);
  const base = readerBase(baseURL);
  if (readerScope) {
    const count = 1 + 2 * readerLessons.length + readerTraces.length + extraReaderPages.length;
    expect(count).toBe(readerScope === "integration" ? 31 : 27);
  }
  await openReaderPage(page, base, "./", /运行过程/u);
  await expect(page.getByRole("banner").getByText("六课已开放", { exact: true })).toBeVisible();
  const primary = page.getByRole("link", { name: "开始第一课" });
  const replay = page.getByRole("link", { name: "先看一次运行" });
  await expect(primary).toHaveAttribute("href", readerHref(base, "learn/minimal-loop/"));
  await expect(replay).toHaveAttribute("href", readerHref(base, "playground/lesson-01-scripted/"));
  const directory = page.locator("#curriculum");
  await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(readerLessons.length);
  for (const lesson of readerLessons) {
    await expect(directory.getByRole("link", { name: lesson.title, exact: true }))
      .toHaveAttribute("href", readerHref(base, "learn/" + lesson.slug + "/"));
  }
  if (expectsOverview) {
    const overview = page.getByRole("region", { name: "系统总览" });
    await expect(overview).toBeVisible();
    expect(await overview.evaluate(element => {
      const directory = document.getElementById("curriculum");
      return directory !== null && (element.compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    })).toBe(true);
  }
  if (expectsEditorial) {
    const cases = page.getByRole("region", { name: "案例导读" });
    await expect(cases.getByRole("heading", { level: 3 })).toHaveCount(2);
    expect(await cases.evaluate(element => {
      const directory = document.getElementById("curriculum");
      return directory !== null && (directory.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    })).toBe(true);
  }
  await readerFitsBothWidths(page);
  for (const [index, lesson] of readerLessons.entries()) {
    await test.step(lesson.slug, async () => {
      await openReaderPage(page, base, "learn/" + lesson.slug + "/", lesson.title);
      const firstTrace = lesson.traceIds[0];
      if (!firstTrace) throw new Error("课程没有登记回放：" + lesson.id);
      await expect(page.getByRole("link", { name: "查看运行回放", exact: true }))
        .toHaveAttribute("href", readerHref(base, "playground/" + firstTrace + "/"));
      await expect(page.getByRole("link", { name: "查看本课 Diff", exact: true }))
        .toHaveAttribute("href", readerHref(base, "diff/" + lesson.id + "/"));
      const neighbors = page.getByRole("navigation", { name: "继续学习" });
      const previous = readerLessons[index - 1];
      const next = readerLessons[index + 1];
      if (previous) {
        await expect(neighbors.getByRole("link", { name: /上一课/u }))
          .toHaveAttribute("href", readerHref(base, "learn/" + previous.slug + "/"));
      } else await expect(neighbors.getByRole("link", { name: /上一课/u })).toHaveCount(0);
      if (next) {
        await expect(neighbors.getByRole("link", { name: /下一课/u }))
          .toHaveAttribute("href", readerHref(base, "learn/" + next.slug + "/"));
      } else await expect(neighbors.getByRole("link", { name: /返回学习路径/u })).toHaveAttribute("href", readerHref(base, "./#curriculum"));
      await readerFitsBothWidths(page);
      if (!next) {
        expect((await page.reload())?.status()).toBe(200);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(lesson.title);
      }
    });
  }
});

test("所有已登记 Diff 与回放深层路径加载真实内容并指回关联课", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const base = readerBase(baseURL);
  for (const lesson of readerLessons) {
    await test.step("Diff " + lesson.id, async () => {
      await openReaderPage(page, base, "diff/" + lesson.id + "/", lesson.title + "：代码变化");
      await expect(page.locator(".diff-content")).toContainText("diff --git");
      await expect(page.getByRole("main").getByRole("link", { name: /返回/u }).first()).toHaveAttribute("href", readerHref(base, "learn/" + lesson.slug + "/"));
      await readerFitsBothWidths(page);
      if (lesson.order === 1) {
        expect((await page.reload())?.status()).toBe(200);
        await expect(page.locator(".diff-content")).toContainText("diff --git");
      }
    });
  }
  for (const { id, lesson } of readerTraces) {
    await test.step("回放 " + id, async () => {
      await openReaderPage(page, base, "playground/" + id + "/", lesson.title + "，展开来看。");
      await expect(page.getByTestId("step-position")).toHaveText(/^1 \/ [1-9]\d*$/u);
      await expect(page.getByRole("main").getByRole("link", { name: /返回/u }).first()).toHaveAttribute("href", readerHref(base, "learn/" + lesson.slug + "/"));
      await readerFitsBothWidths(page);
      if (id === readerTraces.at(-1)?.id) {
        expect((await page.reload())?.status()).toBe(200);
        await expect(page.getByTestId("step-position")).toHaveText(/^1 \/ [1-9]\d*$/u);
      }
    });
  }
});

test("读者范围内的补充页可刷新，未知路由有可操作的回首页入口", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const base = readerBase(baseURL);
  for (const { route, title } of extraReaderPages) {
    await test.step(route, async () => {
      await openReaderPage(page, base, route, title);
      const supplement = page.getByRole("navigation", { name: "补充阅读" });
      await expect(supplement.getByRole("link", { name: "术语表" })).toHaveAttribute("href", readerHref(base, "glossary/"));
      await expect(supplement.getByRole("link", { name: "关于" })).toHaveAttribute("href", readerHref(base, "about/"));
      await readerFitsBothWidths(page);
      expect((await page.reload())?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    });
  }

  const missing = new URL("unknown-reader-route/", base);
  expect((await page.goto(missing.href))?.status()).toBe(404);
  const back = page.getByRole("link", { name: /返回学习路径/u });
  await expect(back).toHaveAttribute("href", readerHref(base, "./"));
  await back.focus();
  await expect(back).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(base.href);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("运行过程");
});
