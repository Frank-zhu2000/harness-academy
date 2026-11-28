import type { PublicTrace, Snapshot, TraceEvent } from "@harness/contracts";

// 仅供契约测试使用，不代表任何课程或真实录制。
export function makeTrace(patch: Partial<PublicTrace> = {}): PublicTrace {
  return {
    schemaVersion: "1", id: "test-trace", lessonId: "lesson-01", title: "测试轨迹",
    capture: { mode: "scripted", recordedAt: "2026-11-28T00:00:00.000Z", modelLabel: "契约测试", sanitized: true },
    source: { kind: "draft", files: [] }, snapshots: [], anchors: {},
    events: [
      { id: "start", seq: 1, agentId: "main", parentAgentId: null, atMs: 0, anchorId: null,
        type: "run.started", payload: { input: "读取需求", mode: "readonly" } },
      { id: "end", seq: 2, agentId: "main", parentAgentId: null, atMs: 10, anchorId: null,
        type: "run.finished", payload: { status: "completed", content: "已完成测试", code: null } },
    ],
    ...patch,
  };
}

export function makeModelTrace(): PublicTrace {
  const trace = makeTrace();
  const start = trace.events[0];
  const end = trace.events[1];
  if (!start || !end) throw new Error("测试轨迹缺失起止事件");
  const snapshot: Snapshot = {
    id: "s1", messages: [{ id: "u1", role: "user", source: "user", content: "读取需求" }],
    tools: [{ name: "read_file", description: "读取文件", inputSchema: { type: "object" } }],
  };
  return makeTrace({ snapshots: [snapshot], events: [start,
    { id: "request", seq: 2, agentId: "main", parentAgentId: null, atMs: 1, anchorId: null,
      type: "model.requested", payload: { requestId: "r1", snapshotId: "s1", purpose: "task" } },
    { id: "response", seq: 3, agentId: "main", parentAgentId: null, atMs: 2, anchorId: null,
      type: "model.responded", payload: { requestId: "r1",
        message: { id: "m1", role: "assistant", source: "model", content: "已读取" },
        usage: { source: "unknown", inputTokens: null, outputTokens: null }, finish: "complete" } },
    { ...end, seq: 4 },
  ] });
}

export function makeToolTrace(): PublicTrace {
  const trace = makeModelTrace();
  trace.events = trace.events.flatMap<TraceEvent>(event => {
    if (event.type !== "model.responded") return [event];
    return [
      { ...event, payload: { ...event.payload, finish: "tools", message: {
        id: "m1", role: "assistant", source: "model", content: "", toolCalls: [
          { id: "c1", name: "read_file", arguments: { path: "request.md" } },
        ],
      } } },
      { id: "tool-request", seq: 4, agentId: "main", parentAgentId: null, atMs: 3, anchorId: null,
        type: "tool.requested", payload: { call: { id: "c1", name: "read_file", arguments: { path: "request.md" } } } },
      { id: "tool-result", seq: 5, agentId: "main", parentAgentId: null, atMs: 4, anchorId: null,
        type: "tool.finished", payload: { callId: "c1", content: "需求文本", isError: false, denied: false } },
    ] satisfies TraceEvent[];
  });
  return withEvents(trace, trace.events);
}

export function withEvents(trace: PublicTrace, events: TraceEvent[]): PublicTrace {
  return { ...trace, events: events.map((event, index) => ({ ...event, seq: index + 1 })) };
}
