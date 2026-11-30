import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const execute = promisify(execFile);
const repo = process.cwd();
const git = (args: string[]) => execute("git", ["--no-pager", "-C", repo, ...args], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });

async function runExport(args: string[]) {
  try {
    const result = await execute(process.execPath, ["--import", "tsx", path.join(repo, "scripts/export-course.ts"), ...args], {
      cwd: repo, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
    });
    return { code: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || typeof error.code !== "number"
      || !("stdout" in error) || typeof error.stdout !== "string"
      || !("stderr" in error) || typeof error.stderr !== "string") throw error;
    return { code: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

it("固定版本导出保留分支和工作树，源码、锚点及 Diff 来自对应 Git 提交", async () => {
  const destination = await mkdtemp(path.resolve(".verification/course-bundle-"));
  const before = (await git(["status", "--short"])).stdout;
  const tagsBefore = (await git(["show-ref", "--tags"])).stdout;
  const result = await runExport(["--tag", "course-v1-01", "--destination", destination]);
  expect(result.code, result.stderr).toBe(0);
  const { parseCourseBundle } = await import("@harness/contracts");
  const { readSourceAtRef, buildCourseDiff } = await import("../../scripts/export-course.js");
  const input: unknown = JSON.parse(await readFile(path.join(destination, "courses/lesson-01.json"), "utf8"));
  const bundle = parseCourseBundle(input);
  const commit = (await git(["rev-parse", "course-v1-01^{commit}"])).stdout.trim();
  const base = (await git(["rev-parse", "course-v1-base^{commit}"])).stdout.trim();
  const filename = "packages/core/src/loop.ts";
  const original = (await git(["show", `${commit}:${filename}`])).stdout;
  expect(bundle.source).toMatchObject({ kind: "pinned", tag: "course-v1-01", commit });
  expect(bundle.files.find(file => file.path === filename)).toEqual({ path: filename, text: original, sha256: createHash("sha256").update(original).digest("hex") });
  expect(await readSourceAtRef(repo, commit, filename)).toBe(original);
  const diff = await buildCourseDiff(repo, base, commit, [filename]);
  expect(diff).toBe((await git(["diff", "--no-color", "--no-ext-diff", "--no-textconv", base, commit, "--", filename])).stdout);
  expect(bundle.diff).toContain("diff --git a/packages/core/src/loop.ts");
  expect(bundle.diff).not.toContain("diff --git a/apps/web/");
  expect(bundle.diff).not.toContain("diff --git a/content/lessons/");
  expect(await readFile(path.join(destination, "diffs/lesson-01.diff"), "utf8")).toBe(bundle.diff);
  const anchor = bundle.anchors["model-request"];
  expect(anchor?.path).toBe(filename);
  expect(original.split(/\r?\n/u)[(anchor?.startLine ?? 0) - 1]).toContain("@anchor model-request：");
  expect((await git(["status", "--short"])).stdout).toBe(before);
  expect((await git(["show-ref", "--tags"])).stdout).toBe(tagsBefore);
// 本用例真实启动多个 Git/Node 进程，单独为 Windows 冷启动保留有界时间。
}, 20_000);

it("命令拒绝非课程标签参数，不创建或改写 Git 引用", async () => {
  const destination = await mkdtemp(path.resolve(".verification/course-invalid-"));
  const before = (await git(["show-ref", "--tags"])).stdout;
  const result = await runExport(["--tag", "course-v1-01;echo", "--destination", destination]);
  expect(result.code, result.stderr).toBe(2);
  expect(result.stderr).toContain("标签");
  expect((await git(["show-ref", "--tags"])).stdout).toBe(before);
});

it("后续生成失败时保留上一份完整课程包和 Diff", async () => {
  const destination = await mkdtemp(path.resolve(".verification/course-previous-"));
  const first = await runExport(["--tag", "course-v1-01", "--destination", destination]);
  expect(first.code, first.stderr).toBe(0);
  const coursePath = path.join(destination, "courses/lesson-01.json");
  const diffPath = path.join(destination, "diffs/lesson-01.diff");
  const course = await readFile(coursePath);
  const diff = await readFile(diffPath);
  const failed = await runExport(["--tag", "course-v1-07", "--destination", destination]);
  expect(failed.code, failed.stderr).toBe(2);
  expect(await readFile(coursePath)).toEqual(course);
  expect(await readFile(diffPath)).toEqual(diff);
});

it("源码读取和 Diff 拒绝未固定的版本及越界路径", async () => {
  const { readSourceAtRef, buildCourseDiff } = await import("../../scripts/export-course.js");
  const commit = (await git(["rev-parse", "course-v1-01^{commit}"])).stdout.trim();
  for (const filename of ["../private.md", "/private.md", "C:/private.md", "src\\private.ts", "src/%2e%2e/private.ts"]) {
    await expect(readSourceAtRef(repo, commit, filename)).rejects.toThrow();
  }
  await expect(readSourceAtRef(repo, "HEAD", "package.json")).rejects.toThrow(/SHA/u);
  await expect(buildCourseDiff(repo, commit, "--help", ["packages/core"])).rejects.toThrow(/SHA/u);
  await expect(buildCourseDiff(repo, commit, commit, [])).rejects.toThrow(/路径/u);
});

it("缺失或重复的源码锚点必须拒绝，不能从最终工作区猜测行号", async () => {
  const { collectSourceAnchors } = await import("../../scripts/export-course.js");
  expect(() => collectSourceAnchors([{ path: "src/a.ts", text: "const value = 1;\n" }], { "model-request": "src/a.ts" })).toThrow(/锚点缺失/u);
  expect(() => collectSourceAnchors([
    { path: "src/a.ts", text: "// @anchor same：第一处\n" },
    { path: "src/b.ts", text: "// @anchor same：第二处\n" },
  ])).toThrow(/锚点重复/u);
});

async function provenanceFixture() {
  const destination = await mkdtemp(path.resolve(".verification/course-provenance-"));
  const { exportCourse } = await import("../../scripts/export-course.js");
  const { parseCurriculum } = await import("@harness/contracts");
  const input: unknown = JSON.parse(await readFile(path.join(repo, "content/curriculum.json"), "utf8"));
  const original = parseCurriculum(input);
  const lesson = original.lessons.find(item => item.id === "lesson-01");
  if (!lesson) throw new Error("真实课程清单缺少第一课");
  const bundle = await exportCourse(repo, "course-v1-01", destination);
  const curriculum = parseCurriculum({ version: "1", lessons: [{ ...lesson, codeRef: bundle.source }], cases: [] });
  return { destination, bundle, curriculum };
}

it("课程 Schema 拒绝重复的来源路径，不能遗漏另一个导出文件", async () => {
  const fixture = await provenanceFixture();
  const { parseCourseBundle } = await import("@harness/contracts");
  const first = fixture.bundle.source.files[0];
  if (!first || fixture.bundle.source.files.length < 2) throw new Error("真实课程包至少需要两个源码文件");
  fixture.bundle.source.files[1] = { ...first };
  expect(() => parseCourseBundle(fixture.bundle)).toThrow(/一一对应|重复/u);
}, 20_000);

it("来源校验接受真实固定内容包，拒绝未固定来源和不匹配的完整 SHA", async () => {
  const fixture = await provenanceFixture();
  const { checkProvenance } = await import("../../scripts/check-provenance.js");
  await expect(checkProvenance(repo, fixture.curriculum, fixture.destination)).resolves.toBeUndefined();
  const lesson = fixture.curriculum.lessons.find(item => item.id === "lesson-01");
  if (!lesson) throw new Error("测试清单缺少第一课");
  lesson.codeRef = { kind: "draft", files: [] };
  await expect(checkProvenance(repo, fixture.curriculum, fixture.destination)).rejects.toThrow(/固定/u);
  lesson.codeRef = { ...fixture.bundle.source, commit: "a".repeat(40) };
  await expect(checkProvenance(repo, fixture.curriculum, fixture.destination)).rejects.toThrow(/提交|来源/u);
}, 20_000);

it("来源校验拒绝同时伪造文本和自洽哈希的包，以 Git 对象为准", async () => {
  const fixture = await provenanceFixture();
  const { writeFile } = await import("node:fs/promises");
  const { checkProvenance } = await import("../../scripts/check-provenance.js");
  const file = fixture.bundle.files.find(item => item.path === "packages/core/src/loop.ts");
  if (!file) throw new Error("真实包缺少核心循环");
  file.text += "\n// 此行不属于固定版本\n";
  file.sha256 = createHash("sha256").update(file.text).digest("hex");
  const source = fixture.bundle.source.files.find(item => item.path === file.path);
  if (!source) throw new Error("真实包缺少来源记录");
  source.sha256 = file.sha256;
  const lesson = fixture.curriculum.lessons.find(item => item.id === "lesson-01");
  if (!lesson) throw new Error("测试清单缺少第一课");
  lesson.codeRef = fixture.bundle.source;
  await writeFile(path.join(fixture.destination, "courses/lesson-01.json"), JSON.stringify(fixture.bundle));
  await expect(checkProvenance(repo, fixture.curriculum, fixture.destination)).rejects.toThrow(/Git|来源|源码|匹配/u);
}, 20_000);

it("来源校验拒绝被改写的独立 Diff，且不会修复或覆盖它", async () => {
  const fixture = await provenanceFixture();
  const { writeFile } = await import("node:fs/promises");
  const { checkProvenance } = await import("../../scripts/check-provenance.js");
  const filename = path.join(fixture.destination, "diffs/lesson-01.diff");
  const changed = fixture.bundle.diff + "\n+这不是 Git 中的变化\n";
  await writeFile(filename, changed);
  await expect(checkProvenance(repo, fixture.curriculum, fixture.destination)).rejects.toThrow(/Diff/u);
  expect(await readFile(filename, "utf8")).toBe(changed);
}, 20_000);

it("发布准备遇到真实文件阻挡时，不提前覆盖已有内容", async () => {
  const destination = await mkdtemp(path.resolve(".verification/course-publish-failure-"));
  const { writeFile } = await import("node:fs/promises");
  const { publishCourseFiles } = await import("../../scripts/export-course.js");
  await writeFile(path.join(destination, "previous.json"), "previous complete package");
  await writeFile(path.join(destination, "blocked"), "ordinary file");
  await expect(publishCourseFiles(repo, destination, new Map([
    ["previous.json", "new package"], ["blocked/output.diff", "new diff"],
  ]))).rejects.toThrow();
  expect(await readFile(path.join(destination, "previous.json"), "utf8")).toBe("previous complete package");
  expect(await readFile(path.join(destination, "blocked"), "utf8")).toBe("ordinary file");
});

it("历史恢复只提取对应标签自己的锁文件、源码和样例，不复制当前工作树", async () => {
  const before = (await git(["status", "--short"])).stdout;
  const { prepareCourseVersion } = await import("../../scripts/verify-course.js");
  const version = await prepareCourseVersion(repo, "course-v1-01");
  const commit = (await git(["rev-parse", "course-v1-01^{commit}"])).stdout.trim();
  expect(version.commit).toBe(commit);
  const restoredLock = await readFile(path.join(version.checkout, "package-lock.json"));
  const originalLock = (await git(["show", `${commit}:package-lock.json`])).stdout;
  expect(createHash("sha256").update(restoredLock).digest("hex")).toBe(createHash("sha256").update(originalLock).digest("hex"));
  expect(await readFile(path.join(version.workspace, "request.md"), "utf8")).toBe((await git(["show", `${commit}:examples/hello-workspace/request.md`])).stdout);
  await expect(readFile(path.join(version.checkout, ".git"))).rejects.toMatchObject({ code: "ENOENT" });
  await expect(readFile(path.join(version.checkout, "packages/runtime/src/runtime-06.ts"))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await git(["status", "--short"])).stdout).toBe(before);
}, 20_000);

it("第六课历史快照也不能混入正在开发的 T09 导出器或审查报告", async () => {
  const { prepareCourseVersion } = await import("../../scripts/verify-course.js");
  const version = await prepareCourseVersion(repo, "course-v1-06");
  expect(version.commit).toBe("ef88e053e7a4b03c4a928aed82158afbc1abd345");
  await expect(readFile(path.join(version.checkout, "scripts/export-course.ts"))).rejects.toMatchObject({ code: "ENOENT" });
  await expect(readFile(path.join(version.checkout, "docs/reviews/2026-11-29-pr-1-review.md"))).rejects.toMatchObject({ code: "ENOENT" });
  expect(await readFile(path.join(version.workspace, "README.md"), "utf8")).toContain("docs/start.md");
}, 20_000);

it("历史执行器在恢复或安装之前拒绝非课程标签", async () => {
  const { verifyCourse } = await import("../../scripts/verify-course.js");
  await expect(verifyCourse(repo, "course-v1-07")).rejects.toThrow(/标签/u);
});
