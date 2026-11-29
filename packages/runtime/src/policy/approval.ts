import { createHash, randomUUID } from "node:crypto";
import type { ApprovalRequest, JsonValue, ToolCall } from "@harness/contracts";
import type { ApprovalPort, RunScope, TraceRecorder } from "@harness/core";

function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key] ?? null)}`).join(",")}}`;
}

export function approvalDigest(call: ToolCall, scope: RunScope, workspace: string): string {
  return createHash("sha256").update(canonicalJson({
    call, mode: scope.mode, agentId: scope.agentId, depth: scope.depth, parentAgentId: scope.parentAgentId, workspace,
  })).digest("hex");
}

export const denyApproval: ApprovalPort = {
  decide: () => Promise.resolve({ decision: "deny", reason: "APPROVAL_UNAVAILABLE：未提供人工审批入口" }),
};

// 宿主控制等待期限；适配器异常、取消、无效回答和迟到的允许均不能产生权限。
export function requestApproval(request: Omit<ApprovalRequest, "id">, options: {
  approval: ApprovalPort; scope: RunScope; recorder: TraceRecorder; signal: AbortSignal;
}): Promise<Awaited<ReturnType<ApprovalPort["decide"]>>> {
  const approval = { ...request, id: `approval-${randomUUID()}` };
  const context = { agentId: options.scope.agentId, parentAgentId: options.scope.parentAgentId, anchorId: "approval-decision" };
  options.recorder.emit("approval.requested", { approval }, context);
  return new Promise(resolve => {
    const controller = new AbortController();
    let settled = false;
    const timer = setTimeout(() => settle("deny", "APPROVAL_TIMEOUT：60 秒内未取得确认"), 60_000);
    const settle = (decision: "allow" | "deny", reason: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal.removeEventListener("abort", cancel);
      // @anchor approval-decision：决定先记录，再恢复等待中的工具
      options.recorder.emit("approval.resolved", { approvalId: approval.id, digest: approval.digest, decision, reason }, context);
      controller.abort();
      resolve({ decision, reason });
    };
    const cancel = () => { settle("deny", "CANCELLED：审批已取消"); };
    if (options.signal.aborted) { cancel(); return; }
    options.signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve().then(() => options.approval.decide(structuredClone(approval), controller.signal)).then(result => {
      if ((result.decision !== "allow" && result.decision !== "deny") || typeof result.reason !== "string") {
        settle("deny", "INVALID_APPROVAL：确认结果无效");
      } else settle(result.decision, result.reason);
    }).catch(() => { settle("deny", "APPROVAL_ERROR：确认入口未能完成"); });
  });
}
