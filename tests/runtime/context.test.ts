import { expect, it, vi } from "vitest";
import type { Message } from "@harness/contracts";
import type { ModelPort, ModelResponse, RunScope } from "@harness/core";
import { createContextPreparation, createRecorder } from "@harness/runtime";

const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
function messages(): Message[] {
  return [
    { id: "s", role: "system", source: "instruction", content: "规则" },
    { id: "user", role: "user", source: "user", content: "当前任务" },
    { id: "old", role: "assistant", source: "model", content: "旧分析".repeat(9000) },
    { id: "recent-1", role: "assistant", source: "model", content: "近期记录 1" },
    { id: "recent-2", role: "assistant", source: "model", content: "近期记录 2" },
  ];
}
function setup(model: ModelPort, signal = new AbortController().signal) {
  const recorder = createRecorder();
  const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } };
  const prepare = createContextPreparation({ model, recorder, scope, signal, tools: [] });
  return { recorder, scope, prepare };
}
function summary(content = "完成此前调查"): ModelResponse {
  return { message: { id: "summary-response", role: "assistant", source: "model", content }, usage, finish: "complete" };
}

it("摘要使用同一预算和取消信号，记录 summary 请求及前后不可变快照", async () => {
  const controller = new AbortController();
  const complete = vi.fn<ModelPort["complete"]>((request, signal) => {
    expect(request.purpose).toBe("summary");
    expect(request.tools).toEqual([]);
    expect(request.messages.at(-1)?.content).toContain("旧分析");
    expect(signal.aborted).toBe(false);
    return Promise.resolve(summary());
  });
  const { prepare, recorder, scope } = setup({ complete }, controller.signal);
  const source = messages();
  const original = structuredClone(source);
  const after = await prepare(source);
  expect(scope.budget.remaining).toBe(39);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(source).toEqual(original);
  const recording = recorder.read();
  const request = recording.events.find(event => event.type === "model.requested");
  expect(request?.payload.purpose).toBe("summary");
  const change = recording.events.find(event => event.type === "context.changed");
  expect(change?.payload.strategy).toBe("summarize");
  const before = recording.snapshots.find(snapshot => snapshot.id === change?.payload.beforeSnapshotId);
  const storedAfter = recording.snapshots.find(snapshot => snapshot.id === change?.payload.afterSnapshotId);
  expect(before?.messages).toEqual(original);
  expect(storedAfter?.messages).toEqual(after);
  after.forEach(message => { message.content = "变更返回值"; });
  expect(recorder.read()).toEqual(recording);
});

it("预算耗尽和必要内容超限都不创建摘要请求", async () => {
  const complete = vi.fn<ModelPort["complete"]>(() => Promise.resolve(summary()));
  const exhausted = setup({ complete });
  exhausted.scope.budget.remaining = 0;
  await expect(exhausted.prepare(messages())).rejects.toMatchObject({ code: "REQUEST_BUDGET" });
  const oversized = setup({ complete });
  await expect(oversized.prepare(messages().slice(0, 3))).rejects.toMatchObject({ code: "CONTEXT_LIMIT" });
  expect(complete).not.toHaveBeenCalled();
});

it("摘要取消立即终止，即使适配器忽略 signal 也不产生迟到事件", async () => {
  const controller = new AbortController();
  let resolve: ((response: ModelResponse) => void) | undefined;
  const model: ModelPort = { complete(_request, signal) {
    expect(signal.aborted).toBe(false);
    controller.abort();
    expect(signal.aborted).toBe(true);
    return new Promise(done => { resolve = done; });
  } };
  const { prepare, recorder } = setup(model, controller.signal);
  await expect(prepare(messages())).rejects.toThrow();
  const before = recorder.read();
  resolve?.(summary());
  await new Promise(done => setTimeout(done, 0));
  expect(recorder.read()).toEqual(before);
  expect(before.events.map(event => event.type)).toEqual(["model.requested"]);
});

it("摘要失败不泄漏原始错误，也不伪造成功或上下文变更", async () => {
  const { prepare, recorder } = setup({ complete: () => Promise.reject(new Error("secret-provider-detail")) });
  await expect(prepare(messages())).rejects.toMatchObject({ code: "SUMMARY_FAILED" });
  expect(recorder.read().events.map(event => event.type)).toEqual(["model.requested"]);
  expect(JSON.stringify(recorder.read())).not.toContain("secret-provider-detail");
});

it("拒绝摘要模型发出工具调用，不执行工具或消费第二次请求", async () => {
  const { prepare, recorder, scope } = setup({ complete: () => Promise.resolve({ ...summary(), finish: "tools", message: {
    id: "bad-summary", role: "assistant", source: "model", content: "", toolCalls: [{ id: "x", name: "write_file", arguments: {} }],
  } }) });
  await expect(prepare(messages())).rejects.toMatchObject({ code: "SUMMARY_FAILED" });
  expect(scope.budget.remaining).toBe(39);
  expect(recorder.read().events.map(event => event.type)).toEqual(["model.requested"]);
});

it("摘要最多等待 30 秒，忽略取消的适配器也会结束等待", async () => {
  vi.useFakeTimers();
  try {
    const { prepare, recorder, scope } = setup({ complete: () => new Promise(() => undefined) });
    const pending = prepare(messages()).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await pending).toMatchObject({ code: "MODEL_TIMEOUT" });
    expect(scope.budget.remaining).toBe(39);
    expect(recorder.read().events.map(event => event.type)).toEqual(["model.requested"]);
  } finally { vi.useRealTimers(); }
});

it("摘要后的工作集再次准备不会重新摘要，提前取消不请求模型", async () => {
  const complete = vi.fn<ModelPort["complete"]>(() => Promise.resolve(summary()));
  const { prepare } = setup({ complete });
  const after = await prepare(messages());
  expect(await prepare(after)).toEqual(after);
  expect(complete).toHaveBeenCalledTimes(1);
  await expect(setup({ complete }, AbortSignal.abort()).prepare(messages())).rejects.toThrow();
  expect(complete).toHaveBeenCalledTimes(1);
});
