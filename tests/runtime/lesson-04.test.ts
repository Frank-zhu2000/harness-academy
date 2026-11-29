import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { measureCharacters } from "@harness/core";
import { createLesson04Model, createRuntime, CONTEXT_WORKSPACE_INPUT, CONTEXT_WORKSPACE_NOTES } from "@harness/runtime";

it("第四课从真实读取到清理和摘要，原始结果与旧快照仍完整", async () => {
  const fixture = await mkdtemp(path.resolve(".verification/lesson-04-test-"));
  const workspace = path.join(fixture, "workspace");
  const stateDir = path.join(fixture, "state");
  await mkdir(workspace);
  await mkdir(stateDir);
  for (const [file, content] of Object.entries(CONTEXT_WORKSPACE_NOTES)) await writeFile(path.join(workspace, file), content);
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-04", model: createLesson04Model() });
  const result = await runtime.run(CONTEXT_WORKSPACE_INPUT, "readonly");
  expect(result.status).toBe("completed");
  const { events, snapshots } = runtime.recording();
  expect(events.filter(event => event.type === "context.changed").map(event => event.payload.strategy)).toEqual(["clear", "summarize"]);
  expect(events.filter(event => event.type === "model.requested").map(event => event.payload.purpose)).toEqual(["task", "task", "task", "summary", "task"]);
  const originalTool = result.messages.find(message => message.role === "tool");
  expect(originalTool?.content).toBe(CONTEXT_WORKSPACE_NOTES["notes-a.md"]);
  expect(snapshots.find(snapshot => snapshot.id === "main-request-2-snapshot")?.messages).toContainEqual(originalTool);
  const last = snapshots.find(snapshot => snapshot.id === "main-request-4-snapshot");
  expect(last?.messages.some(message => message.source === "summary")).toBe(true);
  expect(last?.messages.some(message => message.toolCallId === "context-read-1")).toBe(false);
  expect(last?.messages.filter(message => message.role === "tool").map(message => message.toolCallId)).toEqual(["context-read-2", "context-read-3"]);
  expect(last && measureCharacters(last.messages, last.tools)).toBeLessThanOrEqual(24_000);
  expect(events.some(event => event.type === "approval.requested")).toBe(false);
});

it("Git 在 Windows 检出 CRLF 后第四课仍可离线复现", async () => {
  const root = await mkdtemp(path.resolve(".verification/lesson-04-crlf-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  for (const [file, content] of Object.entries(CONTEXT_WORKSPACE_NOTES)) await writeFile(path.join(workspace, file), content.replaceAll("\n", "\r\n"));
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-04", model: createLesson04Model() });
  expect((await runtime.run(CONTEXT_WORKSPACE_INPUT, "readonly")).status).toBe("completed");
});

it("演示资料缺失或变化时不能用固定结尾冒充已完成", async () => {
  const fixture = await mkdtemp(path.resolve(".verification/lesson-04-missing-"));
  const stateDir = path.join(fixture, "state");
  const workspace = path.join(fixture, "workspace");
  await mkdir(stateDir);
  await mkdir(workspace);
  await writeFile(path.join(workspace, "notes-a.md"), "这不是附带演示记录");
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-04", model: createLesson04Model() });
  expect(await runtime.run(CONTEXT_WORKSPACE_INPUT, "readonly")).toMatchObject({ status: "failed", code: "MODEL_REFUSAL" });
});
