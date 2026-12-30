import type { JsonValue, PublicTrace, TraceEvent } from "@harness/contracts";
import type { Run, Span, Invocation, Request } from "../exercises/observability/types.ts";

// 对象键顺序不影响等价性，数组顺序保留。返回值只用于内存分组。
function canonical(value: JsonValue): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const pairs = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return "{" + pairs.map(([name, item]) => JSON.stringify(name) + ":" + canonical(item)).join(",") + "}";
}

function span(begin: TraceEvent, end: TraceEvent): Span {
  if (end.agentId !== begin.agentId || end.seq <= begin.seq || end.atMs < begin.atMs) throw new Error("事件配对顺序或执行者错误");
  return { step: begin.seq, finish: end.seq, agent: begin.agentId, startMs: begin.atMs, endMs: end.atMs };
}

// 只面向已审核的两份完整课程录制，调用方先用公共契约验证关联关系。
export function extract(trace: PublicTrace): Run {
  const events = trace.events;
  const first = events[0];
  const last = events.at(-1);
  if (trace.source.kind !== "pinned" || trace.capture.mode !== "live" || !trace.capture.sanitized
    || first?.type !== "run.started" || first.parentAgentId !== null || last?.type !== "run.finished"
    || last.payload.status !== "completed" || last.agentId !== first.agentId) throw new Error("需要完整的已脱敏课程录制");
  const groups = new Map<string, number>();
  const steps = new Map<string, number>();
  const requests: Request[] = [];
  const tools: Invocation[] = [];
  const approvals: Span[] = [];
  for (const event of events) {
    if (event.type === "tool.requested") {
      const { call } = event.payload;
      const end = events.find(e => e.type === "tool.finished" && e.payload.callId === call.id);
      if (end?.type !== "tool.finished") throw new Error("工具未配对");
      const key = canonical(call.arguments);
      const argumentGroup = groups.get(key) ?? groups.size + 1;
      groups.set(key, argumentGroup);
      steps.set(call.id, event.seq);
      tools.push({ ...span(event, end), name: call.name, argumentGroup,
        outcome: end.payload.denied ? "denied" : end.payload.isError ? "error" : "ok" });
    }
    if (event.type === "approval.requested") {
      const end = events.find(e => e.type === "approval.resolved" && e.payload.approvalId === event.payload.approval.id);
      if (!end) throw new Error("审批未配对");
      approvals.push(span(event, end));
    }
    if (event.type === "model.requested") {
      const end = events.find(e => e.type === "model.responded" && e.payload.requestId === event.payload.requestId);
      const snapshot = trace.snapshots.find(s => s.id === event.payload.snapshotId);
      if (end?.type !== "model.responded" || !snapshot) throw new Error("请求或快照未配对");
      const toolSteps = snapshot.messages.filter(m => m.role === "tool").map(m => {
        const step = m.toolCallId && steps.get(m.toolCallId);
        if (!step || !tools.some(tool => tool.step === step && tool.agent === event.agentId && tool.finish < event.seq)) {
          throw new Error("快照中缺少可核对的工具来源");
        }
        return step;
      });
      const { usage } = end.payload;
      requests.push({ ...span(event, end), purpose: event.payload.purpose,
        inputTokens: usage.source === "reported" ? usage.inputTokens : null, messageCount: snapshot.messages.length, toolSteps });
    }
  }
  return { id: trace.id, tag: trace.source.tag, elapsedMs: last.atMs - first.atMs, requests, tools, approvals };
}
