import { createHash } from "node:crypto";
import { access, copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCurriculum, parseTrace } from "@harness/contracts";
import type { PublicTrace } from "@harness/contracts";
import { createLesson06Model, createRuntime, LESSON06_INPUT, REPO_REVIEW_INPUT, REPO_REVIEW_FIXED, REPO_REVIEW_FILES } from "@harness/runtime";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceFiles = [
  "packages/contracts/src/model.ts", "packages/core/src/loop.ts", "packages/core/src/ports.ts", "packages/core/src/context.ts",
  "packages/runtime/src/runtime.ts", "packages/runtime/src/runtime-06.ts", "packages/runtime/src/extensions/delegate.ts",
  "packages/runtime/src/extensions/memory.ts", "packages/runtime/src/extensions/planning.ts", "packages/runtime/src/extensions/context.ts",
  "packages/runtime/src/extensions/skills.ts", "content/skills/document-review.md",
  "packages/runtime/src/tools/links.ts", "packages/runtime/src/tools/files.ts", "packages/runtime/src/tools/registry.ts",
  "packages/runtime/src/policy/executor.ts", "packages/runtime/src/policy/approval.ts", "packages/runtime/src/policy/workspace.ts",
  "packages/runtime/src/trace/recorder.ts", "packages/runtime/src/models/lesson-06.ts",
];
const files = await Promise.all(sourceFiles.map(async file => ({ path: file, sha256: createHash("sha256").update(await readFile(path.join(root, file))).digest("hex") })));
const anchors: PublicTrace["anchors"] = {};
for (const [id, file] of [
  ["model-request", "packages/core/src/loop.ts"], ["tool-execute", "packages/core/src/loop.ts"],
  ["delegate-start", "packages/runtime/src/extensions/delegate.ts"], ["delegate-collect", "packages/runtime/src/extensions/delegate.ts"],
  ["approval-decision", "packages/runtime/src/policy/approval.ts"], ["memory-propose", "packages/runtime/src/extensions/memory.ts"],
  ["skill-load", "packages/runtime/src/extensions/skills.ts"],
  ["plan-submit", "packages/runtime/src/extensions/planning.ts"], ["policy-approval", "packages/runtime/src/policy/executor.ts"],
  ["check-links", "packages/runtime/src/tools/links.ts"], ["memory-save", "packages/runtime/src/extensions/memory.ts"], ["run-settle", "packages/runtime/src/runtime-06.ts"],
]) {
  if (!id || !file) throw new Error("锚点配置缺失");
  const lines = (await readFile(path.join(root, file), "utf8")).split(/\r?\n/u);
  const index = lines.findIndex(line => line.includes(`@anchor ${id}：`));
  if (index < 0) throw new Error(`锚点不存在：${id}`);
  anchors[id] = { path: file, startLine: index + 1, endLine: index + 1 };
}
async function fixture() {
  const folder = await mkdtemp(path.join(root, ".verification", "lesson-06-"));
  const workspace = path.join(folder, "workspace"); const stateDir = path.join(folder, "state");
  await Promise.all([mkdir(path.join(workspace, "docs"), { recursive: true }), mkdir(stateDir)]);
  for (const file of ["README.md", "docs/guide.md"]) await copyFile(path.join(root, "examples/repo-review", file), path.join(workspace, file));
  return { folder, workspace, stateDir };
}
async function capture(id: string, input: string, decision: "allow" | "deny", reuse?: Awaited<ReturnType<typeof fixture>>) {
  const dirs = reuse ?? await fixture();
  const repair = input === REPO_REVIEW_INPUT;
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: createLesson06Model(), approval: { decide: request => Promise.resolve({ decision: request.kind === "plan" ? "allow" : decision, reason: "明确选择的 scripted 演示审批" }) } });
  const result = await runtime.run(input, repair ? "plan" : "normal");
  if (result.status !== (decision === "deny" && repair ? "failed" : "completed")) throw new Error(`演示结果不符：${id}`);
  const expected = repair && decision === "allow" ? REPO_REVIEW_FIXED : REPO_REVIEW_FILES;
  for (const [file, text] of Object.entries(expected)) if ((await readFile(path.join(dirs.workspace, file), "utf8")).replaceAll("\r\n", "\n") !== text) throw new Error(`文档结果不符：${file}`);
  if (decision === "deny" && await access(path.join(dirs.stateDir, "memory.json")).then(() => true, () => false)) throw new Error("拒绝分支不能保存记忆");
  const trace = parseTrace({ schemaVersion: "1", id, lessonId: "lesson-06", title: id === "repo-review-scripted" ? "调查、批准、修复与确认记忆" : id === "repo-review-denied" ? "调查完成，写入被拒绝" : id === "lesson-06-next-session" ? "新会话加载已确认记忆" : "独立只读调查与单独记忆确认",
    capture: { mode: "scripted", recordedAt: new Date().toISOString(), modelLabel: "Harness Academy scripted lesson 06", sanitized: true }, source: { kind: "draft", files }, anchors, ...runtime.recording() });
  const json = `${JSON.stringify(trace, null, 2)}\n`;
  if (json.includes(root) || json.includes(root.replaceAll("\\", "\\\\"))) throw new Error("公开数据含绝对路径");
  await writeFile(path.join(root, `apps/web/public/academy/traces/${id}.json`), json, "utf8");
  process.stdout.write(`已写入 ${id}：${trace.events.length} 事件、${trace.snapshots.length} 快照、${result.status}；目录保留：${dirs.folder}\n`);
  return dirs;
}
const first = await capture("lesson-06-scripted", LESSON06_INPUT, "allow");
await capture("lesson-06-next-session", LESSON06_INPUT, "allow", first);
await capture("repo-review-scripted", REPO_REVIEW_INPUT, "allow");
await capture("repo-review-denied", REPO_REVIEW_INPUT, "deny");
const curriculumPath = path.join(root, "content/curriculum.json");
const input: unknown = JSON.parse(await readFile(curriculumPath, "utf8")); const curriculum = parseCurriculum(input);
const lesson = curriculum.lessons.find(item => item.id === "lesson-06");
if (!lesson) throw new Error("请先登记第六课"); lesson.codeRef = { kind: "draft", files };
await writeFile(curriculumPath, `${JSON.stringify(curriculum, null, 2)}\n`, "utf8");
