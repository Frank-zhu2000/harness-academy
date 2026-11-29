import { access, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { parseTrace } from "@harness/contracts";
import type { ApprovalRequest, ToolCall } from "@harness/contracts";
import type { ApprovalPort, ModelResponse, RunScope } from "@harness/core";
import { approvalDigest, createFileRuntimeTools, createPolicyExecutor, createRecorder, createRegistryExecutor, createRuntime, createScriptedModel, createToolRegistry } from "@harness/runtime";
import { makeTrace } from "../helpers/trace.js";

const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
const write: ToolCall = { id: "write-1", name: "write_file", arguments: { path: "hello.ts", content: 'console.log("你好！");\n' } };

async function fixture() {
  const root = await mkdtemp(path.resolve(".verification/permissions-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  const outside = path.join(root, "outside");
  await Promise.all([mkdir(workspace), mkdir(stateDir), mkdir(outside)]);
  process.stdout.write(`权限测试目录保留：${root}\n`);
  return { workspace, stateDir, outside };
}

function model(calls: ToolCall[]) {
  return createScriptedModel([
    { message: { id: "m1", role: "assistant", source: "model", content: "", toolCalls: calls }, finish: "tools", usage },
    { message: { id: "m2", role: "assistant", source: "model", content: "检查实际工具结果" }, finish: "complete", usage },
  ]);
}

it.each(["plan", "readonly"] as const)("%s 模式硬性禁止写入且不弹审批", async mode => {
  const dirs = await fixture();
  let prompts = 0;
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]), approval: { decide: () => {
    prompts += 1;
    return Promise.resolve({ decision: "allow", reason: "测试允许" });
  } } });
  await runtime.run("先调查", mode);
  await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
  const result = runtime.recording().events.find(event => event.type === "tool.finished");
  expect(result).toMatchObject({ payload: { callId: "write-1", isError: true, denied: true } });
  expect(result?.payload.content).toContain("READONLY");
  expect(prompts).toBe(0);
});

it("正常模式先展示具体路径和内容，再逐次批准写入", async () => {
  const dirs = await fixture();
  const requests: ApprovalRequest[] = [];
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]), approval: { decide: async request => {
    requests.push(request);
    await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
    return { decision: "allow", reason: "确认本次内容" };
  } } });
  await runtime.run("写入问候文件", "normal");
  expect(requests[0]).toMatchObject({ kind: "tool", callId: "write-1" });
  expect(requests[0]?.digest).toMatch(/^[0-9a-f]{64}$/u);
  expect(requests[0]?.summary).toContain("hello.ts");
  expect(requests[0]?.summary).toContain('console.log("你好！");');
  expect(runtime.recording().events.find(event => event.type === "tool.finished")).toMatchObject({ payload: { isError: false } });
  expect(await readFile(path.join(dirs.workspace, "hello.ts"), "utf8")).toBe('console.log("你好！");\n');
  expect(runtime.recording().events.map(event => event.type)).toEqual([
    "run.started", "model.requested", "model.responded", "tool.requested", "approval.requested", "approval.resolved",
    "tool.finished", "model.requested", "model.responded", "run.finished",
  ]);
});

it("拒绝后换调用 ID 不能再次询问同一写操作，新任务可重新确认", async () => {
  const dirs = await fixture();
  let prompts = 0;
  const approval: ApprovalPort = { decide: () => { prompts += 1; return Promise.resolve({ decision: "deny", reason: "保留文件" }); } };
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write, { ...write, id: "write-2", arguments: { ...write.arguments, path: "./hello.ts" } }]), approval });
  await runtime.run("写入", "normal");
  await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
  const results = runtime.recording().events.filter(event => event.type === "tool.finished");
  expect(results).toMatchObject([{ payload: { callId: "write-1", denied: true } }, { payload: { callId: "write-2", denied: true } }]);
  expect(results[1]?.payload.content).toContain("PREVIOUSLY_DENIED");
  expect(prompts).toBe(1);
  const next = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]), approval });
  await next.run("用户重新发起写入", "normal");
  expect(prompts).toBe(2);
});

it("没有审批适配器时默认拒绝写入", async () => {
  const dirs = await fixture();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]) });
  await runtime.run("写入", "normal");
  await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
  expect(runtime.recording().events.find(event => event.type === "approval.resolved")).toMatchObject({ payload: { decision: "deny" } });
});

it("越界、junction、非法参数和超大内容在审批前被拒绝", async () => {
  const dirs = await fixture();
  await symlink(dirs.outside, path.join(dirs.workspace, "escape"), process.platform === "win32" ? "junction" : "dir");
  let prompts = 0;
  const calls = [
    { ...write, id: "up", arguments: { path: "../outside/escape.txt", content: "x" } },
    { ...write, id: "absolute", arguments: { path: path.join(dirs.outside, "escape.txt"), content: "x" } },
    { ...write, id: "link", arguments: { path: "escape/new/deep/escape.txt", content: "x" } },
    { ...write, id: "bad-type", arguments: { path: "hello.ts", content: 3 } },
    { ...write, id: "huge", arguments: { path: "hello.ts", content: "x".repeat(256 * 1024 + 1) } },
  ];
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model(calls), approval: { decide: () => {
    prompts += 1; return Promise.resolve({ decision: "allow", reason: "测试允许" });
  } } });
  await runtime.run("写入", "normal");
  expect(prompts).toBe(0);
  expect(runtime.recording().events.filter(event => event.type === "tool.finished")).toHaveLength(5);
  expect(runtime.recording().events.filter(event => event.type === "tool.finished").every(event => event.type === "tool.finished" && event.payload.isError)).toBe(true);
  await expect(access(path.join(dirs.outside, "escape.txt"))).rejects.toThrow();
});

it("批准等待期间新出现的目录链接不能改变写入目标", async () => {
  const dirs = await fixture();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([{ ...write, arguments: { path: "new/hello.ts", content: "x" } }]),
    approval: { decide: async () => {
      await symlink(dirs.outside, path.join(dirs.workspace, "new"), process.platform === "win32" ? "junction" : "dir");
      return { decision: "allow", reason: "测试允许" };
    } } });
  await runtime.run("写入", "normal");
  await expect(access(path.join(dirs.outside, "hello.ts"))).rejects.toThrow();
  expect(runtime.recording().events.find(event => event.type === "tool.finished")).toMatchObject({ payload: { isError: true } });
});

it("审批超时按拒绝处理并取消适配器，晚到的允许不能写入", async () => {
  const dirs = await fixture();
  vi.useFakeTimers();
  try {
    let started: (() => void) | undefined;
    const entered = new Promise<void>(resolve => { started = resolve; });
    let adapterSignal: AbortSignal | undefined;
    let release: ((value: { decision: "allow"; reason: string }) => void) | undefined;
    const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]), approval: { decide: (_request, signal) => {
      adapterSignal = signal;
      started?.();
      return new Promise(resolve => { release = resolve; });
    } } });
    const running = runtime.run("写入", "normal");
    await Promise.race([entered, running.then(() => { throw new Error("运行在询问审批前结束"); })]);
    await vi.advanceTimersByTimeAsync(60_001);
    await running;
    release?.({ decision: "allow", reason: "已迟到" });
    expect(adapterSignal?.aborted).toBe(true);
    await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
    const resolved = runtime.recording().events.find(event => event.type === "approval.resolved");
    expect(resolved).toMatchObject({ payload: { decision: "deny" } });
    expect(resolved?.payload.reason).toContain("TIMEOUT");
  } finally { vi.useRealTimers(); }
});

it("取消正在等待的审批后无文件副作用，审批和工具事件完整结束", async () => {
  const dirs = await fixture();
  const controller = new AbortController();
  let entered: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { entered = resolve; });
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([write]), signal: controller.signal,
    approval: { decide: () => { entered?.(); return new Promise(() => {}); } } });
  const running = runtime.run("写入", "normal");
  await Promise.race([pending, running.then(() => { throw new Error("运行在询问审批前结束"); })]);
  controller.abort();
  expect((await running).status).toBe("cancelled");
  await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
  const events = runtime.recording().events;
  const approval = events.findIndex(event => event.type === "approval.resolved");
  const tool = events.findIndex(event => event.type === "tool.finished");
  expect(approval).toBeGreaterThan(0);
  expect(tool).toBeGreaterThan(approval);
  expect(events.at(-1)?.type).toBe("run.finished");
  expect(() => parseTrace({ ...makeTrace(), snapshots: runtime.recording().snapshots,
    events: events.map(event => ({ ...event, anchorId: null })),
  })).not.toThrow();
});

it("写入和读取使用相同的字节大小上限", async () => {
  const dirs = await fixture();
  await writeFile(path.join(dirs.workspace, "large.txt"), "a".repeat(256 * 1024 + 1));
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-03", model: model([
    { id: "read-large", name: "read_file", arguments: { path: "large.txt" } },
    { ...write, arguments: { path: "new.txt", content: "你".repeat(100_000) } },
  ]) });
  await runtime.run("检查文件限制", "normal");
  const results = runtime.recording().events.filter(event => event.type === "tool.finished");
  expect(results).toHaveLength(2);
  for (const result of results) {
    expect(result.payload.isError).toBe(true);
    expect(result.payload.content).toContain("FILE_TOO_LARGE");
  }
  await expect(access(path.join(dirs.workspace, "new.txt"))).rejects.toThrow();
});

it("同一写调用不能重放，不同调用要独立审批；已有文件批准后可替换", async () => {
  const dirs = await fixture();
  const requests: ApprovalRequest[] = [];
  const executor = createPolicyExecutor(createToolRegistry(createFileRuntimeTools(dirs.workspace, true, true)), {
    workspace: dirs.workspace, recorder: createRecorder(), approval: { decide: request => {
      requests.push(request); return Promise.resolve({ decision: "allow", reason: "确认本次写入" });
    } },
  });
  const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } };
  const signal = new AbortController().signal;
  await executor.execute(write, scope, signal);
  const replay = await executor.execute({ ...write, arguments: { path: "other.ts", content: "不应写入" } }, scope, signal);
  expect(replay.denied).toBe(true);
  expect(replay.content).toContain("CALL_REPLAY");
  await expect(access(path.join(dirs.workspace, "other.ts"))).rejects.toThrow();
  expect(await executor.execute({ ...write, id: "new-write", arguments: { path: "hello.ts", content: "第二次批准的内容" } }, scope, signal)).toMatchObject({ isError: false });
  expect(await readFile(path.join(dirs.workspace, "hello.ts"), "utf8")).toBe("第二次批准的内容");
  expect(requests.map(request => request.callId)).toEqual(["write-1", "new-write"]);
  expect(requests[0]?.digest).not.toBe(requests[1]?.digest);
});

it("审批期间修改原参数或模式会使批准失效", async () => {
  for (const change of ["arguments", "mode"] as const) {
    const dirs = await fixture();
    const call = structuredClone(write);
    const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } };
    const executor = createPolicyExecutor(createToolRegistry(createFileRuntimeTools(dirs.workspace, true, true)), {
      workspace: dirs.workspace, recorder: createRecorder(), approval: { decide: () => {
        if (change === "arguments") call.arguments.content = "已变更";
        else scope.mode = "plan";
        return Promise.resolve({ decision: "allow", reason: "只批准原始请求" });
      } },
    });
    const changed = await executor.execute(call, scope, new AbortController().signal);
    expect(changed.denied).toBe(true);
    expect(changed.content).toContain("APPROVAL_CHANGED");
    await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
  }
});

it("摘要排序所有嵌套键，但调用、内容、模式和工作区都分别绑定", () => {
  const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } };
  const call = { id: "a", name: "write_file", arguments: { path: "x", nested: { z: 1, a: [1, 2] }, content: "x" } };
  const digest = approvalDigest(call, scope, "/demo");
  expect(approvalDigest({ ...call, arguments: { content: "x", nested: { a: [1, 2], z: 1 }, path: "x" } }, scope, "/demo")).toBe(digest);
  for (const other of [{ ...call, id: "b" }, { ...call, arguments: { ...call.arguments, content: "y" } }]) expect(approvalDigest(other, scope, "/demo")).not.toBe(digest);
  expect(approvalDigest(call, { ...scope, mode: "plan" }, "/demo")).not.toBe(digest);
  expect(approvalDigest(call, scope, "/other")).not.toBe(digest);
});

it("未经策略的注册表入口不能执行写工具，子任务也不能获得写入审批", async () => {
  const dirs = await fixture();
  const registry = createToolRegistry(createFileRuntimeTools(dirs.workspace, true, true));
  const scope: RunScope = { agentId: "child", parentAgentId: "main", depth: 1, mode: "normal", budget: { remaining: 40 } };
  const signal = new AbortController().signal;
  expect(await createRegistryExecutor(registry).execute(write, scope, signal)).toMatchObject({ denied: true });
  let prompts = 0;
  const policy = createPolicyExecutor(registry, { workspace: dirs.workspace, recorder: createRecorder(), approval: { decide: () => {
    prompts += 1; return Promise.resolve({ decision: "allow", reason: "不能越过子任务限制" });
  } } });
  expect(await policy.execute(write, scope, signal)).toMatchObject({ denied: true });
  expect(prompts).toBe(0);
  await expect(access(path.join(dirs.workspace, "hello.ts"))).rejects.toThrow();
});
