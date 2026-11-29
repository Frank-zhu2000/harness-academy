import { DelegationTasksSchema } from "@harness/contracts";
import type { RunResult, RunScope, TraceRecorder } from "@harness/core";
import { ToolDeniedError, ToolInputError } from "../tools/registry.js";

export interface DelegateOptions {
  parent: RunScope;
  runChild(scope: RunScope, input: string): Promise<RunResult>;
  recorder: TraceRecorder;
  signal: AbortSignal;
}
const stopped = (status: RunResult["status"], code: string, content: string): RunResult => ({ status, code, content, messages: [] });

export async function delegateTasks(tasks: readonly { id: string; input: string }[], options: DelegateOptions): Promise<RunResult[]> {
  if (options.parent.depth !== 0) throw new ToolDeniedError("DELEGATION_DEPTH：只允许一层只读委派");
  const parsed = DelegationTasksSchema.safeParse(tasks);
  if (!parsed.success) throw new ToolInputError("DELEGATION_INPUT：需要 1—8 个 ID 不重复的短任务");
  const { parent, recorder, signal } = options;
  const context = { agentId: parent.agentId, parentAgentId: parent.parentAgentId, anchorId: "delegate-start" };
  const existing = new Set(recorder.read().events.filter(event => event.type === "agent.started").map(event => event.payload.childId));
  if (parsed.data.some(task => existing.has(`${parent.agentId}-${task.id}`))) throw new ToolInputError("DELEGATION_INPUT：子任务 ID 在本次运行中已使用");
  const results = parsed.data.map(() => stopped("cancelled", "CANCELLED", "未启动的子任务已取消"));
  let cursor = 0;
  async function worker(): Promise<void> {
    while (!signal.aborted) {
      const index = cursor++;
      const task = parsed.success ? parsed.data[index] : undefined;
      if (!task) return;
      if (parent.budget.remaining <= 0) { results[index] = stopped("step-limit", "REQUEST_BUDGET", "共享模型预算已耗尽，子任务未启动"); continue; }
      const child: RunScope = { agentId: `${parent.agentId}-${task.id}`, parentAgentId: parent.agentId, depth: 1, mode: "readonly", budget: parent.budget };
      // @anchor delegate-start：子任务共享预算，但使用独立只读运行范围
      recorder.emit("agent.started", { childId: child.agentId, task: task.input }, context);
      let result: RunResult;
      try { result = await options.runChild(child, task.input); }
      catch { result = stopped(signal.aborted ? "cancelled" : "failed", signal.aborted ? "CANCELLED" : "CHILD_ERROR", signal.aborted ? "子任务已取消" : "子任务未完成，未记录原始异常"); }
      const childContext = { agentId: child.agentId, parentAgentId: parent.agentId, anchorId: null };
      const events = recorder.read().events.filter(event => event.agentId === child.agentId);
      // 回调端口异常或只返回结果时，由宿主补记生命周期；不制造模型响应。
      if (!events.some(event => event.type === "run.started")) recorder.emit("run.started", { input: task.input, mode: "readonly" }, childContext);
      if (!events.some(event => event.type === "run.finished")) recorder.emit("run.finished", { status: result.status, content: result.content, code: result.code }, childContext);
      results[index] = structuredClone(result);
      // @anchor delegate-collect：按实际完成顺序收集，返回值仍按任务输入顺序
      recorder.emit("agent.finished", { childId: child.agentId, status: result.status, content: result.content }, { ...context, anchorId: "delegate-collect" });
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, parsed.data.length) }, worker));
  return results;
}
