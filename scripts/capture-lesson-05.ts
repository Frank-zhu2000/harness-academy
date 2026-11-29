import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCurriculum, parseTrace } from "@harness/contracts";
import type { PublicTrace } from "@harness/contracts";
import { createLesson05Model, createRuntime, SKILLS_WORKSPACE_INPUT } from "@harness/runtime";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceFiles = [
  "packages/core/src/loop.ts", "packages/core/src/ports.ts", "packages/core/src/context.ts",
  "packages/runtime/src/extensions/skills.ts", "packages/runtime/src/extensions/hooks.ts", "packages/runtime/src/extensions/context.ts",
  "packages/runtime/src/runtime.ts", "packages/runtime/src/policy/executor.ts", "packages/runtime/src/tools/files.ts",
  "packages/runtime/src/tools/registry.ts", "packages/runtime/src/trace/recorder.ts", "packages/runtime/src/models/lesson-05.ts",
  "content/skills/document-review.md",
];
const files = await Promise.all(sourceFiles.map(async file => ({ path: file,
  sha256: createHash("sha256").update(await readFile(path.join(root, file))).digest("hex"),
})));
const anchors: PublicTrace["anchors"] = {};
for (const [id, file] of [
  ["model-request", "packages/core/src/loop.ts"], ["tool-execute", "packages/core/src/loop.ts"],
  ["message-inject", "packages/core/src/loop.ts"], ["skill-load", "packages/runtime/src/extensions/skills.ts"],
  ["hook-result", "packages/runtime/src/policy/executor.ts"],
]) {
  if (!id || !file) throw new Error("源码锚点配置缺失");
  const lines = (await readFile(path.join(root, file), "utf8")).split(/\r?\n/u);
  const index = lines.findIndex(line => line.includes(`@anchor ${id}：`));
  if (index < 0) throw new Error(`源码锚点不存在：${id}`);
  anchors[id] = { path: file, startLine: index + 1, endLine: index + 1 };
}
const fixture = await mkdtemp(path.join(root, ".verification", "lesson-05-"));
const workspace = path.join(fixture, "workspace");
const stateDir = path.join(fixture, "state");
await Promise.all([mkdir(workspace), mkdir(stateDir)]);
await copyFile(path.join(root, "examples/skills-workspace/README.md"), path.join(workspace, "README.md"));
const before = await readFile(path.join(workspace, "README.md"), "utf8");
const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-05", model: createLesson05Model() });
const result = await runtime.run(SKILLS_WORKSPACE_INPUT, "readonly");
if (result.status !== "completed" || await readFile(path.join(workspace, "README.md"), "utf8") !== before) throw new Error("第五课演示未完成或保护文件被改动");
const trace = parseTrace({
  schemaVersion: "1", id: "lesson-05-scripted", lessonId: "lesson-05", title: "资料按需载入，钩子拒绝写入",
  capture: { mode: "scripted", recordedAt: new Date().toISOString(), modelLabel: "Harness Academy scripted lesson 05", sanitized: true },
  source: { kind: "draft", files }, anchors, ...runtime.recording(),
});
const json = `${JSON.stringify(trace, null, 2)}\n`;
if (json.includes(root) || json.includes(root.replaceAll("\\", "\\\\"))) throw new Error("公开数据含宿主绝对路径");
await writeFile(path.join(root, "apps/web/public/academy/traces/lesson-05-scripted.json"), json, "utf8");
const curriculumPath = path.join(root, "content/curriculum.json");
const input: unknown = JSON.parse(await readFile(curriculumPath, "utf8"));
const curriculum = parseCurriculum(input);
const lesson = curriculum.lessons.find(entry => entry.id === "lesson-05");
if (!lesson) throw new Error("请先登记第五课");
lesson.codeRef = { kind: "draft", files };
await writeFile(curriculumPath, `${JSON.stringify(curriculum, null, 2)}\n`, "utf8");
process.stdout.write(`已写入 ${trace.id}：${trace.events.length} 个事件，${trace.snapshots.length} 份快照；保护文件未改动；验证目录保留：${fixture}\n`);
