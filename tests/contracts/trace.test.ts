import { describe, expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import type { PublicTrace, TraceEvent } from "@harness/contracts";
import { makeModelTrace, makeToolTrace, makeTrace, withEvents } from "../helpers/trace.js";

describe("轨迹结构与来源", () => {
  it("接受最小开发轨迹，不要求伪造源码 SHA", () => {
    expect(parseTrace(makeTrace())).toEqual(makeTrace());
  });

  it.each([
    { schemaVersion: "999" },
    { capture: { mode: "scripted", recordedAt: "今天", modelLabel: "测试", sanitized: true } },
    { capture: { mode: "live", recordedAt: "2026-11-28T00:00:00Z", modelLabel: "测试", sanitized: false } },
    { source: { kind: "pinned", tag: "course-v1-01", commit: "伪造的短 SHA", files: [] } },
    { source: { kind: "draft", files: [{ path: "packages/core/src/loop.ts", sha256: "无效 hash" }] } },
    { source: { kind: "draft", files: [{ path: "../secret", sha256: "a".repeat(64) }] } },
  ])("拒绝无效版本或来源元数据 %#", patch => {
    expect(() => parseTrace({ ...makeTrace(), ...patch })).toThrow();
  });

  it("允许完整 SHA 与受追踪的源码锚点", () => {
    const trace = makeTrace({ source: { kind: "pinned", tag: "course-v1-01", commit: "b".repeat(40),
      files: [{ path: "packages/core/src/loop.ts", sha256: "a".repeat(64) }] },
      anchors: { loop: { path: "packages/core/src/loop.ts", startLine: 1, endLine: 3 } },
    });
    trace.events = trace.events.map(event => ({ ...event, anchorId: "loop" }));
    expect(parseTrace(trace).source.kind).toBe("pinned");
  });

  it.each([
    { path: "../loop.ts", startLine: 1, endLine: 2 },
    { path: "loop.ts", startLine: 0, endLine: 2 },
    { path: "loop.ts", startLine: 3, endLine: 2 },
  ])("拒绝越界或无效源码位置 %#", anchor => {
    expect(() => parseTrace(makeTrace({ anchors: { loop: anchor } }))).toThrow();
  });

  it("拒绝悬空源码锚点", () => {
    const trace = makeTrace();
    trace.events = trace.events.map(event => ({ ...event, anchorId: "missing" }));
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝类型与 payload 不匹配，保留原始输入不被修改", () => {
    const trace = makeTrace();
    const original = structuredClone(trace);
    expect(() => parseTrace({ ...trace, events: [{ ...trace.events[0], type: "tool.finished" }] })).toThrow();
    parseTrace(trace);
    expect(trace).toEqual(original);
  });
});

describe("事件顺序与终止", () => {
  it.each([0, 1, 3])("拒绝第二个事件编号为 %i", seq => {
    const trace = makeTrace();
    const end = trace.events[1];
    if (!end) throw new Error("测试轨迹缺失");
    trace.events[1] = { ...end, seq };
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝重复事件 ID", () => {
    const trace = makeTrace();
    trace.events = trace.events.map(event => ({ ...event, id: "same" }));
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝倒退的相对时间", () => {
    const trace = makeTrace();
    trace.events = trace.events.map(event => ({ ...event, atMs: event.seq === 1 ? 2 : 1 }));
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝未结束、未开始或重复开始的运行", () => {
    const trace = makeTrace();
    const start = trace.events[0];
    const end = trace.events[1];
    if (!start || !end) throw new Error("测试轨迹缺失");
    expect(() => parseTrace(makeTrace({ events: [start] }))).toThrow();
    expect(() => parseTrace(withEvents(trace, [end]))).toThrow();
    expect(() => parseTrace(withEvents(trace, [start, { ...start, id: "start-again" }, end]))).toThrow();
  });
});

describe("模型请求和工具结果关联", () => {
  it("接受完整模型与工具记录", () => {
    expect(parseTrace(makeModelTrace()).events).toHaveLength(4);
    expect(parseTrace(makeToolTrace()).events).toHaveLength(6);
  });

  it("拒绝悬空快照与重复快照 ID", () => {
    const trace = makeModelTrace();
    expect(() => parseTrace({ ...trace, snapshots: [] })).toThrow();
    expect(() => parseTrace({ ...trace, snapshots: [...trace.snapshots, ...trace.snapshots] })).toThrow();
  });

  it("拒绝重复请求 ID", () => {
    const trace = makeModelTrace();
    const request = trace.events.find(event => event.type === "model.requested");
    if (!request) throw new Error("测试请求缺失");
    expect(() => parseTrace(withEvents(trace, [
      ...trace.events.slice(0, -1), { ...request, id: "request-again", atMs: 3 }, ...trace.events.slice(-1),
    ]))).toThrow();
  });

  it("拒绝模型工具终止原因与公开消息矛盾", () => {
    const trace = makeModelTrace();
    trace.events = trace.events.map(event => event.type === "model.responded"
      ? { ...event, payload: { ...event.payload, finish: "tools" } } : event);
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝未发起的响应与重复响应", () => {
    const trace = makeModelTrace();
    const response = trace.events.find(event => event.type === "model.responded");
    if (!response) throw new Error("测试响应缺失");
    expect(() => parseTrace(withEvents(trace, trace.events.filter(event => event.type !== "model.requested")))).toThrow();
    expect(() => parseTrace(withEvents(trace, [
      ...trace.events.slice(0, -1), { ...response, id: "response-again" }, ...trace.events.slice(-1),
    ]))).toThrow();
  });

  it("完成状态不能留下未返回的模型请求", () => {
    const trace = makeModelTrace();
    expect(() => parseTrace(withEvents(trace, trace.events.filter(event => event.type !== "model.responded")))).toThrow();
  });

  it("取消时可以没有模型响应，但必须保留真实终止状态", () => {
    const trace = makeModelTrace();
    const events = trace.events.filter(event => event.type !== "model.responded").map(event =>
      event.type === "run.finished" ? { ...event, payload: { status: "cancelled", content: "已取消", code: "CANCELLED" } } satisfies TraceEvent : event);
    expect(parseTrace(withEvents(trace, events)).events.at(-1)?.type).toBe("run.finished");
  });

  it("拒绝悬空工具结果、无结果的调用、重复结果", () => {
    const trace = makeToolTrace();
    const result = trace.events.find(event => event.type === "tool.finished");
    if (!result) throw new Error("测试结果缺失");
    expect(() => parseTrace(withEvents(trace, trace.events.filter(event => event.type !== "tool.requested")))).toThrow();
    expect(() => parseTrace(withEvents(trace, trace.events.filter(event => event.type !== "tool.finished")))).toThrow();
    expect(() => parseTrace(withEvents(trace, [
      ...trace.events.slice(0, -1), { ...result, id: "result-again" }, ...trace.events.slice(-1),
    ]))).toThrow();
  });

  it("拒绝重复执行调用 ID 与变更模型参数", () => {
    const trace = makeToolTrace();
    const request = trace.events.find(event => event.type === "tool.requested");
    if (!request) throw new Error("测试调用缺失");
    expect(() => parseTrace(withEvents(trace, [
      ...trace.events.slice(0, -1), { ...request, id: "tool-again", atMs: 5 }, ...trace.events.slice(-1),
    ]))).toThrow();
    const changed = trace.events.map(event => event.type === "tool.requested"
      ? { ...event, payload: { call: { ...event.payload.call, arguments: { path: "other.md" } } } } : event);
    expect(() => parseTrace(withEvents(trace, changed))).toThrow();
  });

  it("拒绝工具终止前已结束的所属 Agent", () => {
    const trace = makeToolTrace();
    const result = trace.events.find(event => event.type === "tool.finished");
    const end = trace.events.at(-1);
    if (!result || !end) throw new Error("测试轨迹缺失");
    expect(() => parseTrace(withEvents(trace, [...trace.events.slice(0, 4), end, result]))).toThrow();
  });
});

function makeApprovedTrace(): PublicTrace {
  const trace = makeToolTrace();
  return withEvents(trace, trace.events.flatMap<TraceEvent>(event => event.type === "tool.finished" ? [
    { id: "approval-request", seq: 5, agentId: "main", parentAgentId: null, atMs: 3, anchorId: null,
      type: "approval.requested", payload: { approval: { id: "a1", callId: "c1", digest: "approval-digest",
        kind: "tool", summary: "测试审批" } } },
    { id: "approval-result", seq: 6, agentId: "main", parentAgentId: null, atMs: 3, anchorId: null,
      type: "approval.resolved", payload: { approvalId: "a1", digest: "approval-digest", decision: "allow", reason: "已确认" } },
    event,
  ] satisfies TraceEvent[] : [event]));
}

describe("审批与 Agent 关系", () => {
  it("接受有匹配摘要的审批", () => {
    expect(parseTrace(makeApprovedTrace()).events).toHaveLength(8);
  });

  it("拒绝悬空、未决或摘要不匹配的审批", () => {
    const trace = makeApprovedTrace();
    for (const excluded of ["approval.requested", "approval.resolved"]) {
      expect(() => parseTrace(withEvents(trace, trace.events.filter(event => event.type !== excluded)))).toThrow();
    }
    const changed = trace.events.map(event => event.type === "approval.resolved"
      ? { ...event, payload: { ...event.payload, digest: "other-digest" } } : event);
    expect(() => parseTrace(withEvents(trace, changed))).toThrow();
  });

  it("拒绝重复使用审批 ID 或重复决定", () => {
    const trace = makeApprovedTrace();
    for (const type of ["approval.requested", "approval.resolved"]) {
      const event = trace.events.find(item => item.type === type);
      if (!event) throw new Error("测试审批缺失");
      const events = [...trace.events.slice(0, 6), { ...event, id: "approval-again" }, ...trace.events.slice(6)];
      expect(() => parseTrace(withEvents(trace, events))).toThrow();
    }
  });

  it("拒绝记录为不允许却声称工具执行成功", () => {
    const trace = makeApprovedTrace();
    trace.events = trace.events.map(event => event.type === "approval.resolved"
      ? { ...event, payload: { ...event.payload, decision: "deny" } } : event);
    expect(() => parseTrace(trace)).toThrow();
  });

  it("拒绝不存在的父 Agent 与伪装根 Agent", () => {
    for (const parentAgentId of ["missing", "main"]) {
      const trace = makeTrace();
      trace.events = trace.events.map(event => ({ ...event, parentAgentId }));
      expect(() => parseTrace(trace)).toThrow();
    }
  });

  it("按因果顺序接受只读子任务及主任务收束", () => {
    const trace = makeTrace();
    const start = trace.events[0];
    const end = trace.events[1];
    if (!start || !end) throw new Error("测试轨迹缺失");
    const events: TraceEvent[] = [start,
      { id: "delegate", seq: 2, agentId: "main", parentAgentId: null, atMs: 1, anchorId: null,
        type: "agent.started", payload: { childId: "child", task: "只读检查" } },
      { id: "child-start", seq: 3, agentId: "child", parentAgentId: "main", atMs: 2, anchorId: null,
        type: "run.started", payload: { input: "只读检查", mode: "readonly" } },
      { id: "child-end", seq: 4, agentId: "child", parentAgentId: "main", atMs: 3, anchorId: null,
        type: "run.finished", payload: { status: "completed", content: "已检查", code: null } },
      { id: "delegate-end", seq: 5, agentId: "main", parentAgentId: null, atMs: 4, anchorId: null,
        type: "agent.finished", payload: { childId: "child", status: "completed", content: "已检查" } }, end,
    ];
    expect(parseTrace(withEvents(trace, events)).events).toHaveLength(6);
    expect(() => parseTrace(withEvents(trace, events.filter(event => event.type !== "agent.started")))).toThrow();
    expect(() => parseTrace(withEvents(trace, events.filter(event => event.type !== "agent.finished")))).toThrow();
    expect(() => parseTrace(withEvents(trace, events.map(event => event.type === "agent.finished"
      ? { ...event, payload: { ...event.payload, status: "failed" } } : event)))).toThrow();
  });
});

describe("上下文与技能引用", () => {
  it("拒绝上下文变换引用不存在的快照", () => {
    const trace = makeModelTrace();
    const event: TraceEvent = { id: "context", seq: 4, agentId: "main", parentAgentId: null, atMs: 3, anchorId: null,
      type: "context.changed", payload: { strategy: "clear", beforeSnapshotId: "s1", afterSnapshotId: "missing" } };
    expect(() => parseTrace(withEvents(trace, [...trace.events.slice(0, -1), event, ...trace.events.slice(-1)]))).toThrow();
  });

  it("拒绝技能加载指向非技能消息", () => {
    const trace = makeModelTrace();
    const event: TraceEvent = { id: "skill", seq: 4, agentId: "main", parentAgentId: null, atMs: 3, anchorId: null,
      type: "skill.loaded", payload: { name: "document-review", messageId: "u1" } };
    expect(() => parseTrace(withEvents(trace, [...trace.events.slice(0, -1), event, ...trace.events.slice(-1)]))).toThrow();
  });
});
