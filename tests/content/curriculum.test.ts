import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import type { Curriculum, Lesson, PublicTrace } from "@harness/contracts";
import { checkContent } from "../../scripts/check-content.js";
import { makeTrace } from "../helpers/trace.js";

const article = ["# 测试课程", "## 本课目标\n理解循环。", "## 新增机制\n读取后继续回答。", "## 最小机制\n消息经宿主循环处理。",
  "## 源码定位\n开发预览。", "## 运行回放\n[查看回放](/playground/lesson-01-scripted/)",
  "## 本地复现\n`npm run cli -- run --lesson lesson-01 --workspace ./examples/hello-workspace --model scripted`",
  "## 失败与边界\n不执行生成程序。", "## 练习\n限制调用次数。", "## 答案要点\n检查循环上限。"].join("\n\n");
const filename = "content/lessons/01.mdx";
async function json(root: string, relative: string, value: unknown) {
  await mkdir(path.dirname(path.join(root, relative)), { recursive: true });
  await writeFile(path.join(root, relative), JSON.stringify(value));
}
async function fixture() {
  await mkdir(".verification", { recursive: true });
  const root = await mkdtemp(path.resolve(".verification/content-test-"));
  const trace = makeTrace({ id: "lesson-01-scripted", lessonId: "lesson-01" });
  const curriculum: Curriculum = { version: "1", cases: [], lessons: [{ id: "lesson-01", slug: "minimal-loop", title: "测试课程", description: "理解循环", order: 1, prerequisites: [], articlePath: filename,
    codeRef: { kind: "draft", files: [] }, traceIds: [trace.id], diffPath: "academy/diffs/lesson-01.diff" }] };
  await json(root, "content/curriculum.json", curriculum);
  await json(root, `apps/web/public/academy/traces/${trace.id}.json`, trace);
  await mkdir(path.join(root, "content/lessons"), { recursive: true });
  await writeFile(path.join(root, filename), article);
  await mkdir(path.join(root, "apps/web/public/academy/diffs"), { recursive: true });
  await writeFile(path.join(root, "apps/web/public/academy/diffs/lesson-01.diff"), "开发预览，尚未固定版本");
  return { root, trace, curriculum };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
async function pinCourse(f: Fixture, lesson: Lesson) {
  const text = "export const example = 1;\n";
  const file = { path: "packages/core/src/loop.ts", text, sha256: createHash("sha256").update(text).digest("hex") };
  const source = { kind: "pinned", tag: `course-v1-${String(lesson.order).padStart(2, "0")}`, commit: String(lesson.order).repeat(40), files: [{ path: file.path, sha256: file.sha256 }] } satisfies PublicTrace["source"];
  lesson.codeRef = source;
  const diff = "diff --git a/packages/core/src/loop.ts b/packages/core/src/loop.ts\n+export const example = 1;\n";
  await json(f.root, `apps/web/public/academy/courses/${lesson.id}.json`, { lessonId: lesson.id, source, files: [file], anchors: { entry: { path: file.path, startLine: 1, endLine: 1 } }, diff });
  await writeFile(path.join(f.root, "apps/web/public", lesson.diffPath), diff);
  return source;
}
async function releaseFixture() {
  const f = await fixture();
  f.curriculum.lessons = [];
  for (let order = 1; order <= 6; order++) {
    const id = `lesson-${String(order).padStart(2, "0")}`;
    const lesson: Lesson = { id, slug: `chapter-${order}`, title: `测试课程 ${order}`, description: "完整合成测试夹具，不代表录制", order, prerequisites: [], articlePath: `content/lessons/${order}.mdx`,
      codeRef: { kind: "draft", files: [] }, traceIds: [`${id}-scripted`], diffPath: `academy/diffs/${id}.diff` };
    const source = await pinCourse(f, lesson);
    f.curriculum.lessons.push(lesson);
    await writeFile(path.join(f.root, lesson.articlePath), article.replaceAll("lesson-01", id));
    await json(f.root, `apps/web/public/academy/traces/${id}-scripted.json`, makeTrace({ id: `${id}-scripted`, lessonId: id, source }));
  }
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  for (const id of ["hello-workspace", "repo-review"]) {
    const entry = { id, title: id, description: "合成案例测试", lessonId: lesson.id, scriptedTraceId: `${id}-scripted`, liveTraceId: `${id}-live` };
    f.curriculum.cases.push(entry);
    for (const mode of ["scripted", "live"]) {
      const trace = makeTrace({ id: `${id}-${mode}`, lessonId: lesson.id, source: lesson.codeRef });
      if (mode === "live") trace.capture.mode = "live";
      await json(f.root, `apps/web/public/academy/traces/${trace.id}.json`, trace);
    }
  }
  await json(f.root, "content/curriculum.json", f.curriculum);
  return f;
}

it("单课草稿可继续开发，发布必须具备六课和两个案例", async () => {
  const f = await fixture();
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  const release = await checkContent(f.root, "release");
  expect(release.errors).toContain("发布需要六篇完整课程");
  expect(release.errors).toContain("发布需要两个完整案例");
// Windows 首次创建真实文件夹具可能受文件扫描影响，只为此冷启动用例保留有界时间。
}, 20_000);

it("完整的六课与独立双模式案例夹具可通过发布内容检查", async () => {
  const f = await releaseFixture();
  expect((await checkContent(f.root, "release")).errors).toEqual([]);
});

it.each(["content/lessons/01.mdx", "apps/web/public/academy/traces/lesson-01-scripted.json", "apps/web/public/academy/diffs/lesson-01.diff"])("草稿也拒绝无法读取的已登记资源：%s", async relative => {
  const f = await fixture();
  // 覆盖为损坏或空内容，不删除测试材料。
  await writeFile(path.join(f.root, relative), "");
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain(relative);
});

it("损坏课程清单返回可读错误而不抛出解析异常", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, "content/curriculum.json"), "<html>broken</html>");
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toMatch(/课程清单.*JSON|课程清单.*校验/u);
});

it("回放的课程归属必须与登记课程相符", async () => {
  const f = await fixture();
  f.trace.lessonId = "lesson-02";
  await json(f.root, `apps/web/public/academy/traces/${f.trace.id}.json`, f.trace);
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("回放课程不匹配");
});

it("检查真实站内路由与片段，同时忽略代码围栏中的演示链接", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n[目标](#本课目标)\n\n\x60\x60\x60md\n[示例](/not-a-route/)\n\x60\x60\x60\n`);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  await writeFile(path.join(f.root, filename), `${article}\n\n[坏路由](/learn/missing/)\n[坏片段](#missing)\n`);
  const errors = (await checkContent(f.root, "draft")).errors.join("\n");
  expect(errors).toContain("/learn/missing/");
  expect(errors).toContain("#missing");
});

it("拒绝不安全协议和越界文件引用，不请求外部网站", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n[外部](https://example.com/docs)\n[危险](javascript:alert)\n[越界](../../../outside.md)\n`);
  const errors = (await checkContent(f.root, "draft")).errors.join("\n");
  expect(errors).toContain("javascript:alert");
  expect(errors).toContain("../../../outside.md");
  expect(errors).not.toContain("example.com");
});

it("片段不能截断额外井号或指向代码围栏中的伪锚点", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n[坏片段](#本课目标#missing)\n[伪锚点](#example-only)\n\n\x60\x60\x60html\n<h2 id="example-only">示例</h2>\n\x60\x60\x60\n`);
  const errors = (await checkContent(f.root, "draft")).errors.join("\n");
  expect(errors).toContain("#本课目标#missing");
  expect(errors).toContain("#example-only");
});

it("已固定课程必须能读到匹配的课程包与源码哈希", async () => {
  const f = await fixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await pinCourse(f, lesson);
  await json(f.root, "content/curriculum.json", f.curriculum);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  const relative = "apps/web/public/academy/courses/lesson-01.json";
  const text = await readFile(path.join(f.root, relative), "utf8");
  await writeFile(path.join(f.root, relative), text.replace("export const example = 1;", "export const example = 2;"));
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("源码哈希不匹配");
});

it("受控源码和回放组件引用也必须可定位", async () => {
  const f = await fixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await pinCourse(f, lesson);
  await json(f.root, "content/curriculum.json", f.curriculum);
  await writeFile(path.join(f.root, filename), `${article}\n<CodeExcerpt lessonId="lesson-01" anchorId="missing" />\n<TraceLink traceId="missing-trace">查看</TraceLink>\n`);
  const errors = (await checkContent(f.root, "draft")).errors.join("\n");
  expect(errors).toContain("missing");
  expect(errors).toContain("missing-trace");
});

it("发布拒绝缺少练习或本地运行方法的已登记文章", async () => {
  const f = await releaseFixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await writeFile(path.join(f.root, lesson.articlePath), article.replace("## 练习\n限制调用次数。", "").replace("npm run cli", "运行工具"));
  const errors = (await checkContent(f.root, "release")).errors.join("\n");
  expect(errors).toContain("练习");
  expect(errors).toContain("运行指令");
});

it("轨迹总量够十份也不能把 scripted 冒充案例 live", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases[0];
  const lesson = f.curriculum.lessons[0];
  if (!entry?.liveTraceId || !lesson) throw new Error("夹具缺少案例");
  await json(f.root, `apps/web/public/academy/traces/${entry.liveTraceId}.json`, makeTrace({ id: entry.liveTraceId, lessonId: lesson.id, source: lesson.codeRef }));
  expect((await checkContent(f.root, "release")).errors.join("\n")).toContain("live 录制类型不符");
});
