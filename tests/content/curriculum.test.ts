import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { parseCourseBundle, parseTrace } from "@harness/contracts";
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
// 第六课实战按真实事件评分。仅复制已公开的课程包、Diff 和三条相关录制到隔离夹具。
async function copyPracticum(root: string) {
  const directory = "apps/web/public/academy/";
  const bundle = directory + "courses/lesson-06.json";
  for (const file of [bundle, directory + "diffs/lesson-06.diff",
    ...["lesson-06-scripted", "repo-review-scripted", "repo-review-live"].map(id => directory + "traces/" + id + ".json")]) {
    await copyFile(file, path.join(root, file));
  }
  return parseCourseBundle(JSON.parse(await readFile(path.join(root, bundle), "utf8"))).source;
}
async function releaseFixture() {
  const f = await fixture();
  f.curriculum.lessons = [];
  for (let order = 1; order <= 6; order++) {
    const id = `lesson-${String(order).padStart(2, "0")}`;
    const lesson: Lesson = { id, slug: `chapter-${order}`, title: `测试课程 ${order}`, description: "隔离测试夹具，第六课使用已审阅的公开录制", order, prerequisites: [], articlePath: `content/lessons/${order}.mdx`,
      codeRef: { kind: "draft", files: [] }, traceIds: [`${id}-scripted`], diffPath: `academy/diffs/${id}.diff` };
    if (order === 6) {
      lesson.codeRef = await copyPracticum(f.root);
    } else {
      const source = await pinCourse(f, lesson);
      await json(f.root, `apps/web/public/academy/traces/${id}-scripted.json`, makeTrace({ id: `${id}-scripted`, lessonId: id, source }));
    }
    f.curriculum.lessons.push(lesson);
    await writeFile(path.join(f.root, lesson.articlePath), article.replaceAll("lesson-01", id));
  }
  for (const { id, lessonId } of [{ id: "hello-workspace", lessonId: "lesson-03" }, { id: "repo-review", lessonId: "lesson-06" }]) {
    const lesson = f.curriculum.lessons.find(item => item.id === lessonId);
    if (!lesson) throw new Error("夹具缺少案例关联课程");
    const entry = { id, title: id, description: "独立案例测试", lessonId, scriptedTraceId: id + "-scripted", liveTraceId: id + "-live" };
    f.curriculum.cases.push(entry);
    if (id === "repo-review") {
      lesson.traceIds.push(entry.scriptedTraceId, entry.liveTraceId);
      continue;
    }
    for (const mode of ["scripted", "live"]) {
      const trace = makeTrace({ id: `${id}-${mode}`, lessonId: lesson.id, source: lesson.codeRef });
      if (mode === "live") trace.capture.mode = "live";
      lesson.traceIds.push(trace.id);
      await json(f.root, `apps/web/public/academy/traces/${trace.id}.json`, trace);
    }
  }
  await json(f.root, "content/curriculum.json", f.curriculum);
  return f;
}

it("导出自测页时，不能把无关的短演示当作六题对应的证据", async () => {
  const f = await releaseFixture();
  const dir = path.join(f.root, "apps/web/app/self-check");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "page.tsx"), "export default function Page() { return null; }");
  expect((await checkContent(f.root, "release")).errors.join("\n")).toContain("课后自测");
});

it("实战写入审批被拒时，发布检查不能接受这次查证", async () => {
  const f = await releaseFixture();
  const file = "apps/web/public/academy/traces/repo-review-live.json";
  const trace = parseTrace(JSON.parse(await readFile(path.join(f.root, file), "utf8")));
  const event = trace.events.find(e => e.seq === 78);
  if (event?.type !== "approval.resolved") throw new Error("缺少写入决定");
  event.payload.decision = "deny";
  await json(f.root, file, trace);
  expect((await checkContent(f.root, "release")).errors.join("\n")).toMatch(/综合实战证据无效|回放校验失败：.*repo-review-live/u);
});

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
  await writeFile(path.join(f.root, filename), `${article}\n\n<h2 id="goals">明确的定位目标</h2>\n\n[目标](#goals)\n\n\x60\x60\x60md\n[示例](/not-a-route/)\n\x60\x60\x60\n`);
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

it("片段不能引用 MDX 未实际生成 id 的 Markdown 标题", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n[目标](#本课目标)\n`);
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain(`#本课目标`);
});

it.each(["[坏页面][target]", "[target][]", "[target]"])("引用式 Markdown 链接也必须指向已登记页面：%s", async link => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n${link}\n\n[target]: /learn/missing/\n`);
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("/learn/missing/");
});

it("引用式链接校验片段和协议，但不校验未使用的定义", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n<h2 id="target">定位目标</h2>\n\n[正确目标][Known]\n\n[known]: #target\n[unused]: /learn/not-used/\n`);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  await writeFile(path.join(f.root, filename), `${article}\n\n[坏片段][fragment]\n[危险][unsafe]\n\n[fragment]: #missing\n[unsafe]: javascript:alert\n`);
  const errors = (await checkContent(f.root, "draft")).errors.join("\n");
  expect(errors).toContain("#missing");
  expect(errors).toContain("javascript:alert");
});

it.each(["`", "``", "```"])("行内代码中的链接和伪锚点不能参与校验：%s", async delimiter => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n正文示例 ${delimiter}[示例](/learn/not-a-page/) <h2 id="code-only">示例</h2>${delimiter} 仍然是代码。\n`);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  await writeFile(path.join(f.root, filename), `${article}\n\n正文示例 ${delimiter}<h2 id="code-only">示例</h2>${delimiter}。\n\n[伪锚点](#code-only)\n`);
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("#code-only");
});

it("源码和回放组件出现在多反引号代码中时只作为文本", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), `${article}\n\n示例 \x60\x60<CodeExcerpt anchorId="not-real" />\x60\x60 和 \x60\x60<TraceLink traceId="not-real" />\x60\x60。\n`);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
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

it("发布不能用 live 轨迹代替课程首份 scripted 短演示", async () => {
  const f = await releaseFixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  const trace = makeTrace({ id: "lesson-01-scripted", lessonId: lesson.id, source: lesson.codeRef });
  trace.capture.mode = "live";
  await json(f.root, `apps/web/public/academy/traces/${trace.id}.json`, trace);
  expect((await checkContent(f.root, "release")).errors.join("\n")).toContain("课程短演示必须为 scripted：lesson-01");
});

it.each(["constructor", "toString", "__proto__"])("源码组件不能把继承属性当作锚点：%s", async anchorId => {
  const f = await fixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await pinCourse(f, lesson);
  await json(f.root, "content/curriculum.json", f.curriculum);
  await writeFile(path.join(f.root, filename), `${article}\n<CodeExcerpt lessonId="lesson-01" anchorId="${anchorId}" />\n`);
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain(`源码组件锚点无法定位：${filename} → lesson-01/${anchorId}`);
});

it("轨迹总量够十份也不能把 scripted 冒充案例 live", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases[0];
  const lesson = f.curriculum.lessons.find(item => item.id === entry?.lessonId);
  if (!entry?.liveTraceId || !lesson) throw new Error("夹具缺少案例");
  await json(f.root, `apps/web/public/academy/traces/${entry.liveTraceId}.json`, makeTrace({ id: entry.liveTraceId, lessonId: lesson.id, source: lesson.codeRef }));
  expect((await checkContent(f.root, "release")).errors.join("\n")).toContain("live 录制类型不符");
});

it("文章不能把越界、伪造或非整数步骤交给播放器静默回退", async () => {
  const f = await fixture();
  const refs = ["0", "3", "1.5", "01", "1#bad"].map(step => `<TraceLink traceId="lesson-01-scripted" step="${step}" />`);
  refs.push('<TraceLink traceId="lesson-01-scripted" />', '<TraceLink traceId="lesson-01-scripted" step={2} />');
  await writeFile(path.join(f.root, filename), [article, ...refs].join("\n\n"));
  const { errors } = await checkContent(f.root, "draft");
  expect(errors.filter(error => error.includes("回放步骤"))).toHaveLength(refs.length);
});

it("讲解、练习和高亮须与登记的轨迹及固定源码相符", async () => {
  const f = await fixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await pinCourse(f, lesson);
  const notesPath = "content/notes/lesson-01.json";
  await json(f.root, "content/curriculum.json", { ...f.curriculum, lessons: [{ ...lesson, notesPath }] });
  const steps = f.trace.events.map(event => ({ eventId: event.id, title: "观察步骤", note: "检查运行状态" }));
  const excerpt = { anchorId: "entry", from: 1, to: 1, annotations: [{ line: 1, note: "第一行" }] };
  const question = { id: "test", prompt: "观察哪个步骤？", step: 2, options: [
    { text: "开始", correct: false, feedback: "再检查" }, { text: "结束", correct: true, feedback: "已完成" },
  ] };
  const notes = { traceId: f.trace.id, steps, excerpts: [excerpt], questions: [question] };
  const body = article + '\n\n<TraceLink traceId="lesson-01-scripted" step="2" />\n\n<Exercise id="test" />\n\n<CodeExcerpt anchorId="entry" />\n';
  await writeFile(path.join(f.root, filename), body);
  await json(f.root, notesPath, notes);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  for (const invalid of [
    { ...notes, steps: [...steps].reverse() },
    { ...notes, traceId: "wrong" },
    { ...notes, highlights: [2, 2] },
    { ...notes, highlights: [2, 1] },
    { ...notes, highlights: [1, 3] },
    { ...notes, excerpts: [{ ...excerpt, to: 500 }] },
    { ...notes, excerpts: [{ ...excerpt, annotations: [{ line: 2, note: "越界" }] }] },
    { ...notes, questions: [{ ...question, step: 3 }] },
    { ...notes, questions: [{ ...question, options: question.options.map(option => ({ ...option, correct: true })) }] },
  ]) {
    await json(f.root, notesPath, invalid);
    expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain(notesPath);
  }
  await json(f.root, notesPath, notes);
  await writeFile(path.join(f.root, filename), body.replace('id="test"', 'id="missing"'));
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("missing");
  await writeFile(path.join(f.root, filename), body);
  const alternative = { ...f.trace, id: "lesson-01-extra" };
  await json(f.root, `apps/web/public/academy/traces/${alternative.id}.json`, alternative);
  await json(f.root, "content/curriculum.json", { ...f.curriculum, lessons: [{ ...lesson, notesPath, traceIds: [f.trace.id, alternative.id] }] });
  await writeFile(path.join(f.root, filename), body.replace('traceId="lesson-01-scripted"', 'traceId="lesson-01-extra"'));
  expect((await checkContent(f.root, "draft")).errors.join("\n")).toContain("lesson-01-extra");
});


it("没有实际页面的辅助链接不会被当成有效路由", async () => {
  const f = await fixture();
  await writeFile(path.join(f.root, filename), article + "\n\n[术语表](/glossary/)\n[关于](/about/)\n");
  expect((await checkContent(f.root, "draft")).errors).toEqual([
    "文章链接无法定位：content/lessons/01.mdx → /glossary/",
    "文章链接无法定位：content/lessons/01.mdx → /about/",
  ]);
  for (const route of ["glossary", "about"]) {
    const folder = path.join(f.root, "apps/web/app", route);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "page.tsx"), "export default function Page() { return null; }\n");
  }
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
});

it("正式案例回放必须登记在关联课程，只有轨迹文件不会生成播放器路径", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases.find(item => item.id === "hello-workspace");
  const lesson = f.curriculum.lessons.find(item => item.id === entry?.lessonId);
  if (!lesson || !entry) throw new Error("夹具缺少关联课程");
  lesson.traceIds = lesson.traceIds.filter(id => id !== entry.scriptedTraceId);
  await json(f.root, "content/curriculum.json", f.curriculum);
  const error = "案例回放未登记在关联课程：hello-workspace → hello-workspace-scripted";
  expect((await checkContent(f.root, "draft")).errors).toContain(error);
  expect((await checkContent(f.root, "release")).errors).toContain(error);
});

it("双模式齐备也不能把正式案例挂在不对应的课程", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases.find(item => item.id === "repo-review");
  const original = f.curriculum.lessons.find(item => item.id === entry?.lessonId);
  const wrong = f.curriculum.lessons.find(item => item.id === "lesson-03");
  if (!entry?.liveTraceId || !original || !wrong) throw new Error("夹具缺少正式案例");
  const moves = [entry.scriptedTraceId, entry.liveTraceId];
  original.traceIds = original.traceIds.filter(id => !moves.includes(id));
  wrong.traceIds.push(...moves);
  entry.lessonId = wrong.id;
  for (const id of moves) {
    const trace = makeTrace({ id, lessonId: wrong.id, source: wrong.codeRef });
    if (id === entry.liveTraceId) trace.capture.mode = "live";
    await json(f.root, "apps/web/public/academy/traces/" + id + ".json", trace);
  }
  await json(f.root, "content/curriculum.json", f.curriculum);
  expect((await checkContent(f.root, "release")).errors).toContain("正式案例必须关联 lesson-06：repo-review");
});

it("两个任意案例不能替代首版指定的两例", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases.find(item => item.id === "hello-workspace");
  if (!entry) throw new Error("夹具缺少正式案例");
  entry.id = "another-case";
  await json(f.root, "content/curriculum.json", f.curriculum);
  expect((await checkContent(f.root, "release")).errors).toContain("发布需要两个完整案例");
});

it("正式案例不能把关联课程的首份短演示当作独立案例回放", async () => {
  const f = await releaseFixture();
  const entry = f.curriculum.cases.find(item => item.id === "hello-workspace");
  const short = f.curriculum.lessons.find(item => item.id === entry?.lessonId)?.traceIds[0];
  if (!entry || !short) throw new Error("夹具缺少课程短演示");
  entry.scriptedTraceId = short;
  await json(f.root, "content/curriculum.json", f.curriculum);
  expect((await checkContent(f.root, "release")).errors)
    .toContain("案例回放不能复用课程短演示：hello-workspace → lesson-03-scripted");
});

it("内容恰好相同也不能让两课复用同一个 Diff 路径", async () => {
  const f = await releaseFixture();
  const [first, second] = f.curriculum.lessons;
  if (!first || !second) throw new Error("夹具缺少两课");
  second.diffPath = first.diffPath;
  await json(f.root, "content/curriculum.json", f.curriculum);
  expect((await checkContent(f.root, "release")).errors).toContain("章节 Diff 路径重复：academy/diffs/lesson-01.diff");
});

it("不把练习标题、答案折叠标题或放错小节的运行命令算作正文", async () => {
  const f = await releaseFixture();
  const first = f.curriculum.lessons[0];
  if (!first) throw new Error("夹具缺少课程");
  const commandsElsewhere = article
    .replace("## 本地复现\n", "## 准备材料\n")
    .replace("## 练习\n限制调用次数。", "## 本地复现\n先阅读说明。\n\n## 练习")
    .replace("## 答案要点\n检查循环上限。", "## 答案要点\n\n<details><summary>查看答案</summary></details>");
  await writeFile(path.join(f.root, first.articlePath), commandsElsewhere);
  const expected = [
    "文章缺少实质练习内容：content/lessons/1.mdx",
    "文章缺少实质答案内容：content/lessons/1.mdx",
    "文章缺少包含 --workspace 的本地运行指令：content/lessons/1.mdx",
  ];
  const draft = await checkContent(f.root, "draft");
  expect(draft.errors).toEqual([]);
  expect(draft.warnings).toEqual(expect.arrayContaining(expected));
  expect((await checkContent(f.root, "release")).errors).toEqual(expect.arrayContaining(expected));
});

it("MDX 的行内 JSX 标题和折叠正文仍按实际章节验证", async () => {
  const f = await fixture();
  let sectionCount = 0;
  const jsx = article.replace(/^## (.+)$/gmu, (_, title: string) => {
    sectionCount++;
    return '<h2 id="section-' + sectionCount + '">' + title + '</h2>\n';
  }).replace("检查循环上限。", "<details>\n<summary>查看练习答案</summary>\n\n核对一轮结束状态。\n\n</details>");
  await writeFile(path.join(f.root, filename), jsx);
  const report = await checkContent(f.root, "draft");
  expect(report.errors).toEqual([]);
  expect(report.warnings.filter(warning => /实质|运行指令/u.test(warning))).toEqual([]);
});

it("案例预览从页面与导读数据注册，不把正式清单当作站点路由", async () => {
  const f = await releaseFixture();
  const lesson = f.curriculum.lessons[0];
  if (!lesson) throw new Error("夹具缺少课程");
  await writeFile(path.join(f.root, lesson.articlePath), article +
    "\n\n[已备导读](/cases/repo-review/)\n[只有正式清单](/cases/hello-workspace/)\n");
  const folder = path.join(f.root, "apps/web/app/cases/[caseId]");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "page.tsx"), "export default function Page() { return null; }\n");
  await json(f.root, "content/cases.json", [{ id: "repo-review" }]);
  expect((await checkContent(f.root, "draft")).errors).toEqual([
    "文章链接无法定位：content/lessons/1.mdx → /cases/hello-workspace/",
  ]);
});

it("案例导读可独立于正式清单；已有页面时拒绝损坏导读数据", async () => {
  const f = await fixture();
  const folder = path.join(f.root, "apps/web/app/cases/[caseId]");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "page.tsx"), "export default function Page() { return null; }\n");
  await writeFile(path.join(f.root, filename), article + "\n\n[脚本导读](/cases/hello-workspace/)\n");
  await json(f.root, "content/cases.json", [{ id: "hello-workspace" }]);
  expect((await checkContent(f.root, "draft")).errors).toEqual([]);
  const invalid = [{ id: "hello-workspace" }, { id: "hello-workspace" }];
  await json(f.root, "content/cases.json", invalid);
  expect((await checkContent(f.root, "draft")).errors).toContain("案例导读数据无效：content/cases.json");
});
