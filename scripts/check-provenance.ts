import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseCourseBundle, parseCurriculum } from "@harness/contracts";
import type { Curriculum } from "@harness/contracts";
import { buildCourseBundle } from "./export-course.js";

async function readPublic(root: string, relative: string): Promise<string> {
  const filename = path.join(root, relative);
  const info = await lstat(filename);
  const actual = await realpath(filename);
  const within = path.relative(root, actual);
  if (!info.isFile() || info.isSymbolicLink() || within.startsWith(`..${path.sep}`) || path.isAbsolute(within)) {
    throw new Error("课程包必须是公开内容目录中的普通文件");
  }
  return readFile(filename, "utf8");
}

// 第三个参数支持先校验私有暂存内容；默认读取站点的公开课程包。
export async function checkProvenance(repo: string, input: Curriculum, publicDirectory = path.join(repo, "apps/web/public/academy")): Promise<void> {
  const curriculum = parseCurriculum(input);
  if (curriculum.lessons.length === 0) throw new Error("没有可校验的固定课程");
  const root = await realpath(publicDirectory);
  const commits = new Set<string>();
  for (const lesson of curriculum.lessons) {
    if (lesson.codeRef.kind !== "pinned") throw new Error(`课程来源尚未固定：${lesson.id}`);
    const tag = `course-v1-${String(lesson.order).padStart(2, "0")}`;
    if (lesson.codeRef.tag !== tag) throw new Error(`课程标签与序号不匹配：${lesson.id}`);
    if (lesson.diffPath !== `academy/diffs/${lesson.id}.diff`) throw new Error(`课程 Diff 路径不符：${lesson.id}`);
    const expected = await buildCourseBundle(repo, tag);
    if (expected.lessonId !== lesson.id || expected.source.commit !== lesson.codeRef.commit) {
      throw new Error(`来源提交与课程标签不匹配：${lesson.id}`);
    }
    if (commits.has(expected.source.commit)) throw new Error("课程标签不能指向重复的提交");
    commits.add(expected.source.commit);
    if (!isDeepStrictEqual(lesson.codeRef, expected.source)) throw new Error(`来源哈希与 Git 对象不匹配：${lesson.id}`);
    const bundleInput: unknown = JSON.parse(await readPublic(root, `courses/${lesson.id}.json`));
    const bundle = parseCourseBundle(bundleInput);
    if (!isDeepStrictEqual(bundle, expected)) throw new Error(`课程源码、锚点或来源与 Git 固定版本不匹配：${lesson.id}`);
    const diff = await readPublic(root, `diffs/${lesson.id}.diff`);
    if (diff !== expected.diff) throw new Error(`独立 Diff 与 Git 固定版本不匹配：${lesson.id}`);
  }
}

async function main(args: readonly string[]): Promise<number> {
  try {
    if (args.length !== 0) throw new TypeError("用法：npm run content:provenance");
    const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const input: unknown = JSON.parse(await readFile(path.join(repo, "content/curriculum.json"), "utf8"));
    const curriculum = parseCurriculum(input);
    if (curriculum.lessons.length !== 6) throw new Error("完整来源检查需要六课清单");
    await checkProvenance(repo, curriculum);
    process.stdout.write("固定版本来源检查通过：六课源码、哈希、锚点与 Diff 均与真实 Git 对象一致。\n");
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "来源检查失败"}\n`);
    return error instanceof TypeError ? 2 : 1;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
