import { z } from "zod";
import { IdSchema } from "./shared.js";

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export const JsonSchema: z.ZodType<JsonValue> = z.lazy(() => z.union([
  z.null(), z.boolean(), z.number().finite(), z.string(), z.array(JsonSchema), z.record(z.string(), JsonSchema),
]));

export const JsonObjectSchema = z.record(z.string(), JsonSchema);
export const RunModeSchema = z.enum(["normal", "plan", "readonly"]);
export const RunStatusSchema = z.enum(["completed", "failed", "cancelled", "step-limit"]);

export const ToolCallSchema = z.object({ id: IdSchema, name: IdSchema, arguments: JsonObjectSchema }).strict();

export const MessageSchema = z.object({
  id: IdSchema, role: z.enum(["system", "user", "assistant", "tool"]), content: z.string(),
  source: z.enum(["instruction", "user", "model", "tool", "skill", "memory", "summary"]),
  toolCalls: z.array(ToolCallSchema).optional(), toolCallId: IdSchema.optional(),
}).strict().superRefine((message, ctx) => {
  if (message.role === "tool") {
    if (!message.toolCallId || message.source !== "tool") {
      ctx.addIssue({ code: "custom", message: "工具消息必须关联调用 ID 并标注工具来源" });
    }
  } else if (message.toolCallId !== undefined) {
    ctx.addIssue({ code: "custom", path: ["toolCallId"], message: "只有工具结果可以携带调用关联" });
  }
  if (message.toolCalls !== undefined && message.role !== "assistant") {
    ctx.addIssue({ code: "custom", path: ["toolCalls"], message: "只有助手消息可以请求工具" });
  }
  const ids = new Set<string>();
  message.toolCalls?.forEach((call, index) => {
    if (ids.has(call.id)) ctx.addIssue({ code: "custom", path: ["toolCalls", index, "id"], message: "一条消息内的调用 ID 不能重复" });
    ids.add(call.id);
  });
});

export const ToolDefinitionSchema = z.object({ name: IdSchema, description: z.string(), inputSchema: JsonObjectSchema }).strict();

export const UsageSchema = z.object({
  source: z.enum(["reported", "estimated", "unknown"]),
  inputTokens: z.number().int().nonnegative().nullable(), outputTokens: z.number().int().nonnegative().nullable(),
}).strict().superRefine((usage, ctx) => {
  if (usage.source === "unknown" && (usage.inputTokens !== null || usage.outputTokens !== null)) {
    ctx.addIssue({ code: "custom", message: "未知用量必须保留为 null" });
  }
});

export const SnapshotSchema = z.object({ id: IdSchema, messages: z.array(MessageSchema), tools: z.array(ToolDefinitionSchema) })
  .strict().superRefine((snapshot, ctx) => {
    const messageIds = new Set<string>();
    snapshot.messages.forEach((message, index) => {
      if (messageIds.has(message.id)) ctx.addIssue({ code: "custom", path: ["messages", index, "id"], message: "快照内的消息 ID 重复" });
      messageIds.add(message.id);
    });
    const toolNames = new Set<string>();
    snapshot.tools.forEach((tool, index) => {
      if (toolNames.has(tool.name)) ctx.addIssue({ code: "custom", path: ["tools", index, "name"], message: "快照内的工具名重复" });
      toolNames.add(tool.name);
    });
  });

export const ApprovalSchema = z.object({
  id: IdSchema, callId: IdSchema, digest: IdSchema, kind: z.enum(["tool", "plan", "memory"]), summary: z.string(),
}).strict();

export const MemoryEntriesSchema = z.array(z.string().min(1).max(300).refine(text => text.trim().length > 0))
  .refine(entries => entries.reduce((sum, text) => sum + text.length, 0) <= 2000);
export const DelegationTasksSchema = z.array(z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).max(64),
  input: z.string().min(1).max(8000),
}).strict()).min(1).max(8).refine(tasks => new Set(tasks.map(task => task.id)).size === tasks.length);

export type ToolCall = z.infer<typeof ToolCallSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;
export type Usage = z.infer<typeof UsageSchema>;
export type Snapshot = z.infer<typeof SnapshotSchema>;
export type ApprovalRequest = z.infer<typeof ApprovalSchema>;
export type RunMode = z.infer<typeof RunModeSchema>;
export type RunStatus = z.infer<typeof RunStatusSchema>;
