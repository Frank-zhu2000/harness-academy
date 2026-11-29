import { access, mkdir, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { parseTrace, type ToolCall } from "@harness/contracts";
import type { ModelResponse } from "@harness/core";
import { createRuntime, createScriptedModel } from "@harness/runtime";
import { makeTrace } from "../helpers/trace.js";

const items = ["读取 request.md", "经单次审批写入 hello.ts", "读回核对，不执行文件"];
const updatePlan: ToolCall = { id: "update-plan", name: "update_plan", arguments: { items } };
const submitPlan: ToolCall = { id: "submit-plan", name: "submit_plan", arguments: {} };
const writeHello: ToolCall = { id: "write-hello", name: "write_file", arguments: { path: "hello.ts", content: "批准后的文件内容" } };
const calls = [updatePlan, submitPlan, writeHello];
const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };

async function fixture(toolCalls: ToolCall[], decisions: ("allow" | "deny")[]) {
  const root = await mkdtemp(path.resolve(".verification/planning-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  process.stdout.write(`计划测试目录保留：${root}\n`);
  const requests: { kind: string; summary: string }[] = [];
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-03", model: createScriptedModel([
    { message: { id: "planning", role: "assistant", source: "model", content: "", toolCalls }, finish: "tools", usage },
    { message: { id: "done", role: "assistant", source: "model", content: "依据实际结果回答" }, finish: "complete", usage },
  ]), approval: { decide: request => {
    requests.push({ kind: request.kind, summary: request.summary });
    return Promise.resolve({ decision: decisions.shift() ?? "deny", reason: "本次明确选择" });
  } } });
  return { runtime, workspace, requests };
}

it("批准计划只切换 normal，后续写文件仍单独询问且可拒绝", async () => {
  const { runtime, workspace, requests } = await fixture(calls, ["allow", "deny"]);
  await runtime.run("先计划后写入", "plan");
  expect(requests.map(request => request.kind)).toEqual(["plan", "tool"]);
  for (const item of items) expect(requests[0]?.summary).toContain(item);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
  const plans = runtime.recording().events.filter(event => event.type === "plan.updated");
  expect(plans.map(event => event.type === "plan.updated" ? event.payload.status : "")).toEqual(["draft", "approved"]);
  expect(runtime.recording().events.find(event => event.type === "tool.finished" && event.payload.callId === "write-hello"))
    .toMatchObject({ payload: { denied: true, isError: true } });
});

it("分别批准计划和写入后才产生文件，记录通过因果校验", async () => {
  const { runtime, workspace, requests } = await fixture(calls, ["allow", "allow"]);
  await runtime.run("批准两次操作", "plan");
  expect(await readFile(path.join(workspace, "hello.ts"), "utf8")).toBe("批准后的文件内容");
  expect(requests.map(request => request.kind)).toEqual(["plan", "tool"]);
  const recording = runtime.recording();
  expect(() => parseTrace({ ...makeTrace(), snapshots: recording.snapshots,
    events: recording.events.map(event => ({ ...event, anchorId: null })),
  })).not.toThrow();
});

it("拒绝计划保持只读，相同计划换调用 ID 不能重新询问", async () => {
  const retry = { id: "submit-again", name: "submit_plan", arguments: {} };
  const { runtime, workspace, requests } = await fixture([updatePlan, submitPlan, retry, writeHello], ["deny", "allow"]);
  await runtime.run("计划尚未批准", "plan");
  expect(requests.map(request => request.kind)).toEqual(["plan"]);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
  const results = runtime.recording().events.filter(event => event.type === "tool.finished");
  const retried = results.find(event => event.payload.callId === "submit-again");
  expect(retried?.payload.denied).toBe(true);
  expect(retried?.payload.content).toContain("PREVIOUSLY_DENIED");
  expect(results.at(-1)?.payload.denied).toBe(true);
  expect(results.at(-1)?.payload.content).toContain("READONLY");
});

it("readonly 模式不能通过计划审批变成可写", async () => {
  const { runtime, workspace, requests } = await fixture(calls, ["allow", "allow"]);
  await runtime.run("只允许调查", "readonly");
  expect(requests).toEqual([]);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
});

it("无计划或无效条目不能进入审批", async () => {
  const { runtime, requests } = await fixture([
    { id: "empty", name: "submit_plan", arguments: {} },
    { id: "bad", name: "update_plan", arguments: { items: ["", 3] } },
  ], ["allow"]);
  await runtime.run("先提供完整计划", "plan");
  expect(requests).toEqual([]);
  const results = runtime.recording().events.filter(event => event.type === "tool.finished");
  expect(results).toMatchObject([{ payload: { isError: true } }, { payload: { isError: true } }]);
  expect(results[0]?.payload.content).toContain("PLAN_REQUIRED");
  expect(results[1]?.payload.content).toContain("INVALID_ARGUMENTS");
});

it("取消计划审批后不会在运行终止之后追加计划事件", async () => {
  const { workspace } = await fixture([], []);
  const stateDir = path.join(path.dirname(workspace), "state");
  const controller = new AbortController();
  let entered: (() => void) | undefined;
  const pending = new Promise<void>(resolve => { entered = resolve; });
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-03", signal: controller.signal, model: createScriptedModel([
    { message: { id: "m", role: "assistant", source: "model", content: "", toolCalls: calls.slice(0, 2) }, finish: "tools", usage },
  ]), approval: { decide: () => { entered?.(); return new Promise(() => {}); } } });
  const running = runtime.run("计划待确认", "plan");
  await Promise.race([pending, running.then(() => { throw new Error("审批前运行已经终止"); })]);
  controller.abort();
  expect((await running).status).toBe("cancelled");
  const recording = runtime.recording();
  expect(recording.events.at(-1)?.type).toBe("run.finished");
  expect(() => parseTrace({ ...makeTrace(), snapshots: recording.snapshots,
    events: recording.events.map(event => ({ ...event, anchorId: null })),
  })).not.toThrow();
});
