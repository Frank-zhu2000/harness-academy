import { expect, it, vi } from "vitest";
import type { RunResult, RunScope } from "@harness/core";
import { createRecorder, delegateTasks } from "@harness/runtime";

function scope(): RunScope { return { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } }; }
const completed = (content: string): RunResult => ({ status: "completed", content, code: null, messages: [] });

it("子任务深度 1、强制只读且共享同一个预算对象", async () => {
  const parent = scope(); parent.budget.remaining = 2;
  const scopes: RunScope[] = [];
  const result = await delegateTasks([{ id: "a", input: "查目录" }, { id: "b", input: "查文档" }], {
    parent, signal: new AbortController().signal, recorder: createRecorder(),
    runChild: child => { scopes.push(child); child.budget.remaining--; return Promise.resolve(completed(child.agentId)); },
  });
  expect(scopes.every(child => child.depth === 1 && child.mode === "readonly" && child.budget === parent.budget)).toBe(true);
  expect(parent.budget.remaining).toBe(0);
  expect(result.map(item => item.content)).toEqual(["main-a", "main-b"]);
});

it("最多并发 2，结果按输入顺序，事件按实际完成顺序", async () => {
  let active = 0; let maximum = 0;
  const releases = new Map<string, () => void>();
  const recorder = createRecorder();
  const pending = delegateTasks(["a", "b", "c"].map(id => ({ id, input: id })), {
    parent: scope(), signal: new AbortController().signal, recorder,
    runChild: child => { active++; maximum = Math.max(maximum, active); return new Promise(resolve => { releases.set(child.agentId, () => { active--; resolve(completed(child.agentId)); }); }); },
  });
  await vi.waitFor(() => { expect(releases.size).toBe(2); });
  releases.get("main-b")?.();
  await vi.waitFor(() => { expect(releases.has("main-c")).toBe(true); });
  releases.get("main-c")?.(); releases.get("main-a")?.();
  expect((await pending).map(item => item.content)).toEqual(["main-a", "main-b", "main-c"]);
  expect(maximum).toBe(2);
  expect(recorder.read().events.filter(event => event.type === "agent.finished").map(event => event.payload.childId)).toEqual(["main-b", "main-c", "main-a"]);
});

it("再次委派与重复 ID 在启动子任务前拒绝", async () => {
  const child = scope(); child.depth = 1; child.parentAgentId = "parent";
  const runChild = vi.fn(() => Promise.resolve(completed("不应执行")));
  const options = { parent: child, recorder: createRecorder(), signal: new AbortController().signal, runChild };
  await expect(delegateTasks([{ id: "a", input: "再次委派" }], options)).rejects.toThrow(/DELEGATION_DEPTH/u);
  await expect(delegateTasks([{ id: "a", input: "1" }, { id: "a", input: "2" }], { ...options, parent: scope() })).rejects.toThrow(/DELEGATION_INPUT/u);
  expect(runChild).not.toHaveBeenCalled();
});

it("单个子任务异常不伪装成功，不泄漏异常，也不中止另一个结果", async () => {
  const results = await delegateTasks([{ id: "a", input: "失败" }, { id: "b", input: "成功" }], {
    parent: scope(), recorder: createRecorder(), signal: new AbortController().signal,
    runChild: child => child.agentId.endsWith("-a") ? Promise.reject(new Error("secret-child-detail")) : Promise.resolve(completed("实际完成")),
  });
  expect(results.map(result => result.status)).toEqual(["failed", "completed"]);
  expect(results[0]?.code).toBe("CHILD_ERROR");
  expect(JSON.stringify(results)).not.toContain("secret-child-detail");
});

it("提前取消或预算耗尽时不启动子任务", async () => {
  const runChild = vi.fn(() => Promise.resolve(completed("不应执行")));
  const parent = scope(); parent.budget.remaining = 0;
  expect((await delegateTasks([{ id: "a", input: "任务" }], { parent, recorder: createRecorder(), signal: new AbortController().signal, runChild }))[0]?.code).toBe("REQUEST_BUDGET");
  expect((await delegateTasks([{ id: "a", input: "任务" }], { parent: scope(), recorder: createRecorder(), signal: AbortSignal.abort(), runChild }))[0]?.status).toBe("cancelled");
  expect(runChild).not.toHaveBeenCalled();
});
