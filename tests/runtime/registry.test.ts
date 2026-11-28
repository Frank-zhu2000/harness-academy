import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import type { RunScope } from "@harness/core";
import { createFileTools, createLesson02Model, createRegistryExecutor, createRuntime, createToolRegistry, ToolInputError } from "@harness/runtime";

const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } };
const signal = new AbortController().signal;

const tool = {
  definition: { name: "echo", description: "回显", inputSchema: { type: "object" } },
  effect: "read" as const,
  parse: (input: unknown) => {
    if (!input || typeof input !== "object" || !Object.hasOwn(input, "value")) throw new ToolInputError("需要 value");
    return { value: "ok" };
  },
  run: () => Promise.resolve("内容"),
};

it("拒绝同名工具，避免后注册者覆盖", () => {
  expect(() => createToolRegistry([tool, tool])).toThrow(/重复/);
});

it("定义和工具查找结果都是隔离副本", () => {
  const registry = createToolRegistry([tool]);
  const definitions = registry.definitions();
  const first = definitions.at(0);
  if (!first) throw new Error("缺少工具定义");
  first.description = "修改副本";
  expect(registry.definitions()[0]?.description).toBe("回显");
  expect(registry.get("echo")).toBe(tool);
  expect(registry.get("missing")).toBeUndefined();
});

it("未知工具、参数失败和 handler 异常都保留原调用 ID", async () => {
  const failing = { ...tool, definition: { ...tool.definition, name: "failing" }, parse: () => ({}), run: () => Promise.reject(new Error("private detail")) };
  const registry = createToolRegistry([tool, failing]);
  const executor = createRegistryExecutor(registry);
  const unknown = await executor.execute({ id: "unknown-call", name: "missing", arguments: {} }, scope, signal);
  expect(unknown).toMatchObject({ callId: "unknown-call", isError: true });
  expect(unknown.content).toContain("UNKNOWN_TOOL");
  const invalid = await executor.execute({ id: "bad-call", name: "echo", arguments: {} }, scope, signal);
  expect(invalid).toMatchObject({ callId: "bad-call", isError: true });
  expect(invalid.content).toContain("INVALID_ARGUMENTS");
  const failed = await executor.execute({ id: "failed-call", name: "failing", arguments: {} }, scope, signal);
  expect(failed).toMatchObject({ callId: "failed-call", isError: true, content: "TOOL_ERROR：工具执行失败" });
});

it("第二课登记 read_file 和 list_dir，并限制输出大小", async () => {
  const root = await mkdtemp(path.resolve(".verification/registry-"));
  await mkdir(path.join(root, "nested"));
  await writeFile(path.join(root, "request.md"), "需求内容", "utf8");
  await writeFile(path.join(root, "long.md"), "你".repeat(10_000), "utf8");
  const tools = createFileTools(root, { includeListDir: true });
  expect(tools.definitions().map(entry => entry.name)).toEqual(["read_file", "list_dir"]);
  const listing = await tools.execute({ id: "list", name: "list_dir", arguments: { path: "." } }, scope, signal);
  expect(listing).toMatchObject({ callId: "list", isError: false });
  expect(listing.content).toContain("file\trequest.md");
  const long = await tools.execute({ id: "long", name: "read_file", arguments: { path: "long.md" } }, scope, signal);
  expect(long.isError).toBe(false);
  expect(long.content).toContain("输出已截断");
  expect(Buffer.byteLength(long.content)).toBeLessThanOrEqual(16 * 1024);
});

it("第二课真实循环记录每个工具请求和结果的原始调用 ID", async () => {
  const root = await mkdtemp(path.resolve(".verification/registry-runtime-"));
  const workspace = path.join(root, "workspace");
  const state = path.join(root, "state");
  await mkdir(workspace);
  await mkdir(state);
  await writeFile(path.join(workspace, "request.md"), "第二课真实运行内容", "utf8");
  const runtime = createRuntime({ workspace, stateDir: state, lessonId: "lesson-02", model: createLesson02Model() });
  await expect(runtime.run("列目录并读取需求", "readonly")).resolves.toMatchObject({ status: "completed" });
  const recording = runtime.recording();
  const requested = recording.events.filter(event => event.type === "tool.requested");
  const finished = recording.events.filter(event => event.type === "tool.finished");
  expect(requested.map(event => event.type === "tool.requested" ? [event.payload.call.id, event.payload.call.name] : [])).toEqual([
    ["list-root", "list_dir"],
    ["read-request", "read_file"],
  ]);
  expect(finished.map(event => event.type === "tool.finished" ? event.payload.callId : "")).toEqual(["list-root", "read-request"]);
  expect(recording.snapshots[1]?.messages.filter(message => message.role === "tool").map(message => message.toolCallId)).toEqual(["list-root", "read-request"]);
  expect(recording.snapshots[1]?.tools.map(definition => definition.name)).toEqual(["read_file", "list_dir"]);
});
