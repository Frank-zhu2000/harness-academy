import type { PublicTrace, TraceEvent } from "@harness/contracts";

export const eventNames: Record<TraceEvent["type"], string> = {
  "run.started": "运行开始", "model.requested": "请求模型", "model.responded": "模型回答",
  "tool.requested": "请求工具", "tool.finished": "工具结果", "run.finished": "运行结束",
  "approval.requested": "请求确认", "approval.resolved": "确认结果", "plan.updated": "计划更新",
  "context.changed": "上下文变化", "skill.loaded": "技能载入", "hook.resolved": "钩子结果",
  "agent.started": "子任务开始", "agent.finished": "子任务结束", "memory.updated": "记忆提议",
};
const contextStrategies = { truncate: "截断单条结果", clear: "清理旧结果", summarize: "摘要旧轮次" };

export function eventSource(event: TraceEvent): "model" | "tool" | "host" {
  if (event.type.startsWith("model.")) return "model";
  if (event.type.startsWith("tool.")) return "tool";
  return "host";
}
export function eventSummary(event: TraceEvent): string {
  switch (event.type) {
    case "run.started": return event.payload.input;
    case "model.requested": return `${event.payload.purpose === "summary" ? "摘要请求 · " : ""}上下文快照 ${event.payload.snapshotId}`;
    case "model.responded": return event.payload.message.toolCalls?.map(call => call.name).join("、") || event.payload.message.content.slice(0, 180);
    case "tool.requested": return `${event.payload.call.name} · ${JSON.stringify(event.payload.call.arguments)}`;
    case "tool.finished": return event.payload.isError ? "工具返回错误" : "工具返回结果";
    case "approval.requested": return event.payload.approval.kind === "plan" ? "确认完整计划" : event.payload.approval.kind === "memory" ? "确认跨会话记忆原文" : `确认本次调用 ${event.payload.approval.callId}`;
    case "approval.resolved": return `${event.payload.decision === "allow" ? "批准" : "拒绝"} · ${event.payload.reason}`;
    case "plan.updated": return `${event.payload.status === "approved" ? "已批准" : event.payload.status === "rejected" ? "已拒绝" : "草稿"} · ${event.payload.items.length} 条计划`;
    case "run.finished": return event.payload.status === "completed" ? "本次运行完成" : `运行状态：${event.payload.status}`;
    case "context.changed": return contextStrategies[event.payload.strategy];
    case "skill.loaded": return `按需载入 ${event.payload.name} · source=skill`;
    case "hook.resolved": return `${event.payload.hookId} · ${event.payload.decision === "allow" ? "允许" : "拒绝"} · ${event.payload.reason}`;
    case "agent.started": return `${event.payload.childId} · ${event.payload.task}`;
    case "agent.finished": return `${event.payload.childId} · ${event.payload.status}`;
    case "memory.updated": return `${event.payload.status === "proposed" ? "提议保存" : event.payload.status === "accepted" ? "已确认保存" : "未保存"} · ${event.payload.text}`;
    default: { const unreachable: never = event; return unreachable; }
  }
}

export function eventContent(event: TraceEvent | undefined, trace: PublicTrace): string {
  if (!event) return "";
  switch (event.type) {
    case "run.started": return event.payload.input;
    case "tool.requested": return JSON.stringify(event.payload.call.arguments, null, 2);
    case "tool.finished": return event.payload.content;
    case "model.requested": return "宿主保存了本轮消息与工具定义的快照，再向模型发出请求。右侧可检查当时的请求上下文。";
    case "model.responded": return event.payload.message.content || JSON.stringify(event.payload.message.toolCalls, null, 2);
    case "approval.requested": return `${event.payload.approval.summary}\n\ncallId：${event.payload.approval.callId}\n摘要：${event.payload.approval.digest}\n本页只回放已记录的确认。`;
    case "approval.resolved": return `${event.payload.decision === "allow" ? "本次批准" : "本次拒绝"}\n原因：${event.payload.reason}\n摘要：${event.payload.digest}`;
    case "plan.updated": return `${eventSummary(event)}\n${event.payload.items.map((item, index) => `${index + 1}. ${item}`).join("\n")}`;
    case "run.finished": return event.payload.content;
    case "context.changed": return `${contextStrategies[event.payload.strategy]}\n处理前：${event.payload.beforeSnapshotId}\n处理后：${event.payload.afterSnapshotId}\n下方展示准备阶段的候选工作集。右侧仍是最近一次实际模型请求。`;
    case "skill.loaded": return `技能：${event.payload.name}\nsource=skill\n消息 ID：${event.payload.messageId}\n\n${trace.snapshots.flatMap(snapshot => snapshot.messages).find(message => message.id === event.payload.messageId && message.source === "skill")?.content ?? "资料快照不可用"}`;
    case "hook.resolved": return `${event.payload.hookId.startsWith("after-") ? "宿主执行后观察（不代表工具获准或成功）" : "宿主执行前检查"}\n${eventSummary(event)}\n调用 ID：${event.payload.callId}\n是否实际执行，请检查对应工具结果。`;
    case "agent.started": return `只读子任务：${event.payload.childId}\n独立调查输入：${event.payload.task}\n与父任务共享模型预算，不能写入、保存记忆或再次委派。`;
    case "agent.finished": return `子任务：${event.payload.childId}\n实际终止状态：${event.payload.status}\n${event.payload.content}\n结果数组按输入顺序返回，事件按实际完成顺序记录。`;
    case "memory.updated": return `${eventSummary(event)}\n原文：${event.payload.text}\n${event.payload.status === "accepted" ? "已保存，只在下次运行加载；不修改本次请求快照。" : event.payload.status === "rejected" ? "本次未保存新记忆。" : "仍在等待单独确认，尚未保存。"}`;
    default: return eventSummary(event);
  }
}
