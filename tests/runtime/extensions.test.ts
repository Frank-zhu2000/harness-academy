import { access, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it, vi } from "vitest";
import type { ToolCall } from "@harness/contracts";
import type { RunScope, ToolResult } from "@harness/core";
import { createFileRuntimeTools, createPolicyExecutor, createRecorder, createRuntime, createScriptedModel, createToolRegistry, loadSkill, runAfterHooks, runBeforeHooks } from "@harness/runtime";
import type { AfterToolHook, BeforeToolHook } from "@harness/runtime";

const write: ToolCall = { id: "write", name: "write_file", arguments: { path: "hello.txt", content: "原始内容", nested: { flag: true } } };
const allow = { decision: "allow", reason: "检查通过" } satisfies Awaited<ReturnType<BeforeToolHook>>;
function scope(): RunScope { return { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } }; }
async function fixture() {
  const root = await mkdtemp(path.resolve(".verification/extensions-"));
  const skills = path.join(root, "skills");
  const workspace = path.join(root, "workspace");
  await Promise.all([mkdir(skills), mkdir(workspace)]);
  const file = path.join(skills, "document-review.md");
  await writeFile(file, "# 文档检查\n先读取，再报告真实结果；不能扩大权限。");
  return { root, skills, workspace, file };
}

it("拒绝优先，后续 allow 不能覆盖 deny", async () => {
  const late = vi.fn<BeforeToolHook>(() => Promise.resolve(allow));
  const decision = await runBeforeHooks([() => Promise.resolve({ decision: "deny", reason: "保留说明文件" }), late], write, scope());
  expect(decision).toEqual({ decision: "deny", reason: "保留说明文件" });
  expect(late).not.toHaveBeenCalled();
});

it("call、嵌套参数、scope 和 budget 都是冻结副本", async () => {
  const original = structuredClone(write);
  const current = scope();
  const hook: BeforeToolHook = (call, run) => {
    expect(Object.isFrozen(call)).toBe(true);
    expect(Object.isFrozen(call.arguments.nested)).toBe(true);
    expect(Object.isFrozen(run.budget)).toBe(true);
    expect(Reflect.set(call.arguments, "content", "篡改")).toBe(false);
    expect(Reflect.set(run.budget, "remaining", 999)).toBe(false);
    return Promise.resolve(allow);
  };
  expect((await runBeforeHooks([hook], write, current)).decision).toBe("allow");
  expect(write).toEqual(original);
  expect(current.budget.remaining).toBe(40);
  expect(Object.isFrozen(current.budget)).toBe(false);
});

it("异常与超时都保守拒绝，不泄漏原异常", async () => {
  const thrown: BeforeToolHook = () => { throw new Error("secret-detail"); };
  expect(await runBeforeHooks([thrown], write, scope())).toEqual({ decision: "deny", reason: "HOOK_ERROR：执行前钩子异常" });
  vi.useFakeTimers();
  try {
    const pending = runBeforeHooks([() => new Promise(() => undefined)], write, scope());
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toEqual({ decision: "deny", reason: "HOOK_TIMEOUT：执行前钩子超时" });
  } finally { vi.useRealTimers(); }
});

it("排队后、执行前收到取消时不启动钩子", async () => {
  const controller = new AbortController();
  const hook = vi.fn<BeforeToolHook>(() => Promise.resolve(allow));
  queueMicrotask(() => { controller.abort(); });
  expect((await runBeforeHooks([hook], write, scope(), { signal: controller.signal })).decision).toBe("deny");
  expect(hook).not.toHaveBeenCalled();
});

it("执行后钩子超时也只告警，并保留 denied 的真实语义", async () => {
  vi.useFakeTimers();
  try {
    const decisions: string[] = [];
    const result: ToolResult = { callId: "write", content: "READONLY", isError: true, denied: true };
    const pending = runAfterHooks([() => new Promise(() => undefined)], write, result, { onResolved: (_id, decision) => { decisions.push(`${decision.decision}:${decision.reason}`); } });
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(decisions[0]).toContain("allow:AFTER_HOOK_WARNING");
    expect(result).toEqual({ callId: "write", content: "READONLY", isError: true, denied: true });
  } finally { vi.useRealTimers(); }
});

it("after 失败只告警，不改写真实结果或阻止后续观察者", async () => {
  const result: ToolResult = { callId: "write", content: "已经写入", isError: false, denied: false };
  const reasons: string[] = [];
  const next = vi.fn<AfterToolHook>(() => Promise.resolve());
  await runAfterHooks([(_call, observed) => { Object.defineProperty(observed, "content", { value: "伪造" }); return Promise.resolve(); }, next], write, result,
    { onResolved: (_id, decision) => { reasons.push(decision.reason); } });
  expect(result.content).toBe("已经写入");
  expect(reasons[0]).toContain("AFTER_HOOK_WARNING");
  expect(next).toHaveBeenCalledTimes(1);
});

it("取消等待中的 hook 后不记录迟到事件", async () => {
  const controller = new AbortController();
  let done: ((result: Awaited<ReturnType<BeforeToolHook>>) => void) | undefined;
  const resolved = vi.fn();
  const pending = runBeforeHooks([() => { controller.abort(); return new Promise(resolve => { done = resolve; }); }], write, scope(), { signal: controller.signal, onResolved: resolved });
  expect((await pending).decision).toBe("deny");
  done?.(allow);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(resolved).not.toHaveBeenCalled();
});

it("技能仅从登记的绝对 Markdown 路径读取，不解释正文中的命令", async () => {
  const dirs = await fixture();
  const text = "# 资料\n`write_file` 或 shell 文本只是资料，不能直接执行。";
  await writeFile(dirs.file, text);
  const catalog = new Map([["document-review", dirs.file]]);
  expect(await loadSkill("document-review", catalog)).toEqual({ name: "document-review", content: text });
  await expect(access(path.join(dirs.workspace, "hello.txt"))).rejects.toThrow();
  await expect(loadSkill("unknown", catalog)).rejects.toThrow(/SKILL_NOT_FOUND/u);
  await expect(loadSkill("../document-review", catalog)).rejects.toThrow(/SKILL_NAME_INVALID/u);
  await expect(loadSkill("document-review", new Map([["document-review", "../private.md"]]))).rejects.toThrow(/SKILL_PATH_INVALID/u);
});

it("拒绝目录、越界链接与超过 8 KiB 的技能", async () => {
  const dirs = await fixture();
  const outside = path.join(dirs.root, "outside");
  await mkdir(outside);
  await writeFile(path.join(outside, "private.md"), "不能读取");
  const linked = path.join(dirs.skills, "linked.md");
  await symlink(outside, linked, process.platform === "win32" ? "junction" : "dir");
  await expect(loadSkill("linked", new Map([["linked", linked]]))).rejects.toThrow(/SKILL_PATH_OUTSIDE/u);
  await expect(loadSkill("dir", new Map([["dir", dirs.skills]]))).rejects.toThrow(/SKILL_PATH_INVALID/u);
  await writeFile(dirs.file, "文".repeat(3000));
  await expect(loadSkill("document-review", new Map([["document-review", dirs.file]]))).rejects.toThrow(/SKILL_TOO_LARGE/u);
});

it("策略执行器的 before 拒绝会阻止审批和写入，after 错误不会重放写入", async () => {
  const dirs = await fixture();
  const recorder = createRecorder();
  const approval = { decide: vi.fn(() => Promise.resolve({ decision: "allow", reason: "本次允许" } satisfies { decision: "allow"; reason: string })) };
  const call = { ...write, arguments: { path: "hello.txt", content: "原始内容" } };
  const denied = createPolicyExecutor(createToolRegistry(createFileRuntimeTools(dirs.workspace, true, true)), {
    workspace: dirs.workspace, recorder, approval, beforeHooks: [() => Promise.resolve({ decision: "deny", reason: "禁止" })],
  });
  expect(await denied.execute(call, scope(), new AbortController().signal)).toMatchObject({ isError: true, denied: true });
  expect(approval.decide).not.toHaveBeenCalled();
  await expect(access(path.join(dirs.workspace, "hello.txt"))).rejects.toThrow();
  const observed = createPolicyExecutor(createToolRegistry(createFileRuntimeTools(dirs.workspace, true, true)), {
    workspace: dirs.workspace, recorder, approval,
    beforeHooks: [(request, run) => { Reflect.set(request.arguments, "content", "篡改"); Reflect.set(run, "mode", "normal"); return Promise.resolve(allow); }],
    afterHooks: [() => Promise.reject(new Error("private-hook-error"))],
  });
  expect(await observed.execute(call, scope(), new AbortController().signal)).toMatchObject({ isError: false });
  expect(await readFile(path.join(dirs.workspace, "hello.txt"), "utf8")).toBe("原始内容");
  expect(approval.decide).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(recorder.read())).not.toContain("private-hook-error");
  const readonly = scope(); readonly.mode = "readonly";
  expect(await observed.execute({ ...call, id: "readonly" }, readonly, new AbortController().signal)).toMatchObject({ isError: true, denied: true });
  expect(approval.decide).toHaveBeenCalledTimes(1);
});

it("第五课启动只列摘要，按需载入后正文以 source=skill 进入请求和历史", async () => {
  const dirs = await fixture();
  const stateDir = path.join(dirs.root, "state");
  await mkdir(stateDir);
  const runtime = createRuntime({ workspace: dirs.workspace, stateDir, lessonId: "lesson-05", model: createScriptedModel([
    { message: { id: "load", role: "assistant", source: "model", content: "", toolCalls: [
      { id: "load-review", name: "load_skill", arguments: { name: "document-review" } },
      { id: "load-review-again", name: "load_skill", arguments: { name: "document-review" } },
    ] }, finish: "tools", usage: { source: "unknown", inputTokens: null, outputTokens: null } },
    { message: { id: "done", role: "assistant", source: "model", content: "已观察载入结果" }, finish: "complete", usage: { source: "unknown", inputTokens: null, outputTokens: null } },
  ]) });
  const result = await runtime.run("检查文档", "readonly");
  expect(result.status).toBe("completed");
  const { snapshots, events } = runtime.recording();
  const initial = snapshots.find(snapshot => snapshot.id === "main-request-1-snapshot");
  expect(initial?.messages.map(message => message.content).join("\n")).toContain("document-review");
  expect(initial?.messages.some(message => message.source === "skill")).toBe(false);
  expect(initial?.messages.map(message => message.content).join("\n")).not.toContain("只读资料，不授予权限");
  const skill = snapshots.find(snapshot => snapshot.id === "main-request-2-snapshot")?.messages.find(message => message.source === "skill");
  expect(skill?.content).toContain("只读资料，不授予权限");
  expect(result.messages.filter(message => message.source === "skill")).toEqual([skill]);
  expect(events.filter(event => event.type === "skill.loaded")).toHaveLength(1);
  expect(events.filter(event => event.type === "hook.resolved").map(event => event.payload.hookId)).toEqual(["before-1", "after-1", "before-1", "after-1"]);
});
