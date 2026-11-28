import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseCurriculum } from "@harness/contracts";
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
