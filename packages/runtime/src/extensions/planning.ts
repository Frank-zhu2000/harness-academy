import { JsonObjectSchema, type JsonValue } from "@harness/contracts";
import type { ApprovalPort, RunScope, TraceRecorder } from "@harness/core";
import { approvalDigest, requestApproval } from "../policy/approval.js";
import { ToolDeniedError, ToolInputError, type RuntimeTool } from "../tools/registry.js";

function parseItems(input: unknown): Record<string, JsonValue> {
  const parsed = JsonObjectSchema.safeParse(input);
  const items = parsed.success ? parsed.data.items : null;
  if (!parsed.success || Object.keys(parsed.data).length !== 1 || !Array.isArray(items) || items.length === 0 || items.length > 20
    || items.some(item => typeof item !== "string" || !item.trim() || item.length > 1000)) throw new ToolInputError("计划需要 1—20 条非空文字，每条最多 1000 字符");
  return { items };
}

function parseEmpty(input: unknown): Record<string, JsonValue> {
  const parsed = JsonObjectSchema.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length !== 0) throw new ToolInputError("submit_plan 不接受额外参数");
  return {};
}

export function createPlanningTools(scope: RunScope, approval: ApprovalPort, recorder: TraceRecorder, workspace: string): RuntimeTool[] {
  let items: string[] = [];
  let version = 0;
  const rejected = new Set<string>();
  const context = { agentId: scope.agentId, parentAgentId: scope.parentAgentId, anchorId: "plan-submit" };
  const assertCanPlan = () => {
    if (scope.mode === "readonly" || scope.depth !== 0) throw new ToolDeniedError("READONLY：只读任务不能借审批切换写入权限");
  };
  return [{
    definition: { name: "update_plan", description: "保存完整计划并进入只读计划模式；更新计划不会批准写入。",
      inputSchema: JsonObjectSchema.parse({ type: "object", properties: { items: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 20 } }, required: ["items"], additionalProperties: false }) },
    effect: "read", parse: parseItems,
    run: (args, _scope, signal) => {
      assertCanPlan();
      if (signal.aborted) throw new ToolDeniedError("CANCELLED：任务已取消");
      const next = args.items;
      if (!Array.isArray(next) || next.some(item => typeof item !== "string")) throw new ToolInputError("计划条目必须为文字");
      items = next.filter((item): item is string => typeof item === "string");
      version += 1;
      scope.mode = "plan";
      recorder.emit("plan.updated", { planId: `plan-${version}`, items, status: "draft" }, context);
      return Promise.resolve(`已保存 ${items.length} 条计划；当前保持只读，尚未批准执行。`);
    },
  }, {
    definition: { name: "submit_plan", description: "将当前完整计划交给用户确认；批准后恢复 normal，每个写操作仍需单独确认。",
      inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    effect: "read", parse: parseEmpty,
    async run(_args, _scope, signal, call) {
      assertCanPlan();
      if (!items.length) throw new ToolDeniedError("PLAN_REQUIRED：请先提供完整计划");
      if (scope.mode !== "plan") throw new ToolDeniedError("PLAN_ALREADY_APPROVED：请先更新计划再提交");
      const submission = { ...call, arguments: { items: [...items] } };
      const fingerprint = approvalDigest({ ...submission, id: "plan-fingerprint" }, scope, workspace);
      if (rejected.has(fingerprint)) throw new ToolDeniedError("PREVIOUSLY_DENIED：本任务已拒绝相同计划，不自动重新询问");
      const digest = approvalDigest(submission, scope, workspace);
      const submittedVersion = version;
      // @anchor plan-submit：批准计划只切换模式，不授予任何文件写入批准
      const result = await requestApproval({ kind: "plan", callId: call.id, digest,
        summary: `完整计划：\n${items.map((item, index) => `${index + 1}. ${item}`).join("\n")}\n批准后每次写文件仍会单独确认。`,
      }, { approval, scope, recorder, signal });
      // 取消的审批已同步记录拒绝；循环可能已终止，不能再追加计划事件。
      if (signal.aborted) throw new ToolDeniedError("CANCELLED：计划审批已取消");
      if (result.decision === "allow" && !signal.aborted && submittedVersion === version
        && approvalDigest(submission, scope, workspace) === digest) {
        scope.mode = "normal";
        recorder.emit("plan.updated", { planId: `plan-${version}`, items, status: "approved" }, context);
        return "计划已批准，模式恢复 normal；尚未批准任何文件写入。";
      }
      rejected.add(fingerprint);
      recorder.emit("plan.updated", { planId: `plan-${submittedVersion}`, items, status: "rejected" }, context);
      throw new ToolDeniedError(`PLAN_DENIED：${result.reason}`);
    },
  }];
}
