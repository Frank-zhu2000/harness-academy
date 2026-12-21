import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { parseCaseIntroductions, parseCourseBundle, parseCurriculum, parseGlossary, parseLessonNotes, parseTrace } from "@harness/contracts";
import type { Curriculum, Lesson } from "@harness/contracts";

// npm workspace 构建从 apps/web 启动；本地检查也支持从仓库根目录调用。
const repositoryRoot = process.cwd().endsWith(path.join("apps", "web")) ? path.resolve(process.cwd(), "../..") : process.cwd();

export async function loadCurriculum(): Promise<Curriculum> {
  const json: unknown = JSON.parse(await readFile(path.join(repositoryRoot, "content/curriculum.json"), "utf8"));
  return parseCurriculum(json);
}

export function recordingOptions({ lessons, cases }: Pick<Curriculum, "lessons" | "cases">) {
  return lessons.flatMap(l =>
    l.traceIds.map(id => {
      const entry = cases.find(item => id.startsWith(item.id + "-"));
      const kind = id.endsWith("-live")
        ? "真实录制"
        : id.endsWith("-denied")
          ? "拒绝"
          : id.endsWith("-next-session")
            ? "新会话"
            : "脚本允许";
      return { id, label: (entry?.title ?? l.title) + (id === l.traceIds[0] ? "" : " · " + kind) };
    }),
  );
}

export async function loadLesson(slug: string): Promise<{ lesson: Lesson; body: string }> {
  const curriculum = await loadCurriculum();
  const lesson = curriculum.lessons.find(entry => entry.slug === slug);
  if (!lesson) throw new Error("课程不存在");
  const body = await readFile(path.join(repositoryRoot, lesson.articlePath), "utf8");
  return { lesson, body };
}

async function readJson(relative: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(repositoryRoot, relative), "utf8"));
}

export async function loadLessonTrace(lesson: Lesson, traceId: string) {
  if (!lesson.traceIds.includes(traceId)) throw new Error("回放未登记在关联课程中：" + traceId);
  const trace = parseTrace(await readJson("apps/web/public/academy/traces/" + traceId + ".json"));
  if (trace.id !== traceId || trace.lessonId !== lesson.id) throw new Error("回放编号或课程不一致：" + traceId);
  if (trace.source.kind === "pinned" && !isDeepStrictEqual(trace.source, lesson.codeRef)) {
    throw new Error("录制来源与课程版本不一致：" + traceId);
  }
  return trace;
}

// 仅构建时读取，不把整份轨迹、源码包或文件系统依赖交给文章的客户端组件。
export async function loadStudyGuide(lesson: Lesson) {
  if (!lesson.notesPath) return null;
  const traceId = lesson.traceIds[0];
  if (!traceId) throw new Error("讲解缺少课程短演示");
  const [source, trace, annotations] = await Promise.all([
    readJson(`apps/web/public/academy/courses/${lesson.id}.json`),
    loadLessonTrace(lesson, traceId),
    readJson(lesson.notesPath),
  ]);
  const course = parseCourseBundle(source);
  if (course.lessonId !== lesson.id || !isDeepStrictEqual(course.source, lesson.codeRef) ||
      course.files.some(file => createHash("sha256").update(file.text).digest("hex") !== file.sha256)) {
    throw new Error(`课程或源码与清单不一致：${lesson.id}`);
  }
  return { course, trace, notes: parseLessonNotes(annotations, trace, course) };
}
export type StudyGuide = NonNullable<Awaited<ReturnType<typeof loadStudyGuide>>>;

async function verifyIntroBranch(lesson: Lesson, traceId: string, status: "completed" | "failed") {
  const trace = await loadLessonTrace(lesson, traceId);
  const last = trace.events.at(-1);
  if (trace.capture.mode !== "scripted" ||
      last?.type !== "run.finished" || last.payload.status !== status) {
    throw new Error("案例回放与导读的模式、课程或结果不一致：" + traceId);
  }
}

export async function loadCaseIntroductions() {
  const [curriculum, json] = await Promise.all([loadCurriculum(), readJson("content/cases.json")]);
  const cases = parseCaseIntroductions(json);
  return Promise.all(cases.map(async entry => {
    const lesson = curriculum.lessons.find(item => item.id === entry.lessonId);
    if (!lesson) throw new Error("案例关联课程不存在：" + entry.lessonId);
    const shortTrace = lesson.traceIds[0];
    if ((entry.recordingKind === "lesson-short") !== (entry.allow.traceId === shortTrace) || entry.deny.traceId === shortTrace) {
      throw new Error("案例录制与课程短演示不可混用：" + entry.id);
    }
    if (entry.recordingKind === "case-scripted" &&
        [entry.allow.traceId, entry.deny.traceId].some(id => !id.startsWith(entry.id + "-"))) {
      throw new Error("独立案例回放未使用对应案例编号：" + entry.id);
    }
    const registered = curriculum.cases.find(item => item.id === entry.id);
    if (registered && (registered.lessonId !== lesson.id || registered.scriptedTraceId !== entry.allow.traceId ||
        entry.recordingKind !== "case-scripted")) {
      throw new Error("案例导读与正式清单不一致：" + entry.id);
    }
    const [recording] = await Promise.all([
      registered?.liveTraceId ? loadLessonTrace(lesson, registered.liveTraceId) : null,
      verifyIntroBranch(lesson, entry.allow.traceId, "completed"),
      verifyIntroBranch(lesson, entry.deny.traceId, "failed"),
    ]);
    if (recording && (recording.capture.mode !== "live" || recording.source.kind !== "pinned" ||
        !recording.id.startsWith(entry.id + "-"))) {
      throw new Error("真实回放与案例或固定来源不一致：" + entry.id);
    }
    const live = recording ? { id: recording.id, capture: recording.capture } : null;
    return { ...entry, lesson, live };
  }));
}

export async function loadGlossary() {
  const [curriculum, json] = await Promise.all([loadCurriculum(), readJson("content/glossary.json")]);
  return parseGlossary(json).map(entry => ({
    ...entry,
    lessons: entry.lessonIds.map(id => {
      const match = curriculum.lessons.find(lesson => lesson.id === id);
      if (!match) throw new Error("术语关联课程不存在：" + id);
      return match;
    }),
  }));
}
