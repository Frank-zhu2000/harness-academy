import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseTrace } from "@harness/contracts";
import { createLesson02Model, createRuntime } from "@harness/runtime";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspace = path.join(root, "examples", "hello-workspace");
const output = path.join(root, "apps", "web", "public", "academy", "traces", "lesson-02-scripted.json");
const stateDir = path.join(root, ".verification", "lesson-02-state");
await mkdir(stateDir, { recursive: true });
const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-02", model: createLesson02Model() });
const result = await runtime.run("先列出工作区，再读取 request.md，说明工具调用与结果如何配对。当前只读，不生成或执行代码。", "readonly");
const recording = runtime.recording();
const sourceFiles = [
  "packages/core/src/loop.ts",
  "packages/runtime/src/tools/registry.ts",
  "packages/runtime/src/tools/files.ts",
  "packages/runtime/src/trace/recorder.ts",
  "packages/runtime/src/models/lesson-02.ts",
];
async function sourceAnchor(file: string, id: string) {
  const source = await readFile(path.join(root, file), "utf8");
  const line = source.split(/\r?\n/u).findIndex(entry => entry.includes(`@anchor ${id}：`));
  if (line < 0) throw new Error(`缺少源码锚点 ${id}：${file}`);
  return { path: file, startLine: line + 1, endLine: line + 1 };
}
const anchors = {
  "model-request": await sourceAnchor("packages/core/src/loop.ts", "model-request"),
  "tool-execute": await sourceAnchor("packages/core/src/loop.ts", "tool-execute"),
  "registry-execute": await sourceAnchor("packages/runtime/src/tools/registry.ts", "registry-execute"),
};
const trace = {
  schemaVersion: "1" as const,
  id: "lesson-02-scripted",
  lessonId: "lesson-02",
  title: "工具注册与稳定事件",
  capture: { mode: "scripted" as const, recordedAt: new Date().toISOString(), modelLabel: "Harness Academy scripted lesson 02", sanitized: true as const },
  source: { kind: "draft" as const, files: await Promise.all(sourceFiles.map(async file => ({
    path: file,
    sha256: createHash("sha256").update(await readFile(path.join(root, file))).digest("hex"),
  }))) },
  snapshots: recording.snapshots,
  anchors,
  events: recording.events,
};
if (result.status !== "completed") throw new Error(`第二课脚本运行未完成：${result.status}`);
parseTrace(trace);
await writeFile(output, `${JSON.stringify(trace, null, 2)}\n`, "utf8");
process.stdout.write(`已写入 ${path.relative(root, output)}，${recording.events.length} 个事件。\n`);
