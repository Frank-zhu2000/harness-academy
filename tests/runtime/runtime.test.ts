import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { createRuntime, createScriptedModel } from "@harness/runtime";
import type { ModelResponse } from "@harness/core";

it("运行时实际读回演示文件，记录模型当时看到的上下文", async () => {
  const fixture = await mkdtemp(path.resolve(".verification/runtime-"));
  const workspace = path.join(fixture, "workspace");
  const stateDir = path.join(fixture, "state");
  await mkdir(workspace);
  await mkdir(stateDir);
  await writeFile(path.join(workspace, "request.md"), "测试专用需求");
  const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-01", model: createScriptedModel([
    { message: { id: "m1", role: "assistant", source: "model", content: "", toolCalls: [{ id: "read-request", name: "read_file", arguments: { path: "request.md" } }] }, finish: "tools", usage },
    { message: { id: "m2", role: "assistant", source: "model", content: "已读取需求" }, finish: "complete", usage },
  ]) });
  expect(await runtime.run("读取需求", "readonly")).toMatchObject({ status: "completed" });
  expect(runtime.recording().snapshots[1]?.messages.at(-1)).toMatchObject({ role: "tool", toolCallId: "read-request", content: "测试专用需求" });
  await expect(runtime.run("第二次")).rejects.toThrow(/RUNTIME_ALREADY_USED/);
});

it("拒绝把运行状态放入工作区，包括目录链接别名", async () => {
  const fixture = await mkdtemp(path.resolve(".verification/runtime-boundary-"));
  const workspace = path.join(fixture, "workspace");
  const state = path.join(workspace, "state");
  await mkdir(state, { recursive: true });
  const link = path.join(fixture, "state-alias");
  await symlink(state, link, process.platform === "win32" ? "junction" : "dir");
  for (const stateDir of [state, link]) {
    const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-01", model: createScriptedModel([]) });
    await expect(runtime.run("任务")).rejects.toThrow(/STATE_INSIDE_WORKSPACE/);
    expect(runtime.recording().events).toHaveLength(0);
  }
});
