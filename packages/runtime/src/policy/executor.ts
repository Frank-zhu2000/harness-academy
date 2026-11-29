import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { ToolCall } from "@harness/contracts";
import type { ApprovalPort, ToolExecutor, ToolResult, TraceRecorder } from "@harness/core";
import { runRegisteredTool, ToolDeniedError, toolFailure, ToolInputError, type ToolRegistry } from "../tools/registry.js";
import { approvalDigest, requestApproval } from "./approval.js";
import { resolveWorkspacePath } from "./workspace.js";
import { runBeforeHooks, runAfterHooks } from "../extensions/hooks.js";
import type { BeforeToolHook, AfterToolHook } from "../extensions/hooks.js";

export function createPolicyExecutor(registry: ToolRegistry, options: { workspace: string; approval: ApprovalPort; recorder: TraceRecorder; beforeHooks?: readonly BeforeToolHook[]; afterHooks?: readonly AfterToolHook[] }): ToolExecutor {
  const consumed = new Set<string>();
  const denied = new Set<string>();
  const resolved = (call: ToolCall, scope: Parameters<ToolExecutor["execute"]>[1]) => (hookId: string, decision: Awaited<ReturnType<BeforeToolHook>>) => {
    // @anchor hook-result：记录只读钩子的决定或观察告警
    options.recorder.emit("hook.resolved", { hookId, callId: call.id, ...decision }, { agentId: scope.agentId, parentAgentId: scope.parentAgentId, anchorId: "hook-result" });
  };
  const execute: ToolExecutor["execute"] = async (call, scope, signal): Promise<ToolResult> => {
      try {
        if (signal.aborted) throw new Error("CANCELLED");
        const key = `${scope.agentId}:${call.id}`;
        if (consumed.has(key)) throw new ToolDeniedError("CALL_REPLAY：同一调用不能重复执行");
        consumed.add(key);
        const tool = registry.get(call.name);
        if (!tool) return { callId: call.id, content: "UNKNOWN_TOOL：本课未登记该工具", isError: true, denied: false };
        const args = tool.parse(structuredClone(call.arguments));
        const checked = await runBeforeHooks(options.beforeHooks ?? [], { ...call, arguments: structuredClone(args) }, scope, { signal, onResolved: resolved(call, scope) });
        if (checked.decision === "deny") throw new ToolDeniedError(`HOOK_DENIED：${checked.reason}`);
        if (tool.effect === "read") return runRegisteredTool(call, tool, args, scope, signal);
        if (scope.mode !== "normal" || scope.depth > 0) throw new ToolDeniedError("READONLY：计划、只读模式和子任务不允许写入");
        if (tool.effect === "state") return runRegisteredTool(call, tool, args, scope, signal);
        if (typeof args.path !== "string") throw new ToolInputError("写工具需要工作区相对路径");
        const workspace = await realpath(options.workspace);
        const filename = await resolveWorkspacePath(workspace, args.path, "write");
        try {
          if (!(await stat(filename)).isFile()) throw new Error("NOT_A_FILE");
        } catch (error) {
          if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
        }
        const relativePath = path.relative(workspace, filename).split(path.sep).join("/");
        const boundCall: ToolCall = { ...call, arguments: { ...args, path: relativePath } };
        const fingerprint = approvalDigest({ ...boundCall, id: "denial-fingerprint" }, scope, workspace);
        if (denied.has(fingerprint)) throw new ToolDeniedError("PREVIOUSLY_DENIED：本任务已拒绝相同操作，不自动重试");
        const originalDigest = approvalDigest(call, scope, workspace);
        const digest = approvalDigest(boundCall, scope, workspace);
        // @anchor policy-approval：审批绑定本次调用、规范化参数、模式与真实工作区
        const result = await requestApproval({ kind: "tool", callId: call.id, digest,
          summary: `工具：${call.name}\n路径：${relativePath}\n规范化参数：\n${JSON.stringify(boundCall.arguments, null, 2)}\n完整写入内容：\n${typeof boundCall.arguments.content === "string" ? boundCall.arguments.content : "（无文本内容）"}`,
        }, { approval: options.approval, scope, recorder: options.recorder, signal });
        if (result.decision === "deny") {
          denied.add(fingerprint);
          throw new ToolDeniedError(`APPROVAL_DENIED：${result.reason}`);
        }
        if (signal.aborted) throw new Error("CANCELLED");
        if (approvalDigest(call, scope, workspace) !== originalDigest || approvalDigest(boundCall, scope, workspace) !== digest
          || await realpath(options.workspace) !== workspace) throw new ToolDeniedError("APPROVAL_CHANGED：调用或运行范围已改变，批准失效");
        if (await resolveWorkspacePath(workspace, args.path, "write") !== filename
          || await resolveWorkspacePath(workspace, relativePath, "write") !== filename) {
          throw new ToolDeniedError("APPROVAL_CHANGED：写入目标已改变，批准失效");
        }
        return runRegisteredTool(boundCall, tool, structuredClone(boundCall.arguments), scope, signal);
      } catch (error) { return toolFailure(call.id, error, signal); }
  };
  return {
    definitions: () => registry.definitions(),
    async execute(call, scope, signal) {
      const result = await execute(call, scope, signal);
      await runAfterHooks(options.afterHooks ?? [], call, result, { signal, onResolved: resolved(call, scope) });
      return result;
    },
  };
}
