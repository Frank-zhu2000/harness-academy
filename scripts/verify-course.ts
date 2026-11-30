import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { RelativePathSchema } from "@harness/contracts";
import { COURSE_TAGS, resolveCourseRef } from "./export-course.js";

const execute = promisify(execFile);
interface TreeFile { path: string; sha: string }
interface PreparedVersion { tag: string; lessonId: string; commit: string; directory: string; checkout: string; workspace: string; files: TreeFile[] }
const sampleDirectories: Readonly<Record<string, string>> = {
  "lesson-01": "hello-workspace", "lesson-02": "hello-workspace", "lesson-03": "hello-workspace",
  "lesson-04": "context-workspace", "lesson-05": "skills-workspace", "lesson-06": "repo-review",
};
function within(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}
async function originalFiles(repo: string, commit: string): Promise<TreeFile[]> {
  const result = await execute("git", ["--no-pager", "-C", repo, "ls-tree", "-rz", commit], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  return result.stdout.split("\0").filter(Boolean).map(record => {
    const match = /^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/u.exec(record);
    const filename = match?.[3]; const sha = match?.[2];
    if (!filename || !sha) throw new Error("历史快照包含链接、子模块或不支持的文件类型");
    RelativePathSchema.parse(filename);
    if (filename.split("/").includes(".git")) throw new Error("历史快照不能包含 Git 元数据路径");
    return { path: filename, sha };
  });
}

export async function prepareCourseVersion(repo: string, tag: string): Promise<PreparedVersion> {
  const root = await realpath(repo);
  const commit = await resolveCourseRef(root, tag);
  const lessonId = `lesson-${tag.slice(-2)}`;
  const sample = sampleDirectories[lessonId];
  if (!sample) throw new Error("课程没有登记历史样例目录");
  const files = await originalFiles(root, commit);
  await mkdir(path.join(root, ".verification"), { recursive: true });
  const directory = await mkdtemp(path.join(root, ".verification", `course-history-${lessonId}-`));
  const checkout = path.join(directory, "checkout");
  const workspace = path.join(directory, "workspace");
  await mkdir(checkout);
  await execute("git", ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "--no-pager", "-C", root, "archive", "--format=tar", `--output=${path.join(directory, "source.tar")}`, commit], { windowsHide: true, timeout: 30_000 });
  await execute("tar", ["-xf", path.join(directory, "source.tar"), "-C", checkout], { windowsHide: true, timeout: 30_000 });
  const version = { tag, lessonId, commit, directory, checkout, workspace, files };
  await verifyOriginalFiles(version);
  await mkdir(path.join(checkout, ".verification"), { recursive: true });
  await cp(path.join(checkout, "examples", sample), workspace, { recursive: true, errorOnExist: true, force: false });
  return version;
}

function historicalEnvironment(repo: string, checkout: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const remove = new Set(["init_cwd", "npm_config_local_prefix", "npm_config_prefix", "npm_config_workspace", "npm_config_workspaces", "npm_config_location", "npm_command", "git_dir", "git_work_tree", "git_index_file"]);
  for (const key of Object.keys(env)) {
    const lower = key.toLowerCase();
    if (remove.has(lower) || lower.startsWith("npm_package_") || lower.startsWith("npm_lifecycle_")) delete env[key];
  }
  const pathKey = Object.keys(env).find(key => key.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = (env[pathKey] ?? "").split(path.delimiter).filter(entry => entry && !within(repo, path.resolve(entry))).join(path.delimiter);
  // 副本没有 .git；阻止子进程向上发现当前开发仓库，也不借用当前仓库的工具二进制。
  env.GIT_CEILING_DIRECTORIES = checkout;
  return env;
}

async function verifyOriginalFiles(version: PreparedVersion): Promise<void> {
  for (const file of version.files) {
    const bytes = await readFile(path.join(version.checkout, file.path));
    const sha = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
    if (sha !== file.sha) throw new Error(`历史验证改变了标签原始文件：${file.path}`);
  }
}

export async function verifyCourse(repo: string, tag: string): Promise<void> {
  const root = await realpath(repo);
  // 参数校验和标签解析先于任何安装操作。
  await resolveCourseRef(root, tag);
  const npmEntry = process.env.npm_execpath;
  if (!npmEntry || !path.isAbsolute(npmEntry) || !(await stat(npmEntry)).isFile()) throw new Error("请通过 npm run course:verify 执行，以使用当前 npm 的真实入口");
  const npmCli = await realpath(npmEntry);
  const version = await prepareCourseVersion(root, tag);
  const env = historicalEnvironment(root, version.checkout);
  const stages: { name: string; exitCode: number; milliseconds: number }[] = [];
  const reportPath = path.join(version.directory, "verification.json");
  async function save(status: "running" | "passed" | "failed"): Promise<void> {
    await writeFile(reportPath, `${JSON.stringify({ tag, commit: version.commit, checkout: version.checkout, workspace: version.workspace, status, stages }, null, 2)}\n`);
  }
  async function run(name: string, args: readonly string[], timeout: number): Promise<void> {
    process.stdout.write(`[${tag}] ${name}；日志保留：${path.join(version.directory, `${name}.log`)}\n`);
    const start = Date.now();
    try {
      const result = await execute(process.execPath, [npmCli, ...args], { cwd: version.checkout, env, encoding: "utf8", windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024 });
      await writeFile(path.join(version.directory, `${name}.log`), `${result.stdout}\n${result.stderr}`);
      stages.push({ name, exitCode: 0, milliseconds: Date.now() - start });
    } catch (error) {
      const stdout = error instanceof Error && "stdout" in error && typeof error.stdout === "string" ? error.stdout : "";
      const stderr = error instanceof Error && "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
      const code = error instanceof Error && "code" in error && typeof error.code === "number" ? error.code : 1;
      const reason = error instanceof Error ? error.message : "未知子进程错误";
      await writeFile(path.join(version.directory, `${name}.log`), `${stdout}\n${stderr}\n${reason}\n`);
      stages.push({ name, exitCode: code, milliseconds: Date.now() - start });
      throw new Error(`${tag} 的 ${name} 未通过；日志与快照保留在 ${version.directory}`, { cause: error });
    }
    await save("running");
  }
  try {
    await save("running");
    await run("install", ["ci", "--prefer-offline", "--include=dev", "--include=optional", "--cache", path.join(root, ".npm-cache"), "--no-audit", "--no-fund", "--foreground-scripts"], 600_000);
    if (!within(version.checkout, await realpath(path.join(version.checkout, "node_modules/@harness/core")))) throw new Error("历史副本意外引用了外部 workspace");
    await run("test", ["test"], 180_000);
    const args = ["run", "cli", "--", "run", "--lesson", version.lessonId, "--workspace", version.workspace, "--model", "scripted"];
    if (version.lessonId === "lesson-03" || version.lessonId === "lesson-06") args.push("--demo-approval", "allow");
    await run("cli", args, 60_000);
    await verifyOriginalFiles(version);
    if (await resolveCourseRef(root, tag) !== version.commit) throw new Error("历史验证期间课程标签发生变化");
    await save("passed");
    process.stdout.write(`[${tag}] 独立安装、原版本测试与 scripted CLI 通过；快照保留：${version.directory}\n`);
  } catch (error) { await save("failed"); throw error; }
}

async function main(args: readonly string[]): Promise<number> {
  try {
    const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const tags = args.length === 1 && args[0] === "--all" ? COURSE_TAGS : args.length === 2 && args[0] === "--tag" && args[1] ? [args[1]] : [];
    if (tags.length === 0) throw new TypeError("用法：npm run course:verify -- --all，或 --tag <课程标签>");
    const commits = await Promise.all(tags.map(tag => resolveCourseRef(repo, tag)));
    if (new Set(commits).size !== tags.length) throw new Error("课程标签不能指向重复的提交");
    for (const tag of tags) await verifyCourse(repo, tag);
    process.stdout.write(`历史课程验证通过：${tags.length} 个独立固定版本。未删除任何验证目录。\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "历史课程验证失败"}\n`);
    return error instanceof TypeError ? 2 : 1;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
