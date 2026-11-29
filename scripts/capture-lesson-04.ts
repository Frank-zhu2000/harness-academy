import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCurriculum, parseTrace } from "@harness/contracts";
import type { PublicTrace } from "@harness/contracts";
import { createLesson04Model, createRuntime, CONTEXT_WORKSPACE_INPUT } from "@harness/runtime";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceFiles = [
  "packages/core/src/context.ts", "packages/core/src/loop.ts", "packages/core/src/errors.ts",
  "packages/runtime/src/extensions/context.ts", "packages/runtime/src/runtime.ts",
  "packages/runtime/src/models/lesson-04.ts", "packages/runtime/src/tools/files.ts", "packages/runtime/src/tools/registry.ts",
  "packages/runtime/src/policy/executor.ts", "packages/runtime/src/policy/workspace.ts", "packages/runtime/src/trace/recorder.ts",
];
const files = await Promise.all(sourceFiles.map(async file => ({ path: file,
  sha256: createHash("sha256").update(await readFile(path.join(root, file))).digest("hex"),
})));
const anchors: PublicTrace["anchors"] = {};
for (const [id, file] of [
  ["model-request", "packages/core/src/loop.ts"], ["tool-execute", "packages/core/src/loop.ts"],
  ["context-summary-request", "packages/runtime/src/extensions/context.ts"], ["context-prepare", "packages/runtime/src/extensions/context.ts"],
]) {
  if (!id || !file) throw new Error("源码锚点配置缺失");
  const lines = (await readFile(path.join(root, file), "utf8")).split(/\r?\n/u);
  const index = lines.findIndex(line => line.includes(`@anchor ${id}：`));
  if (index < 0) throw new Error(`源码锚点不存在：${id}`);
  anchors[id] = { path: file, startLine: index + 1, endLine: index + 1 };
}
const fixture = await mkdtemp(path.join(root, ".verification", "lesson-04-"));
const workspace = path.join(fixture, "workspace");
const stateDir = path.join(fixture, "state");
await Promise.all([mkdir(workspace), mkdir(stateDir)]);
for (const file of ["notes-a.md", "notes-b.md", "notes-c.md"]) await copyFile(path.join(root, "examples/context-workspace", file), path.join(workspace, file));
const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-04", model: createLesson04Model() });
const result = await runtime.run(CONTEXT_WORKSPACE_INPUT, "readonly");
if (result.status !== "completed") throw new Error(`第四课演示未完成：${result.code}`);
const recording = runtime.recording();
if (recording.events.filter(event => event.type === "context.changed").map(event => event.payload.strategy).join(",") !== "clear,summarize") throw new Error("未观察到预期的两层上下文变化");
const trace = parseTrace({
  schemaVersion: "1", id: "lesson-04-scripted", lessonId: "lesson-04", title: "清理和摘要，不改写历史",
  capture: { mode: "scripted", recordedAt: new Date().toISOString(), modelLabel: "Harness Academy scripted lesson 04", sanitized: true },
  source: { kind: "draft", files }, anchors, ...recording,
});
const json = `${JSON.stringify(trace, null, 2)}\n`;
if (json.includes(root) || json.includes(root.replaceAll("\\", "\\\\"))) throw new Error("公开数据含宿主绝对路径");
await writeFile(path.join(root, "apps/web/public/academy/traces/lesson-04-scripted.json"), json, "utf8");
const curriculumPath = path.join(root, "content/curriculum.json");
const input: unknown = JSON.parse(await readFile(curriculumPath, "utf8"));
const curriculum = parseCurriculum(input);
const lesson = curriculum.lessons.find(entry => entry.id === "lesson-04");
if (!lesson) throw new Error("请先登记第四课");
lesson.codeRef = { kind: "draft", files };
await writeFile(curriculumPath, `${JSON.stringify(curriculum, null, 2)}\n`, "utf8");
process.stdout.write(`已写入 ${trace.id}：${trace.events.length} 个事件，${trace.snapshots.length} 份快照；验证目录保留：${fixture}\n`);
