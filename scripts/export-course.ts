import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCourseBundle, parseCurriculum, parseTrace, RelativePathSchema } from "@harness/contracts";
import type { CourseBundle } from "@harness/contracts";

export const COURSE_TAGS = Array.from({ length: 6 }, (_, index) => `course-v1-0${index + 1}`);
const DIFF_PATHS = ["packages/contracts", "packages/core", "packages/runtime", "apps/cli", "examples", "content/skills"];
const ownRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function missing(error: unknown): boolean { return error instanceof Error && "code" in error && error.code === "ENOENT"; }
function courseTag(tag: string): void { if (!/^course-v1-0[1-6]$/u.test(tag)) throw new TypeError("课程标签必须为 course-v1-01 至 course-v1-06"); }
function commitSha(commit: string): void { if (!/^[a-f0-9]{40}$/u.test(commit)) throw new TypeError("必须使用完整的 40 位提交 SHA"); }
function sourcePath(filename: string): string { return RelativePathSchema.parse(filename); }

function gitBytes(repo: string, args: readonly string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile("git", ["--no-pager", "--literal-pathspecs", "-C", repo, ...args], {
      encoding: "buffer", windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 30_000,
    }, (error, stdout) => { if (error) reject(new Error("Git 固定版本读取失败，请检查仓库、引用及文件是否存在", { cause: error })); else resolve(stdout); });
  });
}
async function gitText(repo: string, args: readonly string[]): Promise<string> {
  return new TextDecoder("utf-8", { fatal: true }).decode(await gitBytes(repo, args));
}
async function resolveTag(repo: string, tag: string): Promise<string> {
  if (tag !== "course-v1-base") courseTag(tag);
  const commit = (await gitText(repo, ["rev-parse", "--verify", `refs/tags/${tag}^{commit}`])).trim();
  commitSha(commit);
  return commit;
}
export async function resolveCourseRef(repo: string, tag: string): Promise<string> { courseTag(tag); return resolveTag(await realpath(repo), tag); }

export async function readSourceAtRef(repo: string, commit: string, filename: string): Promise<string> {
  commitSha(commit); sourcePath(filename);
  const bytes = await gitBytes(repo, ["show", `${commit}:${filename}`]);
  if (bytes.includes(0)) throw new Error(`源码不是文本文件：${filename}`);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export async function buildCourseDiff(repo: string, fromCommit: string, toCommit: string, paths: readonly string[]): Promise<string> {
  commitSha(fromCommit); commitSha(toCommit);
  if (paths.length === 0 || new Set(paths).size !== paths.length) throw new TypeError("Diff 路径不能为空或重复");
  paths.forEach(sourcePath);
  return gitText(repo, ["diff", "--no-color", "--no-ext-diff", "--no-textconv", fromCommit, toCommit, "--", ...paths]);
}

export function collectSourceAnchors(files: readonly { path: string; text: string }[], required: Readonly<Record<string, string>> = {}): CourseBundle["anchors"] {
  const anchors: CourseBundle["anchors"] = {};
  for (const file of files) {
    sourcePath(file.path);
    file.text.split(/\r?\n/u).forEach((line, index) => {
      const id = /^\s*\/\/\s*@anchor ([a-z0-9]+(?:-[a-z0-9]+)*)：/u.exec(line)?.[1];
      if (!id) return;
      if (Object.hasOwn(anchors, id)) throw new Error(`源码锚点重复：${id}`);
      anchors[id] = { path: file.path, startLine: index + 1, endLine: index + 1 };
    });
  }
  for (const [id, filename] of Object.entries(required)) {
    if (anchors[id]?.path !== filename) throw new Error(`源码锚点缺失或文件不符：${id}`);
  }
  return anchors;
}

export async function buildCourseBundle(repo: string, tag: string): Promise<CourseBundle> {
  courseTag(tag);
  const root = await realpath(repo);
  const commit = await resolveTag(root, tag);
  const number = Number(tag.slice(-2));
  const previousTag = number === 1 ? "course-v1-base" : `course-v1-0${number - 1}`;
  const previous = await resolveTag(root, previousTag);
  const manifestInput: unknown = JSON.parse(await readSourceAtRef(root, commit, "content/curriculum.json"));
  const manifest = parseCurriculum(manifestInput);
  const lesson = manifest.lessons.find(item => item.id === `lesson-0${number}`);
  if (!lesson || lesson.order !== number) throw new Error(`标签缺少对应课程：${tag}`);
  const paths = new Set(lesson.codeRef.files.map(file => file.path));
  const required: Record<string, string> = {};
  for (const id of lesson.traceIds) {
    const input: unknown = JSON.parse(await readSourceAtRef(root, commit, `apps/web/public/academy/traces/${id}.json`));
    const trace = parseTrace(input);
    if (trace.lessonId !== lesson.id) throw new Error(`轨迹不属于对应课程：${id}`);
    for (const [anchorId, anchor] of Object.entries(trace.anchors)) {
      if (required[anchorId] && required[anchorId] !== anchor.path) throw new Error(`轨迹锚点文件不一致：${anchorId}`);
      required[anchorId] = anchor.path; paths.add(anchor.path);
    }
  }
  if (paths.size === 0) throw new Error(`课程没有源码文件：${tag}`);
  const filenames = [...paths].sort();
  const files: CourseBundle["files"] = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(4, filenames.length) }, async () => {
    for (;;) {
      const index = cursor++; const filename = filenames[index];
      if (!filename) return;
      const text = await readSourceAtRef(root, commit, filename);
      files[index] = { path: filename, text, sha256: createHash("sha256").update(text, "utf8").digest("hex") };
    }
  }));
  const anchors = collectSourceAnchors(files, required);
  const diff = await buildCourseDiff(root, previous, commit, DIFF_PATHS);
  return parseCourseBundle({ lessonId: lesson.id, source: { kind: "pinned", tag, commit, files: files.map(({ path: filename, sha256 }) => ({ path: filename, sha256 })) }, files, anchors, diff });
}

async function outputParent(root: string, relative: string): Promise<string> {
  let parent = root;
  for (const part of path.posix.dirname(relative).split("/")) {
    if (part === ".") continue;
    const next = path.join(parent, part);
    try { const info = await lstat(next); if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("导出目录不能是链接或非目录"); }
    catch (error) { if (!missing(error)) throw error; await mkdir(next); }
    parent = next;
  }
  return parent;
}
async function previousOutput(filename: string): Promise<Buffer | undefined> {
  try { const info = await lstat(filename); if (!info.isFile() || info.isSymbolicLink()) throw new Error("导出目标必须是普通文件"); return await readFile(filename); }
  catch (error) { if (missing(error)) return undefined; throw error; }
}

// 暂存与回退文件始终留在私有验证目录，不清理用户文件，也不把临时文件混入公开目录。
export async function publishCourseFiles(repo: string, destination: string, outputs: ReadonlyMap<string, string>): Promise<void> {
  await mkdir(destination, { recursive: true });
  const root = await realpath(destination);
  const verification = path.join(await realpath(repo), ".verification");
  await mkdir(verification, { recursive: true });
  const device = (await stat(root)).dev;
  const temporaryRoot = (await stat(verification)).dev === device ? verification : os.tmpdir();
  if ((await stat(temporaryRoot)).dev !== device) throw new Error("没有与导出目标同卷的私有暂存目录");
  const stage = await mkdtemp(path.join(temporaryRoot, "course-publish-"));
  const prepared: { filename: string; temporary: string; previous: Buffer | undefined; published: boolean }[] = [];
  for (const [relative, text] of outputs) {
    sourcePath(relative);
    const parent = await outputParent(root, relative);
    const filename = path.join(parent, path.posix.basename(relative));
    const previous = await previousOutput(filename);
    const temporary = path.join(stage, `new-${prepared.length}`);
    await writeFile(temporary, text, { flag: "wx", mode: 0o600 });
    if (previous) await writeFile(path.join(stage, `old-${prepared.length}`), previous, { flag: "wx", mode: 0o600 });
    prepared.push({ filename, temporary, previous, published: false });
  }
  try {
    for (const item of prepared) { await rename(item.temporary, item.filename); item.published = true; }
  } catch (error) {
    const failures: unknown[] = [error];
    for (const [index, item] of prepared.entries()) {
      if (!item.published) continue;
      try {
        if (item.previous) await rename(path.join(stage, `old-${index}`), item.filename);
        else await rename(item.filename, path.join(stage, `unpublished-${index}`));
      } catch (restoreError) { failures.push(restoreError); }
    }
    throw new AggregateError(failures, `课程发布失败，原始内容及恢复材料保留：${stage}`, { cause: error });
  }
}

export async function exportCourse(repo: string, tag: string, destination: string): Promise<CourseBundle> {
  const bundle = await buildCourseBundle(repo, tag);
  await publishCourseFiles(repo, destination, new Map([
    [`diffs/${bundle.lessonId}.diff`, bundle.diff],
    [`courses/${bundle.lessonId}.json`, `${JSON.stringify(bundle, null, 2)}\n`],
  ]));
  return bundle;
}

export async function exportAllCourses(repo: string): Promise<CourseBundle[]> {
  const root = await realpath(repo);
  const input: unknown = JSON.parse(await readFile(path.join(root, "content/curriculum.json"), "utf8"));
  const curriculum = parseCurriculum(input);
  if (curriculum.lessons.length !== 6) throw new Error("完整导出需要六课清单");
  const bundles: CourseBundle[] = [];
  for (const tag of COURSE_TAGS) bundles.push(await buildCourseBundle(root, tag));
  if (new Set(bundles.map(bundle => bundle.source.commit)).size !== 6) throw new Error("六个课程标签不能指向重复提交");
  const outputs = new Map<string, string>();
  for (const bundle of bundles) {
    const lesson = curriculum.lessons.find(item => item.id === bundle.lessonId);
    if (!lesson || lesson.diffPath !== `academy/diffs/${lesson.id}.diff`) throw new Error("课程清单的 Diff 路径不符");
    if (await resolveTag(root, bundle.source.tag) !== bundle.source.commit) throw new Error("导出期间课程标签发生变化");
    lesson.codeRef = bundle.source;
    outputs.set(`apps/web/public/academy/diffs/${bundle.lessonId}.diff`, bundle.diff);
    outputs.set(`apps/web/public/academy/courses/${bundle.lessonId}.json`, `${JSON.stringify(bundle, null, 2)}\n`);
  }
  outputs.set("content/curriculum.json", `${JSON.stringify(parseCurriculum(curriculum), null, 2)}\n`);
  await publishCourseFiles(root, root, outputs);
  return bundles;
}

async function main(args: readonly string[]): Promise<number> {
  try {
    if (args.length === 1 && args[0] === "--all") {
      for (const bundle of await exportAllCourses(ownRoot)) process.stdout.write(`已固定 ${bundle.lessonId}：${bundle.source.tag} / ${bundle.source.commit}\n`);
      return 0;
    }
    const values = new Map<string, string>();
    for (let index = 0; index < args.length; index += 2) {
      const key = args[index]; const value = args[index + 1];
      if (!key || !["--tag", "--destination"].includes(key) || !value || value.startsWith("--") || values.has(key)) throw new TypeError("用法：--all，或 --tag <课程标签> --destination <目录>");
      values.set(key, value);
    }
    const tag = values.get("--tag"); const destination = values.get("--destination");
    if (!tag || !destination) throw new TypeError("必须明确提供课程标签和导出目录，或使用 --all");
    const bundle = await exportCourse(ownRoot, tag, path.resolve(destination));
    process.stdout.write(`已导出 ${bundle.lessonId}：${bundle.source.commit}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "课程导出失败"}\n`);
    return error instanceof TypeError ? 2 : 1;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
