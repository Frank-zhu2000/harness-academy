import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { parseCourseBundle, parseCurriculum, parseLessonNotes, parseTrace } from "@harness/contracts";
import type { Curriculum, Lesson } from "@harness/contracts";

// npm workspace 构建从 apps/web 启动；本地检查也支持从仓库根目录调用。
const repositoryRoot = process.cwd().endsWith(path.join("apps", "web")) ? path.resolve(process.cwd(), "../..") : process.cwd();

export async function loadCurriculum(): Promise<Curriculum> {
  const json: unknown = JSON.parse(await readFile(path.join(repositoryRoot, "content/curriculum.json"), "utf8"));
  return parseCurriculum(json);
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

// 仅构建时读取，不把整份轨迹、源码包或文件系统依赖交给文章的客户端组件。
export async function loadStudyGuide(lesson: Lesson) {
  if (!lesson.notesPath) return null;
  const traceId = lesson.traceIds[0];
  if (!traceId) throw new Error("讲解缺少课程短演示");
  const [source, recording, annotations] = await Promise.all([
    readJson(`apps/web/public/academy/courses/${lesson.id}.json`),
    readJson(`apps/web/public/academy/traces/${traceId}.json`),
    readJson(lesson.notesPath),
  ]);
  const course = parseCourseBundle(source);
  const trace = parseTrace(recording);
  if (course.lessonId !== lesson.id || trace.id !== traceId || !isDeepStrictEqual(course.source, lesson.codeRef) ||
      course.files.some(file => createHash("sha256").update(file.text).digest("hex") !== file.sha256)) {
    throw new Error(`课程或源码与清单不一致：${lesson.id}`);
  }
  return { course, trace, notes: parseLessonNotes(annotations, trace, course) };
}
export type StudyGuide = NonNullable<Awaited<ReturnType<typeof loadStudyGuide>>>;
