import type { z } from "zod";
import type { ApprovalRequest, JsonValue, RunStatus, ToolCall } from "./model.js";
import type { TraceShapeSchema } from "./trace.js";

type TraceShape = z.infer<typeof TraceShapeSchema>;
type AgentState = {
  parentId: string | null;
  phase: "announced" | "running" | "finished";
  status: RunStatus | null;
  collected: boolean;
};
type ModelState = { agentId: string; responded: boolean };
type ToolState = { agentId: string; call: ToolCall; phase: "announced" | "running" | "finished" };
type ApprovalState = { agentId: string; request: ApprovalRequest; decision: "allow" | "deny" | null };

function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key] ?? null)}`).join(",")}}`;
}

// 这里只验证记录的因果关系，不执行工具，也不把公开元数据视为审批凭证。
export function validateTraceRelationships(trace: TraceShape, ctx: z.RefinementCtx): void {
  const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: "custom", message, path });
  const first = trace.events[0];
  const last = trace.events.at(-1);
  if (!first || first.type !== "run.started" || first.parentAgentId !== null) {
    issue("轨迹必须由唯一根 Agent 的运行开始事件起始", ["events", 0]);
    return;
  }
  const rootId = first.agentId;
  if (!last || last.type !== "run.finished" || last.agentId !== rootId || last.parentAgentId !== null) {
    issue("最后一个事件必须是根运行的终止状态", ["events"]);
  }

  const snapshots = new Set<string>();
  const skillMessages = new Set<string>();
  trace.snapshots.forEach((snapshot, index) => {
    if (snapshots.has(snapshot.id)) issue("快照 ID 重复", ["snapshots", index, "id"]);
    snapshots.add(snapshot.id);
    for (const message of snapshot.messages) if (message.source === "skill") skillMessages.add(message.id);
  });
  const files = new Set(trace.source.files.map(file => file.path));
  for (const [id, anchor] of Object.entries(trace.anchors)) {
    if (!files.has(anchor.path)) issue("源码锚点必须指向来源中登记的文件", ["anchors", id, "path"]);
  }

  const agents = new Map<string, AgentState>([[rootId, { parentId: null, phase: "announced", status: null, collected: true }]]);
  const requests = new Map<string, ModelState>();
  const tools = new Map<string, ToolState>();
  const approvals = new Map<string, ApprovalState>();
  const eventIds = new Set<string>();
  let previousTime = 0;

  trace.events.forEach((event, index) => {
    const error = (message: string) => issue(message, ["events", index]);
    if (event.seq !== index + 1) error("事件编号必须从 1 连续递增");
    if (eventIds.has(event.id)) error("事件 ID 重复");
    eventIds.add(event.id);
    if (event.atMs < previousTime) error("事件相对时间不能倒退");
    previousTime = event.atMs;
    if (event.anchorId !== null && !Object.hasOwn(trace.anchors, event.anchorId)) error("事件引用的源码锚点不存在");
    if (agents.get(rootId)?.phase === "finished") error("根运行结束后不能再记录事件");

    const agent = agents.get(event.agentId);
    if (!agent || agent.parentId !== event.parentAgentId) {
      error("Agent 不存在或父 Agent 关系不匹配");
      return;
    }
    if (event.type === "run.started") {
      if (agent.phase !== "announced") error("Agent 不能重复开始运行");
      if (agent.parentId !== null && event.payload.mode !== "readonly") error("子 Agent 必须只读");
      agent.phase = "running";
      return;
    }
    if (agent.phase !== "running") {
      error("事件必须属于已经开始且尚未结束的 Agent");
      return;
    }

    switch (event.type) {
      case "model.requested": {
        const { requestId, snapshotId } = event.payload;
        if (requests.has(requestId)) error("模型请求 ID 重复");
        if (!snapshots.has(snapshotId)) error("模型请求引用的快照不存在");
        requests.set(requestId, { agentId: event.agentId, responded: false });
        break;
      }
      case "model.responded": {
        const request = requests.get(event.payload.requestId);
        if (!request || request.agentId !== event.agentId || request.responded) {
          error("模型响应缺少同一 Agent 的唯一前置请求");
          break;
        }
        request.responded = true;
        const { message, finish } = event.payload;
        if (message.role !== "assistant" || message.source !== "model") error("公开模型响应必须是模型来源的助手消息");
        const calls = message.toolCalls ?? [];
        if ((finish === "tools") !== (calls.length > 0)) error("模型终止原因与工具调用消息不一致");
        for (const call of calls) {
          if (tools.has(call.id)) error("模型生成的工具调用 ID 重复");
          tools.set(call.id, { agentId: event.agentId, call, phase: "announced" });
        }
        break;
      }
      case "tool.requested": {
        const { call } = event.payload;
        const tool = tools.get(call.id);
        if (!tool || tool.agentId !== event.agentId || tool.phase !== "announced") {
          error("工具请求缺少唯一模型调用或试图重复执行");
          break;
        }
        if (tool.call.name !== call.name || canonicalJson(tool.call.arguments) !== canonicalJson(call.arguments)) {
          error("执行参数与模型记录的工具调用不一致");
        }
        tool.phase = "running";
        break;
      }
      case "tool.finished": {
        const result = event.payload;
        const tool = tools.get(result.callId);
        if (!tool || tool.agentId !== event.agentId || tool.phase !== "running") {
          error("工具结果缺少同一 Agent 的唯一前置调用");
          break;
        }
        for (const approval of approvals.values()) {
          if (approval.request.callId !== result.callId || approval.request.kind !== "tool") continue;
          if (approval.decision === null) error("工具不能在审批决定前结束");
          if (approval.decision === "deny" && !result.denied) error("审批拒绝后不能声称工具已放行");
        }
        if (result.denied && !result.isError) error("被拒绝的工具不能记录为成功");
        tool.phase = "finished";
        break;
      }
      case "approval.requested": {
        const { approval } = event.payload;
        if (approvals.has(approval.id)) error("审批 ID 重复");
        if (approval.kind === "tool") {
          const tool = tools.get(approval.callId);
          if (!tool || tool.agentId !== event.agentId || tool.phase !== "running") error("工具审批必须绑定当前 Agent 正在执行的调用");
        }
        approvals.set(approval.id, { agentId: event.agentId, request: approval, decision: null });
        break;
      }
      case "approval.resolved": {
        const resolution = event.payload;
        const approval = approvals.get(resolution.approvalId);
        if (!approval || approval.agentId !== event.agentId || approval.decision !== null) {
          error("审批决定缺少同一 Agent 的唯一前置请求");
          break;
        }
        if (approval.request.digest !== resolution.digest) error("审批摘要与请求不匹配");
        approval.decision = resolution.decision;
        break;
      }
      case "agent.started": {
        const { childId } = event.payload;
        if (agents.has(childId) || event.parentAgentId !== null) {
          error("子 Agent ID 不能重复，且只允许一层委派");
          break;
        }
        agents.set(childId, { parentId: event.agentId, phase: "announced", status: null, collected: false });
        break;
      }
      case "agent.finished": {
        const child = agents.get(event.payload.childId);
        if (!child || child.parentId !== event.agentId || child.phase !== "finished" || child.collected) {
          error("子任务汇总必须对应已经终止且尚未汇总的子 Agent");
          break;
        }
        if (child.status !== event.payload.status) error("子任务汇总状态与实际运行不一致");
        child.collected = true;
        break;
      }
      case "context.changed":
        if (!snapshots.has(event.payload.beforeSnapshotId) || !snapshots.has(event.payload.afterSnapshotId)) {
          error("上下文变换引用的快照不存在");
        }
        break;
      case "skill.loaded":
        if (!skillMessages.has(event.payload.messageId)) error("技能加载必须引用技能来源的消息");
        break;
      case "hook.resolved": {
        const tool = tools.get(event.payload.callId);
        if (!tool || tool.agentId !== event.agentId || tool.phase === "announced") error("钩子必须关联同一 Agent 已请求的工具");
        break;
      }
      case "run.finished":
        for (const request of requests.values()) {
          // 取消或失败时没有真实响应，保留请求与终止事件，不制造响应。
          if (request.agentId === event.agentId && !request.responded && event.payload.status === "completed") {
            error("完成的运行仍有未返回的模型请求");
          }
        }
        for (const tool of tools.values()) {
          if (tool.agentId === event.agentId && (tool.phase === "running" || (tool.phase === "announced" && event.payload.status === "completed"))) {
            error("运行终止时工具调用尚未取得结果");
          }
        }
        for (const approval of approvals.values()) {
          if (approval.agentId === event.agentId && approval.decision === null) error("运行终止时仍有未决审批");
        }
        for (const child of agents.values()) {
          if (child.parentId === event.agentId && !child.collected) error("父 Agent 必须等待子任务终止并汇总");
        }
        agent.phase = "finished";
        agent.status = event.payload.status;
        break;
      case "plan.updated":
      case "memory.updated":
        break;
      default: {
        const unreachable: never = event;
        return unreachable;
      }
    }
  });

  for (const [id, agent] of agents) {
    if (agent.phase !== "finished") issue(`Agent ${id} 缺少终止事件`, ["events"]);
  }
}
