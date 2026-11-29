import { ToolDefinitionSchema } from "@harness/contracts";
import type { JsonValue, ToolCall, ToolDefinition } from "@harness/contracts";
import type { RunScope, ToolExecutor, ToolResult } from "@harness/core";

export type RuntimeTool = {
  definition: ToolDefinition;
  effect: "read" | "write" | "state";
  parse(input: unknown): Record<string, JsonValue>;
  run(args: Record<string, JsonValue>, scope: RunScope, signal: AbortSignal, call: Readonly<ToolCall>): Promise<string>;
};

export class ToolInputError extends Error {
  constructor(message = "工具参数不符合定义") {
    super(message);
    this.name = "ToolInputError";
  }
}

export class ToolDeniedError extends Error {
  constructor(message: string) { super(message); this.name = "ToolDeniedError"; }
}

export const MAX_TOOL_OUTPUT_BYTES = 16 * 1024;
const TRUNCATION = "\n\n[输出已截断：仅展示工具结果开头。]";

export function truncateToolOutput(content: string): string {
  if (Buffer.byteLength(content, "utf8") <= MAX_TOOL_OUTPUT_BYTES) return content;
  const prefixBytes = Math.max(0, MAX_TOOL_OUTPUT_BYTES - Buffer.byteLength(TRUNCATION, "utf8"));
  const prefix = new TextDecoder().decode(Buffer.from(content, "utf8").subarray(0, prefixBytes), { stream: true });
  return `${prefix}${TRUNCATION}`;
}

export function createToolRegistry(tools: readonly RuntimeTool[]) {
  const byName = new Map<string, RuntimeTool>();
  const definitions = tools.map(tool => {
    if (tool.effect !== "read" && tool.effect !== "write" && tool.effect !== "state") throw new Error(`工具 effect 无效：${tool.definition.name}`);
    const definition = ToolDefinitionSchema.parse(tool.definition);
    if (byName.has(definition.name)) throw new Error(`重复工具：${definition.name}`);
    byName.set(definition.name, tool);
    return definition;
  });
  return {
    definitions: (): ToolDefinition[] => structuredClone(definitions),
    get: (name: string): RuntimeTool | undefined => byName.get(name),
  };
}

export type ToolRegistry = ReturnType<typeof createToolRegistry>;

function errorResult(callId: string, content: string): ToolResult {
  return { callId, content, isError: true, denied: false };
}

export function toolFailure(callId: string, error: unknown, signal: AbortSignal): ToolResult {
  if (signal.aborted) return { callId, content: "CANCELLED：工具调用已取消", isError: true, denied: true };
  if (error instanceof ToolDeniedError) return { callId, content: error.message, isError: true, denied: true };
  if (error instanceof ToolInputError) return errorResult(callId, `INVALID_ARGUMENTS：${error.message}`);
  if (error instanceof Error && /^(?:INVALID_PATH|PATH_OUTSIDE_WORKSPACE|FILE_NOT_FOUND|WORKSPACE_INVALID|NOT_A_FILE|FILE_TOO_LARGE)$/u.test(error.message)) {
    return errorResult(callId, `${error.message}：工具路径或大小检查未通过`);
  }
  return errorResult(callId, "TOOL_ERROR：工具执行失败");
}

export async function runRegisteredTool(call: ToolCall, tool: RuntimeTool, args: Record<string, JsonValue>, scope: RunScope, signal: AbortSignal): Promise<ToolResult> {
  try {
    if (signal.aborted) return errorResult(call.id, "CANCELLED：工具调用已取消");
    const content = await tool.run(args, scope, signal, structuredClone(call));
    if (signal.aborted) return errorResult(call.id, "CANCELLED：工具调用已取消");
    if (typeof content !== "string") return errorResult(call.id, "TOOL_ERROR：工具结果不是文本");
    return { callId: call.id, content: truncateToolOutput(content), isError: false, denied: false };
  } catch (error) { return toolFailure(call.id, error, signal); }
}

export function createRegistryExecutor(registry: ToolRegistry): ToolExecutor {
  return {
    definitions: () => registry.definitions(),
    async execute(call: ToolCall, scope: RunScope, signal: AbortSignal): Promise<ToolResult> {
      if (signal.aborted) return errorResult(call.id, "CANCELLED：工具调用已取消");
      const tool = registry.get(call.name);
      if (!tool) return errorResult(call.id, "UNKNOWN_TOOL：本课未登记该工具");
      if (tool.effect === "write") return { callId: call.id, content: "APPROVAL_REQUIRED：写工具必须经过策略执行器", isError: true, denied: true };
      if (tool.effect === "state") return { callId: call.id, content: "HOST_STATE_REQUIRED：状态副作用必须经过宿主策略执行器", isError: true, denied: true };
      try {
        // @anchor registry-execute：校验参数后执行已登记的 handler
        const args = tool.parse(structuredClone(call.arguments));
        return runRegisteredTool(call, tool, args, scope, signal);
      } catch (error) { return toolFailure(call.id, error, signal); }
    },
  };
}
