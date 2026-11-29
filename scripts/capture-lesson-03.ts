import { createHash } from "node:crypto";
import { access, copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCurriculum, parseTrace, type PublicTrace } from "@harness/contracts";
import { createLesson03Model, createRuntime, HELLO_WORKSPACE_CODE, HELLO_WORKSPACE_INPUT } from "@harness/runtime";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceFiles = [
  "packages/core/src/loop.ts", "packages/runtime/src/tools/registry.ts", "packages/runtime/src/tools/files.ts",
  "packages/runtime/src/policy/approval.ts", "packages/runtime/src/policy/executor.ts", "packages/runtime/src/policy/workspace.ts",
  "packages/runtime/src/extensions/planning.ts", "packages/runtime/src/models/lesson-03.ts",
];
const files = await Promise.all(sourceFiles.map(async file => ({ path: file,
  sha256: createHash("sha256").update(await readFile(path.join(root, file))).digest("hex"),
})));
const anchors: PublicTrace["anchors"] = {};
for (const [id, file] of [
  ["model-request", "packages/core/src/loop.ts"], ["tool-execute", "packages/core/src/loop.ts"],
  ["approval-decision", "packages/runtime/src/policy/approval.ts"], ["policy-approval", "packages/runtime/src/policy/executor.ts"],
  ["plan-submit", "packages/runtime/src/extensions/planning.ts"], ["write-file", "packages/runtime/src/tools/files.ts"],
]) {
  if (!id || !file) throw new Error("源码锚点配置缺失");
  const lines = (await readFile(path.join(root, file), "utf8")).split(/\r?\n/u);
  const index = lines.findIndex(line => line.includes(`@anchor ${id}：`));
  if (index < 0) throw new Error(`源码锚点不存在：${id}`);
  anchors[id] = { path: file, startLine: index + 1, endLine: index + 1 };
}

for (const decision of ["allow", "deny"] as const) {
  const fixture = await mkdtemp(path.join(root, ".verification", "lesson-03-"));
  const workspace = path.join(fixture, "workspace");
  const stateDir = path.join(fixture, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  await copyFile(path.join(root, "examples/hello-workspace/request.md"), path.join(workspace, "request.md"));
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-03", model: createLesson03Model(), approval: {
    decide: request => Promise.resolve({ decision: request.kind === "plan" ? "allow" : decision, reason: "已明确选择的 scripted 演示审批" }),
  } });
  const result = await runtime.run(HELLO_WORKSPACE_INPUT, "plan");
  if (decision === "allow") {
    if (result.status !== "completed" || await readFile(path.join(workspace, "hello.ts"), "utf8") !== HELLO_WORKSPACE_CODE) throw new Error("成功分支与固定预期不一致");
  } else {
    if (result.status === "completed") throw new Error("拒绝分支不能报告完成");
    const exists = await access(path.join(workspace, "hello.ts")).then(() => true, () => false);
    if (exists) throw new Error("拒绝分支不应创建文件");
  }
  const recording = runtime.recording();
  const trace: PublicTrace = parseTrace({
    schemaVersion: "1", id: decision === "allow" ? "lesson-03-scripted" : "lesson-03-denied", lessonId: "lesson-03",
    title: decision === "allow" ? "计划与写入分别批准" : "计划通过，写入被拒绝",
    capture: { mode: "scripted", recordedAt: new Date().toISOString(), modelLabel: "Harness Academy scripted lesson 03", sanitized: true },
    source: { kind: "draft", files }, anchors, snapshots: recording.snapshots, events: recording.events,
  });
  const json = `${JSON.stringify(trace, null, 2)}\n`;
  if (json.includes(root) || json.includes(root.replaceAll("\\", "\\\\"))) throw new Error("公开数据含宿主绝对路径");
  await writeFile(path.join(root, `apps/web/public/academy/traces/${trace.id}.json`), json, "utf8");
  process.stdout.write(`已写入 ${trace.id}：${trace.events.length} 个事件；${result.status}。验证目录保留：${fixture}\n`);
}

const curriculumPath = path.join(root, "content/curriculum.json");
const input: unknown = JSON.parse(await readFile(curriculumPath, "utf8"));
const curriculum = parseCurriculum(input);
const lesson = curriculum.lessons.find(entry => entry.id === "lesson-03");
if (!lesson) throw new Error("请先登记第三课");
lesson.codeRef = { kind: "draft", files };
await writeFile(curriculumPath, `${JSON.stringify(curriculum, null, 2)}\n`, "utf8");
