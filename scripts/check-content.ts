import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseCourseBundle, parseCurriculum, parseLessonNotes, parseTrace, RelativePathSchema } from "@harness/contracts";
import type { CourseBundle, Curriculum, Lesson, LessonNotes, PublicTrace } from "@harness/contracts";
import { inspectMarkdown } from "./content-markdown.js";
import type { MarkdownContent } from "./content-markdown.js";
import { buildPracticum } from "../apps/web/lib/practicum.js";
import { buildSelfCheck } from "../apps/web/lib/self-check.js";
import { buildComparison } from "../apps/web/lib/comparison.js";
import { buildDiagnoses } from "../apps/web/lib/diagnoses.js";
import { RouteIdSchema } from "../packages/contracts/src/shared.js";

type Report = { errors: string[]; warnings: string[] };
type ReadText = (relative: string) => Promise<string>;
const officialCases = new Map([["hello-workspace", "lesson-03"], ["repo-review", "lesson-06"]]);
const sections = [
  ["本课目标", /本课目标|你将学到/u], ["新增机制", /对上一课新增什么|新增机制/u],
  ["最小机制", /最小机制/u], ["固定版本源码", /固定版本源码|源码定位/u],
  ["逐步回放", /逐步回放|运行回放/u], ["本地复现", /本地复现/u],
  ["失败与边界", /失败与边界/u], ["练习", /练习/u], ["答案要点", /答案要点|答案/u],
] satisfies [string, RegExp][];

async function readWithin(root: string, relative: string): Promise<string> {
  const safe = RelativePathSchema.parse(relative);
  const candidate = path.resolve(root, safe);
  const [actual, info] = await Promise.all([realpath(candidate), lstat(candidate)]);
  const within = path.relative(root, actual);
  if (within === ".." || within.startsWith(`..${path.sep}`) || path.isAbsolute(within) || !info.isFile() || info.isSymbolicLink()) {
    throw new Error("内容必须是根目录内的普通文件");
  }
  const text = await readFile(actual, "utf8");
  if (!text.trim()) throw new Error("内容文件为空");
  return text;
}

async function checkLinks(articlePath: string, content: MarkdownContent, routes: ReadonlyMap<string, string>, read: ReadText, report: Report): Promise<void> {
  for (const target of content.links) {
    if (!target) continue;
    const fail = () => { report.errors.push(`文章链接无法定位：${articlePath} → ${target}`); };
    if (/^https?:\/\//iu.test(target) || /^mailto:/iu.test(target)) continue;
    if (/^[a-z][a-z0-9+.-]*:/iu.test(target) || target.startsWith("//")) { fail(); continue; }
    try {
      const separator = target.indexOf("#");
      const pathnameAndQuery = separator === -1 ? target : target.slice(0, separator);
      const pathname = decodeURIComponent(pathnameAndQuery.split("?")[0] ?? "");
      const hash = separator === -1 ? "" : decodeURIComponent(target.slice(separator + 1));
      let destination = articlePath;
      if (pathname.startsWith("/")) {
        const route = `${pathname.replace(/\/+$/u, "")}/`;
        const registered = routes.get(route);
        if (registered === undefined) destination = `apps/web/public${pathname}`;
        else if (!registered) { if (hash) fail(); continue; }
        else destination = registered;
      } else if (pathname) destination = path.posix.normalize(path.posix.join(path.posix.dirname(articlePath), pathname));
      const ids = destination === articlePath ? content.ids : inspectMarkdown(await read(destination)).ids;
      if (hash && !ids.has(hash)) fail();
    } catch { fail(); }
  }
}

async function registerCaseGuides(read: ReadText, routes: Map<string, string>, report: Report): Promise<void> {
  // 构建按导读数据生成案例页；正式发布清单只描述必需的录制。
  try {
    const input: unknown = JSON.parse(await read("content/cases.json"));
    if (!Array.isArray(input) || input.length === 0) throw new Error("导读列表缺失");
    const entries: readonly unknown[] = input;
    const ids = new Set<string>();
    for (const entry of entries) {
      if (typeof entry !== "object" || entry === null || !("id" in entry)) throw new Error("导读缺少 ID");
      const id = RouteIdSchema.parse(entry.id);
      if (ids.has(id)) throw new Error("导读 ID 重复");
      ids.add(id);
    }
    for (const id of ids) routes.set("/cases/" + id + "/", "");
  } catch { report.errors.push("案例导读数据无效：content/cases.json"); }
}

function checkArticle(content: MarkdownContent, lesson: Lesson, release: boolean, report: Report, bundles: ReadonlyMap<string, CourseBundle>, traces: ReadonlyMap<string, PublicTrace>, notes?: LessonNotes): void {
  const incomplete = release ? report.errors : report.warnings;
  for (const [label, pattern] of sections) if (!content.headings.some(heading => pattern.test(heading))) incomplete.push(`文章缺少${label}：${lesson.articlePath}`);
  const runCommand = /npm run cli\s+--\s+run\b[^\n]*--workspace\s+\S+/u;
  if (!content.sections.some(section => /本地复现/u.test(section.title) && section.code.some(code => runCommand.test(code)))) {
    incomplete.push("文章缺少包含 --workspace 的本地运行指令：" + lesson.articlePath);
  }
  if (!content.sections.some(section => /练习/u.test(section.title) && !/答案/u.test(section.title) && section.hasBody)) {
    incomplete.push("文章缺少实质练习内容：" + lesson.articlePath);
  }
  if (!content.sections.some(section => /答案/u.test(section.title) && section.hasBody)) {
    incomplete.push("文章缺少实质答案内容：" + lesson.articlePath);
  }
  const comparisons = content.components.filter(item => item.name === "Comparison");
  if (comparisons.length || (release && lesson.notesPath && [4, 6].includes(lesson.order))) {
    const course = bundles.get(lesson.id);
    if (comparisons.length !== 1 || !comparisons[0]?.inExercise || !course || !notes) {
      report.errors.push("对照实验须在动手练习单独登记一次，并有固定源码与讲解：" + lesson.articlePath);
    } else {
      try {
        buildComparison(lesson, course, traces);
      } catch (error) {
        report.errors.push("对照实验无法核实：" + lesson.articlePath + " · " + (error instanceof Error ? error.message : "未知证据"));
      }
    }
  }
  const slots = content.components.filter(item => item.name === "Diagnosis");
  if (slots.length || (release && lesson.notesPath)) {
    const course = bundles.get(lesson.id);
    if (slots.length !== 1 || !slots[0]?.inLimits || !course || !notes) {
      report.errors.push("诊断练习须在失败与边界单独登记一次，并有固定源码与讲解：" + lesson.articlePath);
    } else {
      try {
        buildDiagnoses(lesson, course, notes, traces);
      } catch (error) {
        report.errors.push("诊断练习无法核实：" + lesson.articlePath + " · " + (error instanceof Error ? error.message : "未知证据"));
      }
    }
  }
  for (const component of content.components) {
    if (component.name === "TraceLink") {
      const id = component.attributes.get("traceId");
      const trace = id ? traces.get(id) : undefined;
      const step = component.attributes.get("step");
      if (!trace || trace.lessonId !== lesson.id || notes?.traceId !== id) {
        report.errors.push(`回放组件引用无法定位：${lesson.articlePath} → ${id ?? "缺少 traceId"}`);
      }
      if (!step || !/^[1-9]\d*$/u.test(step) || !trace || Number(step) > trace.events.length) {
        report.errors.push(`回放步骤无法定位：${lesson.articlePath} → ${step ?? "缺少字符串步骤"}`);
      }
    } else if (component.name === "CodeExcerpt") {
      const id = component.attributes.get("lessonId") ?? lesson.id;
      const anchor = component.attributes.get("anchorId");
      const bundle = bundles.get(id);
      if (!anchor || !bundle || !Object.hasOwn(bundle.anchors, anchor) || id !== lesson.id ||
          !notes?.excerpts.some(entry => entry.anchorId === anchor)) {
        report.errors.push(`源码组件锚点无法定位：${lesson.articlePath} → ${id}/${anchor ?? "缺少 anchorId"}`);
      }
    } else if (component.name === "Exercise") {
      const id = component.attributes.get("id");
      if (!notes?.questions.some(question => question.id === id)) report.errors.push(`练习无法定位：${lesson.articlePath} → ${id ?? "缺少 id"}`);
    } else if (component.name !== "Callout" && component.name !== "Diagnosis" && component.name !== "Comparison") {
      report.errors.push(`未登记的教学组件：${lesson.articlePath} → ${component.name}`);
    }
  }
}

async function loadBundle(lesson: Lesson, read: ReadText, report: Report): Promise<CourseBundle | undefined> {
  const relative = `apps/web/public/academy/courses/${lesson.id}.json`;
  try {
    const input: unknown = JSON.parse(await read(relative));
    const bundle = parseCourseBundle(input);
    if (bundle.lessonId !== lesson.id || !isDeepStrictEqual(bundle.source, lesson.codeRef)) throw new Error("课程包来源与清单不匹配");
    for (const file of bundle.files) if (createHash("sha256").update(file.text, "utf8").digest("hex") !== file.sha256) {
      throw new Error(`源码哈希不匹配：${file.path}`);
    }
    return bundle;
  } catch (error) {
    report.errors.push(`课程源码校验失败：${relative}（${error instanceof Error ? error.message : "数据无效"}）`);
    return undefined;
  }
}

function checkTraceSource(trace: PublicTrace, lesson: Lesson, bundle: CourseBundle | undefined, release: boolean, report: Report): void {
  if (trace.source.kind === "draft") {
    (release ? report.errors : report.warnings).push(`回放来源尚未固定：${trace.id}`);
  } else if (lesson.codeRef.kind !== "pinned" || trace.source.commit !== lesson.codeRef.commit || trace.source.tag !== lesson.codeRef.tag
    || trace.source.files.some(file => !lesson.codeRef.files.some(expected => expected.path === file.path && expected.sha256 === file.sha256))) {
    report.errors.push(`回放来源与课程固定版本不匹配：${trace.id}`);
  }
  if (!bundle) return;
  for (const [id, anchor] of Object.entries(trace.anchors)) {
    const expected = bundle.anchors[id];
    if (!expected || expected.path !== anchor.path || (trace.source.kind === "pinned" && !isDeepStrictEqual(expected, anchor))) {
      report.errors.push(`回放源码锚点无法定位：${trace.id}/${id}`);
    }
  }
}

export async function checkContent(directory: string, mode: "draft" | "release"): Promise<Report> {
  const report: Report = { errors: [], warnings: [] };
  const release = mode === "release";
  let root: string;
  let curriculum: Curriculum;
  try {
    root = await realpath(path.resolve(directory));
    const input: unknown = JSON.parse(await readWithin(root, "content/curriculum.json"));
    curriculum = parseCurriculum(input);
  } catch {
    report.errors.push("课程清单 JSON 或 Schema 校验失败：content/curriculum.json");
    return report;
  }
  const read: ReadText = relative => readWithin(root, relative);
  if (release && (curriculum.lessons.length !== 6 || [1, 2, 3, 4, 5, 6].some(order => !curriculum.lessons.some(lesson => lesson.order === order)))) report.errors.push("发布需要六篇完整课程");
  if (release && (curriculum.cases.length !== officialCases.size || curriculum.cases.some(entry => !officialCases.has(entry.id)))) {
    report.errors.push("发布需要两个完整案例");
  }
  const bundles = new Map<string, CourseBundle>();
  const articles = new Map<string, string>();
  const traces = new Map<string, PublicTrace>();
  const routes = new Map<string, string>([["/", ""]]);
  async function hasPage(relative: string): Promise<boolean> {
    try { await read("apps/web/app/" + relative); return true; }
    catch { return false; }
  }
  for (const route of ["glossary", "about", "practicum", "first-harness", "challenges", "handoff", "fault-lab", "evaluation", "observability", "resource-budget"]) if (await hasPage(route + "/page.tsx")) routes.set("/" + route + "/", "");
  if (await hasPage("cases/[caseId]/page.tsx")) await registerCaseGuides(read, routes, report);
  const diffPaths = new Set<string>();
  const commits = new Set<string>();
  for (const lesson of curriculum.lessons) {
    routes.set(`/learn/${lesson.slug}/`, lesson.articlePath);
    routes.set(`/diff/${lesson.id}/`, "");
    try { articles.set(lesson.articlePath, await read(lesson.articlePath)); }
    catch { report.errors.push(`课程文章无法读取或为空：${lesson.articlePath}`); }
    if (lesson.codeRef.kind === "pinned") {
      const bundle = await loadBundle(lesson, read, report);
      if (bundle) bundles.set(lesson.id, bundle);
      if (release && commits.has(lesson.codeRef.commit)) report.errors.push(`课程提交重复：${lesson.id}`);
      commits.add(lesson.codeRef.commit);
    } else (release ? report.errors : report.warnings).push(`课程源码尚未固定：${lesson.id}`);
    try {
      if (release && diffPaths.has(lesson.diffPath)) report.errors.push("章节 Diff 路径重复：" + lesson.diffPath);
      diffPaths.add(lesson.diffPath);
      const diff = await read(`apps/web/public/${lesson.diffPath}`);
      if (release && !diff.startsWith("diff --git ")) report.errors.push(`章节 Diff 不是固定 Git 差异：${lesson.diffPath}`);
      const bundle = bundles.get(lesson.id);
      if (bundle && diff !== bundle.diff) report.errors.push(`章节 Diff 与课程包不匹配：${lesson.diffPath}`);
    } catch { report.errors.push(`章节 Diff 无法读取或为空：apps/web/public/${lesson.diffPath}`); }
  }
  const loadTrace = async (id: string, lessonId: string): Promise<PublicTrace | undefined> => {
    const relative = `apps/web/public/academy/traces/${id}.json`;
    try {
      const existing = traces.get(id);
      const input: unknown = existing ?? JSON.parse(await read(relative));
      const trace = existing ?? parseTrace(input);
      if (trace.id !== id) throw new Error("回放 ID 不匹配");
      if (trace.lessonId !== lessonId) throw new Error("回放课程不匹配");
      if (!existing) {
        traces.set(id, trace);
        const lesson = curriculum.lessons.find(entry => entry.id === lessonId);
        if (lesson) checkTraceSource(trace, lesson, bundles.get(lesson.id), release, report);
      }
      return trace;
    } catch (error) {
      report.errors.push(`回放校验失败：${relative}（${error instanceof Error ? error.message : "数据无效"}）`);
      return undefined;
    }
  };
  for (const lesson of curriculum.lessons) {
    if (lesson.traceIds.length === 0) report.errors.push(`课程缺少回放入口：${lesson.id}`);
    for (const id of lesson.traceIds) {
      const trace = await loadTrace(id, lesson.id);
      if (trace) routes.set("/playground/" + id + "/", "");
      if (release && id === lesson.traceIds[0] && trace && trace.capture.mode !== "scripted") {
        report.errors.push(`课程短演示必须为 scripted：${lesson.id}`);
      }
    }
  }
  const shortIds = new Set(curriculum.lessons.flatMap(lesson => lesson.traceIds.slice(0, 1)));
  const required = new Set([...shortIds].filter(id => traces.get(id)?.capture.mode === "scripted"));
  for (const entry of curriculum.cases) {
    const lesson = curriculum.lessons.find(item => item.id === entry.lessonId);
    const expectedLesson = officialCases.get(entry.id);
    if (expectedLesson && entry.lessonId !== expectedLesson) {
      report.errors.push("正式案例必须关联 " + expectedLesson + "：" + entry.id);
    }
    const checkCaseTrace = (id: string, expectedMode: "scripted" | "live") => {
      if (!lesson?.traceIds.includes(id)) {
        report.errors.push("案例回放未登记在关联课程：" + entry.id + " → " + id);
        return;
      }
      if (shortIds.has(id)) {
        report.errors.push("案例回放不能复用课程短演示：" + entry.id + " → " + id);
        return;
      }
      const trace = traces.get(id);
      if (!trace) return; // 课程回放阶段已报告缺失或无效数据。
      if (trace.capture.mode !== expectedMode) report.errors.push("案例 " + expectedMode + " 录制类型不符：" + entry.id);
      else required.add(id);
    };
    checkCaseTrace(entry.scriptedTraceId, "scripted");
    if (entry.liveTraceId) checkCaseTrace(entry.liveTraceId, "live");
    else (release ? report.errors : report.warnings).push("案例缺少 live 录制：" + entry.id);
    if (entry.id === "repo-review" && entry.liveTraceId) {
      const trace = traces.get(entry.liveTraceId);
      if (trace) {
        try {
          buildPracticum(trace);
        } catch (error) {
          report.errors.push("综合实战证据无效：" + (error instanceof Error ? error.message : entry.liveTraceId));
        }
      }
    }
  }
  if (await hasPage("self-check/page.tsx")) {
    routes.set("/self-check/", "");
    try {
      for (const topic of buildSelfCheck(traces)) {
        for (const item of [topic.first, topic.second]) {
          const lesson = curriculum.lessons.find(l => l.slug === item.lesson.slug);
          const body = lesson && articles.get(lesson.articlePath);
          if (!lesson || !body || !inspectMarkdown(body).ids.has(item.lesson.anchor) ||
              item.evidence.some(ref => !lesson.traceIds.includes(ref.id))) {
            report.errors.push("课后自测复习位置无效：" + item.lesson.label);
          }
        }
      }
    } catch (error) {
      report.errors.push("课后自测证据无效：" + (error instanceof Error ? error.message : "版本不符"));
    }
  }
  if (release && (traces.size < 10 || required.size < 10)) report.errors.push("发布需要六课短演示与两个案例的独立双模式轨迹（至少十份）");
  for (const lesson of curriculum.lessons) {
    const body = articles.get(lesson.articlePath);
    if (!body) continue;
    let content: MarkdownContent;
    try { content = inspectMarkdown(body); }
    catch (error) {
      report.errors.push(`文章 MDX 解析失败：${lesson.articlePath}（${error instanceof Error ? error.message : "语法无效"}）`);
      continue;
    }
    let notes: LessonNotes | undefined;
    if (lesson.notesPath) {
      try {
        const trace = traces.get(lesson.traceIds[0] ?? "");
        const bundle = bundles.get(lesson.id);
        if (!trace || !bundle) throw new Error("讲解缺少短演示或课程包");
        const data: unknown = JSON.parse(await read(lesson.notesPath));
        notes = parseLessonNotes(data, trace, bundle);
      } catch (error) {
        report.errors.push(`课程讲解校验失败：${lesson.notesPath}（${error instanceof Error ? error.message : "数据无效"}）`);
      }
    }
    checkArticle(content, lesson, release, report, bundles, traces, notes);
    await checkLinks(lesson.articlePath, content, routes, read, report);
  }
  return report;
}

async function main(args: readonly string[]): Promise<number> {
  if (args.length !== 2 || args[0] !== "--mode" || (args[1] !== "draft" && args[1] !== "release")) {
    process.stderr.write("用法：npm run content:check -- --mode draft|release\n");
    return 2;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const report = await checkContent(root, args[1]);
  for (const warning of report.warnings) process.stdout.write(`提示：${warning}\n`);
  for (const error of report.errors) process.stderr.write(`错误：${error}\n`);
  process.stdout.write(`内容检查（${args[1]}）：${report.errors.length} 项错误，${report.warnings.length} 项提示。\n`);
  return report.errors.length ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
