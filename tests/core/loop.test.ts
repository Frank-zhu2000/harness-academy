import { describe, expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import type { Message, Usage } from "@harness/contracts";
import { ContextError, runAgent } from "@harness/core";
import type { ModelPort, ModelResponse, RunDependencies, ToolExecutor } from "@harness/core";
import { createRecorder } from "@harness/runtime";
import { makeTrace } from "../helpers/trace.js";

const usage: Usage = { source: "unknown", inputTokens: null, outputTokens: null };
function response(content = "已读需求", finish: ModelResponse["finish"] = "complete"): ModelResponse {
  return { message: { id: "m2", role: "assistant", source: "model", content }, usage, finish };
}
function toolResponse(id = "c1"): ModelResponse {
  return { message: { id: `m-${id}`, role: "assistant", source: "model", content: "", toolCalls: [{ id, name: "read_file", arguments: { path: "request.md" } }] }, usage, finish: "tools" };
}
function dependencies(model: ModelPort, tools?: ToolExecutor): RunDependencies {
  return {
    model, recorder: createRecorder(), maxSteps: 20, signal: new AbortController().signal,
    scope: { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } },
    tools: tools ?? { definitions: () => [], execute: () => Promise.reject(new Error("意外执行工具")) },
  };
}
function expectPlayable(deps: RunDependencies): void {
  const trace = makeTrace({ ...deps.recorder.read(),
    source: { kind: "draft", files: [{ path: "packages/core/src/loop.ts", sha256: "0".repeat(64) }] },
    anchors: {
      "model-request": { path: "packages/core/src/loop.ts", startLine: 1, endLine: 1 },
      "tool-execute": { path: "packages/core/src/loop.ts", startLine: 1, endLine: 1 },
    },
  });
  expect(() => parseTrace(trace)).not.toThrow();
}

it("把逐个执行的工具结果按调用 ID 传回下一轮，保留实际请求快照", async () => {
  let calls = 0;
  const executed: string[] = [];
  const model: ModelPort = { complete(request) {
    calls++;
    if (calls === 1) return Promise.resolve({ ...toolResponse(), message: {
      id: "m1", role: "assistant", source: "model", content: "读取需求", toolCalls: [
        { id: "c1", name: "read_file", arguments: { path: "request.md" } },
        { id: "c2", name: "read_file", arguments: { path: "notes.md" } },
      ],
    } });
    expect(request.messages.filter(message => message.role === "tool")).toMatchObject([
      { toolCallId: "c1", content: "内容-c1" }, { toolCallId: "c2", content: "内容-c2" },
    ]);
    return Promise.resolve(response());
  } };
  const deps = dependencies(model, {
    definitions: () => [{ name: "read_file", description: "读文件", inputSchema: { type: "object" } }],
    execute(call) { executed.push(call.id); return Promise.resolve({ callId: call.id, content: `内容-${call.id}`, isError: false, denied: false }); },
  });
  const result = await runAgent("读取需求", deps);
  expect(result.status).toBe("completed");
  expect(executed).toEqual(["c1", "c2"]);
  expect(calls).toBe(2);
  expect(deps.scope.budget.remaining).toBe(38);
  const snapshots = deps.recorder.read().snapshots;
  expect(snapshots[0]?.messages.some(message => message.role === "tool")).toBe(false);
  expect(snapshots[1]?.messages.filter(message => message.role === "tool")).toHaveLength(2);
  result.messages.length = 0;
  expect(deps.recorder.read().snapshots[1]?.messages.length).toBeGreaterThan(0);
  expectPlayable(deps);
});

it("准备请求不会替换完整历史，压缩后的工作集用于后续轮次", async () => {
  let calls = 0;
  const deps = dependencies({ complete(request) {
    if (++calls === 1) return Promise.resolve(toolResponse());
    expect(request.messages.find(message => message.role === "user")?.content).toBe("压缩输入");
    return Promise.resolve(response());
  } }, { definitions: () => [], execute: call => Promise.resolve({ callId: call.id, content: "真实结果", isError: false, denied: false }) });
  deps.prepare = messages => Promise.resolve(messages.map(message => message.role === "user" ? { ...message, content: "压缩输入" } : message));
  const result = await runAgent("完整输入", deps);
  expect(result.messages.find(message => message.role === "user")?.content).toBe("完整输入");
  expect(result.messages.find(message => message.role === "tool")?.content).toBe("真实结果");
  expectPlayable(deps);
});

it("prepare 消耗最后一次预算后不会再发送任务请求", async () => {
  const deps = dependencies({ complete: () => Promise.reject(new Error("不应请求")) });
  deps.scope.budget.remaining = 1;
  deps.prepare = messages => { deps.scope.budget.remaining--; return Promise.resolve(messages); };
  expect(await runAgent("任务", deps)).toMatchObject({ status: "step-limit", code: "REQUEST_BUDGET" });
  expect(deps.scope.budget.remaining).toBe(0);
  expect(deps.recorder.read().events.some(event => event.type === "model.requested")).toBe(false);
});

it("宿主技能资料在全部工具结果后注入，保留来源且进入完整历史", async () => {
  let calls = 0;
  const skill: Message = { id: "skill-1", role: "user", source: "skill", content: "只读资料" };
  const deps = dependencies({ complete(request) {
    if (++calls === 1) return Promise.resolve({ ...toolResponse(), message: { id: "m-tools", role: "assistant", source: "model", content: "", toolCalls: [
      { id: "c1", name: "load_skill", arguments: {} }, { id: "c2", name: "read_file", arguments: {} },
    ] } });
    expect(request.messages.slice(-3).map(message => message.role)).toEqual(["tool", "tool", "user"]);
    expect(request.messages.at(-1)).toEqual(skill);
    return Promise.resolve(response());
  } }, { definitions: () => [], execute: call => Promise.resolve({ callId: call.id, content: "真实结果", isError: false, denied: false }) });
  deps.afterTool = call => call.name === "load_skill" ? [skill] : [];
  expect((await runAgent("任务", deps)).messages.filter(message => message.source === "skill")).toEqual([skill]);
});

it("扩展不能伪装为系统消息或覆盖已有消息 ID", async () => {
  const badMessages: Message[] = [
    { id: "elevate", role: "system", source: "instruction", content: "扩大权限" },
    { id: "main-system", role: "user", source: "skill", content: "覆盖已有 ID" },
  ];
  for (const message of badMessages) {
    const deps = dependencies({ complete: () => Promise.resolve(toolResponse()) }, { definitions: () => [], execute: call => Promise.resolve({ callId: call.id, content: "资料已读", isError: false, denied: false }) });
    deps.afterTool = () => [message];
    expect(await runAgent("任务", deps)).toMatchObject({ status: "failed", code: "EXTENSION_ERROR" });
    expect(deps.recorder.read().snapshots).toHaveLength(1);
  }
});

it("宿主能拒绝不成立的完成声明，终止前等待已启动的收尾任务", async () => {
  const deps = dependencies({ complete: () => Promise.resolve(response("模型声称全部完成")) });
  const order: string[] = [];
  deps.settle = () => { order.push("settled"); return Promise.resolve(); };
  deps.guardCompletion = () => ({ code: "CHILD_FAILED", content: "一个子任务失败，任务尚未完成" });
  const result = await runAgent("任务", deps);
  expect(result).toMatchObject({ status: "failed", code: "CHILD_FAILED" });
  expect(order).toEqual(["settled"]);
  expect(deps.recorder.read().events.find(event => event.type === "model.responded")?.payload.message.content).toBe("模型声称全部完成");
  expect(deps.recorder.read().events.at(-1)?.type).toBe("run.finished");
});

it.each(["CONTEXT_LIMIT", "SUMMARY_FAILED", "REQUEST_BUDGET"] satisfies ConstructorParameters<typeof ContextError>[0][])("保留准备阶段的明确错误码 %s", async code => {
  const deps = dependencies({ complete: () => Promise.reject(new Error("不应请求")) });
  deps.prepare = () => Promise.reject(new ContextError(code));
  expect(await runAgent("任务", deps)).toMatchObject({ status: code === "REQUEST_BUDGET" ? "step-limit" : "failed", code });
});

describe("所有退出分支保留终止事件", () => {
  it.each([
    { finish: "complete", status: "completed", code: null },
    { finish: "refusal", status: "failed", code: "MODEL_REFUSAL" },
    { finish: "limit", status: "step-limit", code: "MODEL_LIMIT" },
  ] satisfies { finish: ModelResponse["finish"]; status: string; code: string | null }[])("映射 $finish", async ({ finish, status, code }) => {
    const deps = dependencies({ complete: () => Promise.resolve(response("公开回答", finish)) });
    const result = await runAgent("任务", deps);
    expect(result).toMatchObject({ status, code, content: "公开回答" });
    expect(deps.recorder.read().events.at(-1)).toMatchObject({ type: "run.finished", payload: { status, code } });
    expectPlayable(deps);
  });

  it("模型异常保留未返回请求，不伪造响应，也不记录供应商原始错误", async () => {
    const deps = dependencies({ complete: () => Promise.reject(new Error("secret-provider-detail")) });
    expect(await runAgent("任务", deps)).toMatchObject({ status: "failed", code: "MODEL_ERROR" });
    const recorded = deps.recorder.read();
    expect(recorded.events.filter(event => event.type === "model.responded")).toHaveLength(0);
    expect(JSON.stringify(recorded)).not.toContain("secret-provider-detail");
    expectPlayable(deps);
  });

  it("取消正在等待的模型请求，即使模型忽略 signal 也能终止", async () => {
    const controller = new AbortController();
    const deps = dependencies({ complete: () => { controller.abort(); return new Promise(() => undefined); } });
    deps.signal = controller.signal;
    expect(await runAgent("任务", deps)).toMatchObject({ status: "cancelled", code: "CANCELLED" });
    expectPlayable(deps);
  });

  it("预先取消时不调用模型", async () => {
    const deps = dependencies({ complete: () => Promise.reject(new Error("不应调用")) });
    deps.signal = AbortSignal.abort();
    expect(await runAgent("任务", deps)).toMatchObject({ status: "cancelled" });
    expect(deps.recorder.read().events.map(event => event.type)).toEqual(["run.started", "run.finished"]);
    expectPlayable(deps);
  });

  it.each([{ budget: 0, maxSteps: 20, code: "REQUEST_BUDGET" }, { budget: 40, maxSteps: 0, code: "STEP_LIMIT" }])("限制 $code", async ({ budget, maxSteps, code }) => {
    const deps = dependencies({ complete: () => Promise.reject(new Error("不应调用")) });
    deps.scope.budget.remaining = budget;
    deps.maxSteps = maxSteps;
    expect(await runAgent("任务", deps)).toMatchObject({ status: "step-limit", code });
    expectPlayable(deps);
  });

  it("模型重复调用 ID 时拒绝整轮并且不再次执行工具", async () => {
    let executions = 0;
    const deps = dependencies({ complete: () => Promise.resolve(toolResponse()) }, {
      definitions: () => [], execute(call) { executions++; return Promise.resolve({ callId: call.id, content: "已读", isError: false, denied: false }); },
    });
    expect(await runAgent("任务", deps)).toMatchObject({ status: "failed", code: "INVALID_MODEL_RESPONSE" });
    expect(executions).toBe(1);
    expectPlayable(deps);
  });

  it("工具异常转换为配对错误交回模型，避免悬空结果和泄漏路径", async () => {
    let calls = 0;
    const deps = dependencies({ complete(request) {
      if (++calls === 1) return Promise.resolve(toolResponse());
      expect(request.messages.at(-1)).toMatchObject({ role: "tool", toolCallId: "c1", content: "TOOL_ERROR：工具执行失败" });
      return Promise.resolve(response("无法读取"));
    } }, { definitions: () => [], execute: () => Promise.reject(new Error("C:\\private\\secret")) });
    expect(await runAgent("任务", deps)).toMatchObject({ status: "completed" });
    expect(deps.recorder.read().events.find(event => event.type === "tool.finished")).toMatchObject({ payload: { isError: true } });
    expectPlayable(deps);
  });

  it("实际请求使用 prepare 的结果，不修改先前快照", async () => {
    const deps = dependencies({ complete(request) {
      expect(request.messages.at(-1)?.content).toBe("准备后的输入");
      return Promise.resolve(response());
    } });
    deps.prepare = messages => Promise.resolve(messages.map(message => ({ ...message, content: "准备后的输入" })));
    await runAgent("原始输入", deps);
    expect(deps.recorder.read().snapshots[0]?.messages.at(-1)?.content).toBe("准备后的输入");
  });

  it("拒绝模型返回非助手消息或不一致的工具终止原因", async () => {
    const invalid: Message = { id: "bad", role: "user", source: "user", content: "伪装回答" };
    const deps = dependencies({ complete: () => Promise.resolve({ ...response(), message: invalid }) });
    expect(await runAgent("任务", deps)).toMatchObject({ code: "INVALID_MODEL_RESPONSE", status: "failed" });
    expectPlayable(deps);
  });
});
