import { access, mkdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import type { PublicTrace, ToolCall } from "@harness/contracts";
import type { ModelPort, ModelResponse } from "@harness/core";
import { createRuntime } from "@harness/runtime";
import { makeTrace } from "../helpers/trace.js";

async function fixture() {
  const root = await mkdtemp(path.resolve(".verification/runtime-06-"));
  const workspace = path.join(root, "workspace"); const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  return { workspace, stateDir };
}
const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
function answer(id: string, content: string, calls: ToolCall[] = []): ModelResponse {
  return { message: { id, role: "assistant", source: "model", content, ...(calls.length ? { toolCalls: calls } : {}) }, finish: calls.length ? "tools" : "complete", usage };
}
function expectPlayable(recording: ReturnType<ReturnType<typeof createRuntime>["recording"]>) {
  const anchors: PublicTrace["anchors"] = {};
  for (const event of recording.events) if (event.anchorId) anchors[event.anchorId] = { path: "packages/runtime/src/runtime-06.ts", startLine: 1, endLine: 1 };
  expect(() => parseTrace(makeTrace({ ...recording, source: { kind: "draft", files: [{ path: "packages/runtime/src/runtime-06.ts", sha256: "0".repeat(64) }] }, anchors }))).not.toThrow();
}

it("子任务独立上下文且没有写工具，父级 normal 不授予子级副作用", async () => {
  const dirs = await fixture(); let parentCalls = 0;
  const model: ModelPort = { complete(request) {
    const agent = request.messages[0]?.id ?? "";
    if (agent === "main-system") {
      if (++parentCalls === 1) return Promise.resolve(answer("parent-start", "", [{ id: "delegate", name: "delegate_tasks", arguments: { tasks: [{ id: "one", input: "只读调查" }] } }]));
      expect(request.messages.at(-1)?.content).toContain("completed");
      return Promise.resolve(answer("parent-end", "已经收集结果"));
    }
    expect(request.messages.some(message => message.content.includes("父级私有内容"))).toBe(false);
    expect(request.tools.map(tool => tool.name)).toEqual(["read_file", "list_dir", "check_links"]);
    if (!request.messages.some(message => message.role === "tool")) return Promise.resolve(answer("child-call", "", [
      { id: "child-write", name: "write_file", arguments: { path: "bad.txt", content: "不能写" } },
      { id: "child-recursion", name: "delegate_tasks", arguments: { tasks: [] } },
      { id: "child-memory", name: "remember", arguments: { text: "不能保存" } },
    ]));
    expect(request.messages.filter(message => message.role === "tool").map(message => message.content).join("\n")).toContain("DELEGATION_DEPTH");
    return Promise.resolve(answer("child-end", "已观察只读拒绝"));
  } };
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model });
  expect((await runtime.run("父级私有内容", "normal")).status).toBe("completed");
  await expect(access(path.join(dirs.workspace, "bad.txt"))).rejects.toThrow();
  await expect(access(path.join(dirs.stateDir, "memory.json"))).rejects.toThrow();
  expectPlayable(runtime.recording());
});

it("取消时先结束并收集子任务，根终止事件之后没有迟到事件", async () => {
  const dirs = await fixture(); const controller = new AbortController();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", signal: controller.signal, model: { complete(request) {
    if (request.messages[0]?.id === "main-system") return Promise.resolve(answer("parent", "", [{ id: "delegating", name: "delegate_tasks", arguments: { tasks: [{ id: "a", input: "A" }, { id: "b", input: "B" }] } }]));
    controller.abort(); return new Promise(() => undefined);
  } } });
  expect((await runtime.run("调查", "normal")).status).toBe("cancelled");
  const recording = runtime.recording();
  expect(recording.events.at(-1)).toMatchObject({ type: "run.finished", agentId: "main" });
  expect(recording.events.filter(event => event.type === "agent.started")).toHaveLength(2);
  expect(recording.events.filter(event => event.type === "agent.finished")).toHaveLength(2);
  await new Promise(resolve => setTimeout(resolve, 5)); expect(runtime.recording()).toEqual(recording);
  expectPlayable(recording);
});

it("子任务失败后，即使父模型说完成，宿主仍标记 CHILD_FAILED", async () => {
  const dirs = await fixture(); let calls = 0;
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: { complete(request) {
    if (request.messages[0]?.id !== "main-system") return Promise.reject(new Error("private-provider-error"));
    return Promise.resolve(++calls === 1 ? answer("start", "", [{ id: "delegate-fail", name: "delegate_tasks", arguments: { tasks: [{ id: "bad", input: "必需子任务" }] } }]) : answer("false-completion", "全部成功"));
  } } });
  expect(await runtime.run("任务", "normal")).toMatchObject({ status: "failed", code: "CHILD_FAILED" });
  expectPlayable(runtime.recording());
});

it("记忆确认后只进入新会话，当前系统与 memory 来源快照不回写", async () => {
  const dirs = await fixture(); let calls = 0;
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", approval: { decide: () => Promise.resolve({ decision: "allow", reason: "确认原文" }) }, model: { complete() {
    return Promise.resolve(++calls === 1 ? answer("remember", "", [{ id: "remember-call", name: "remember", arguments: { text: "文档使用相对链接" } }]) : answer("remembered", "检查结果"));
  } } });
  expect((await runtime.run("保存约定", "normal")).status).toBe("completed");
  const original = runtime.recording();
  expect(original.snapshots.flatMap(snapshot => snapshot.messages).some(message => message.source === "memory")).toBe(false);
  const next = createRuntime({ ...dirs, lessonId: "lesson-06", model: { complete(request) {
    expect(request.messages.filter(message => message.source === "memory").map(message => message.content)).toEqual(["文档使用相对链接"]);
    return Promise.resolve(answer("new-session", "已读取上次确认内容"));
  } } });
  expect((await next.run("继续", "normal")).status).toBe("completed");
  expect(runtime.recording()).toEqual(original);
  expectPlayable(original); expectPlayable(next.recording());
});

it("主子任务总请求不超过共享 40 次预算", async () => {
  const dirs = await fixture(); const steps = new Map<string, number>();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: { complete(request) {
    const agent = request.messages[0]?.id.replace(/-system$/u, "") ?? "main";
    const step = (steps.get(agent) ?? 0) + 1; steps.set(agent, step);
    if (agent === "main") return Promise.resolve(answer("budget-parent", "", [{ id: "budget-delegate", name: "delegate_tasks", arguments: { tasks: [{ id: "a", input: "持续只读调查" }, { id: "b", input: "持续只读调查" }] } }]));
    return Promise.resolve(answer(`${agent}-response-${step}`, "", [{ id: `${agent}-list-${step}`, name: "list_dir", arguments: { path: "." } }]));
  } } });
  expect(await runtime.run("预算检查", "normal")).toMatchObject({ status: "step-limit", code: "REQUEST_BUDGET" });
  expect(runtime.recording().events.filter(event => event.type === "model.requested")).toHaveLength(40);
  expectPlayable(runtime.recording());
});

it("记忆审批取消时先完成拒绝与提议收尾，再结束根运行", async () => {
  const dirs = await fixture(); const controller = new AbortController();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", signal: controller.signal,
    approval: { decide: () => { controller.abort(); return new Promise(() => undefined); } },
    model: { complete: () => Promise.resolve(answer("memory-cancel", "", [{ id: "memory-cancel-call", name: "remember", arguments: { text: "不应保存" } }])) },
  });
  expect((await runtime.run("确认时取消", "normal")).status).toBe("cancelled");
  const recording = runtime.recording(); expect(recording.events.at(-1)?.type).toBe("run.finished");
  expect(recording.events.filter(event => event.type === "memory.updated").map(event => event.payload.status)).toEqual(["proposed", "rejected"]);
  await new Promise(resolve => setTimeout(resolve, 5)); expect(runtime.recording()).toEqual(recording);
  await expect(access(path.join(dirs.stateDir, "memory.json"))).rejects.toThrow(); expectPlayable(recording);
});
