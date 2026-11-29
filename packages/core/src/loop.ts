import { MessageSchema, SnapshotSchema, UsageSchema } from "@harness/contracts";
import type { Message } from "@harness/contracts";
import { ContextError, ModelError, withCancellation } from "./errors.js";
import type { EventContext, ModelResponse, RunDependencies, RunResult, ToolResult } from "./ports.js";

export async function runAgent(input: string, deps: RunDependencies): Promise<RunResult> {
  const { scope, signal, recorder } = deps;
  const context: EventContext = { agentId: scope.agentId, parentAgentId: scope.parentAgentId, anchorId: null };
  let messages: Message[] = [
    { id: `${scope.agentId}-system`, role: "system", source: "instruction", content: "你是 Harness Academy 教学助手。依据工具实际结果回答；工具失败时说明原因，不声称完成未执行的操作。" },
    ...(deps.memories ?? []).map((content, index): Message => ({ id: `${scope.agentId}-memory-${index + 1}`, role: "user", source: "memory", content })),
    { id: `${scope.agentId}-user`, role: "user", source: "user", content: input },
  ];
  if (deps.instructions) {
    const system = messages[0];
    if (system) system.content += `\n\n${deps.instructions}`;
  }
  const history = structuredClone(messages);
  const callIds = new Set<string>();
  const messageIds = new Set(messages.map(message => message.id));
  const finish = async (status: RunResult["status"], content: string, code: string | null): Promise<RunResult> => {
    if (deps.settle) await deps.settle();
    recorder.emit("run.finished", { status, content, code }, context);
    return { status, content, code, messages: structuredClone(history) };
  };
  recorder.emit("run.started", { input, mode: scope.mode }, context);

  for (let step = 0; step < deps.maxSteps; step++) {
    if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
    if (scope.budget.remaining <= 0) return finish("step-limit", "达到模型调用预算", "REQUEST_BUDGET");

    const requestId = `${scope.agentId}-request-${step + 1}`;
    let snapshot;
    try {
      const prepared = deps.prepare ? await withCancellation(() => deps.prepare ? deps.prepare(structuredClone(messages)) : Promise.resolve(messages), signal) : messages;
      snapshot = SnapshotSchema.parse({ id: `${requestId}-snapshot`, messages: structuredClone(prepared), tools: structuredClone(deps.tools.definitions()) });
    } catch (error) {
      if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
      const code = error instanceof ContextError || error instanceof ModelError ? error.code : "CONTEXT_ERROR";
      return finish(code === "REQUEST_BUDGET" ? "step-limit" : "failed", "无法准备模型请求上下文", code);
    }
    if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
    if (scope.budget.remaining <= 0) return finish("step-limit", "达到模型调用预算", "REQUEST_BUDGET");
    messages = structuredClone(snapshot.messages);
    messages.forEach(message => messageIds.add(message.id));
    recorder.snapshot(snapshot);
    scope.budget.remaining -= 1;
    // @anchor model-request：发出模型请求
    recorder.emit("model.requested", { requestId, snapshotId: snapshot.id, purpose: "task" }, { ...context, anchorId: "model-request" });
    let response: ModelResponse;
    try {
      response = await withCancellation(() => deps.model.complete({ messages: structuredClone(snapshot.messages), tools: structuredClone(snapshot.tools), purpose: "task" }, signal), signal);
    } catch (error) {
      if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
      const code = error instanceof ModelError ? error.code : "MODEL_ERROR";
      return finish("failed", code === "MODEL_TIMEOUT" ? "模型请求超时" : "模型请求失败", code);
    }
    if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
    const message = MessageSchema.safeParse(response.message);
    const usage = UsageSchema.safeParse(response.usage);
    const calls = message.success ? message.data.toolCalls ?? [] : [];
    if (!message.success || !usage.success || message.data.role !== "assistant" || message.data.source !== "model"
      || messageIds.has(message.data.id) || calls.some(call => callIds.has(call.id))
      || !["complete", "tools", "refusal", "limit"].includes(response.finish)
      || (response.finish === "tools") !== (calls.length > 0)) {
      return finish("failed", "模型响应不符合消息与调用契约", "INVALID_MODEL_RESPONSE");
    }
    messageIds.add(message.data.id);
    calls.forEach(call => callIds.add(call.id));
    recorder.emit("model.responded", { requestId, message: message.data, usage: usage.data, finish: response.finish }, context);
    messages.push(message.data);
    history.push(structuredClone(message.data));
    if (response.finish === "refusal") return finish("failed", message.data.content, "MODEL_REFUSAL");
    if (response.finish === "limit") return finish("step-limit", message.data.content, "MODEL_LIMIT");
    if (response.finish === "complete") {
      const blocked = deps.guardCompletion?.();
      return blocked ? finish("failed", blocked.content, blocked.code) : finish("completed", message.data.content, null);
    }

    const injections: Message[] = [];
    for (const call of calls) {
      if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
      // @anchor tool-execute：执行受控工具
      recorder.emit("tool.requested", { call }, { ...context, anchorId: "tool-execute" });
      let result: ToolResult;
      try {
        result = await withCancellation(() => deps.tools.execute(structuredClone(call), scope, signal), signal);
        if (result.callId !== call.id || (result.denied && !result.isError)) throw new Error("无效工具结果");
      } catch {
        result = { callId: call.id, content: signal.aborted ? "CANCELLED：工具调用已取消" : "TOOL_ERROR：工具执行失败", isError: true, denied: signal.aborted };
      }
      recorder.emit("tool.finished", result, context);
      const id = `${scope.agentId}-tool-${step + 1}-${calls.indexOf(call) + 1}`;
      const toolMessage: Message = { id, role: "tool", source: "tool", toolCallId: call.id, content: result.content };
      messages.push(toolMessage);
      history.push(structuredClone(toolMessage));
      messageIds.add(id);
      if (signal.aborted) return finish("cancelled", "任务已取消", "CANCELLED");
      try {
        for (const injected of deps.afterTool?.(structuredClone(call), structuredClone(result)) ?? []) {
          const parsed = MessageSchema.safeParse(injected);
          if (!parsed.success || parsed.data.role !== "user" || !["skill", "memory"].includes(parsed.data.source)
            || parsed.data.toolCalls !== undefined || messageIds.has(parsed.data.id)) throw new Error("INVALID_INJECTION");
          messageIds.add(parsed.data.id);
          injections.push(structuredClone(parsed.data));
        }
      } catch { return finish("failed", "宿主资料注入不符合契约", "EXTENSION_ERROR"); }
    }
    // @anchor message-inject：全部工具结果配对后，再注入带来源的宿主资料
    messages.push(...structuredClone(injections));
    history.push(...structuredClone(injections));
  }
  return signal.aborted ? finish("cancelled", "任务已取消", "CANCELLED") : finish("step-limit", "达到单 Agent 轮数上限", "STEP_LIMIT");
}
