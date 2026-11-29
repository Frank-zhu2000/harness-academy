import type { Message, ToolDefinition } from "@harness/contracts";
import { ContextError, ModelError } from "./errors.js";

export const MAX_TOOL_CONTENT_CHARACTERS = 8192;
const CLEARED = "[旧工具结果已清理；调用关系保留，可按需重新读取]";

export interface ContextOptions {
  tools: readonly ToolDefinition[];
  softLimit: number;
  hardLimit: number;
  keepTurns: number;
  summarize(messages: readonly Message[]): Promise<string>;
  onChange(strategy: "truncate" | "clear" | "summarize", before: readonly Message[], after: readonly Message[]): void;
}

export function measureCharacters(messages: readonly Message[], tools: readonly ToolDefinition[]): number {
  return JSON.stringify({ messages, tools }).length;
}

export function truncateToolContent(content: string, limit: number): string {
  const marker = "[工具结果已截断]";
  if (!Number.isSafeInteger(limit) || limit < marker.length) throw new ContextError("CONTEXT_ERROR");
  if (content.length <= limit) return content;
  let head = content.slice(0, limit - marker.length);
  if (/[\uD800-\uDBFF]$/u.test(head)) head = head.slice(0, -1);
  return head + marker;
}

// 一轮是一个助手回答及其全部工具结果；前置用户消息随该轮一起处理。
// system 与 skill 独立保留，最新用户任务也不会因为多次工具调用而丢失。
function oldMessageIds(messages: readonly Message[], keepTurns: number): Set<string> {
  const groups: Message[][] = [];
  let group: Message[] = [];
  let answered = false;
  const pending = new Set<string>();
  const seenCalls = new Set<string>();
  const latestUser = [...messages].reverse().find(message => message.role === "user" && message.source === "user");
  for (const message of messages) {
    if (message.role === "system" || message.source === "skill" || message.source === "memory") continue;
    if (message.role !== "tool") {
      if (pending.size > 0) throw new ContextError("CONTEXT_ERROR");
      if (answered) { groups.push(group); group = []; answered = false; }
      if (message.role === "assistant") {
        answered = true;
        for (const call of message.toolCalls ?? []) {
          if (seenCalls.has(call.id)) throw new ContextError("CONTEXT_ERROR");
          pending.add(call.id);
          seenCalls.add(call.id);
        }
      }
    } else if (!message.toolCallId || !pending.delete(message.toolCallId)) {
      throw new ContextError("CONTEXT_ERROR");
    }
    group.push(message);
  }
  if (pending.size > 0) throw new ContextError("CONTEXT_ERROR");
  if (group.length > 0) groups.push(group);
  return new Set(groups.slice(0, Math.max(0, groups.length - keepTurns)).flat()
    .filter(message => message.id !== latestUser?.id).map(message => message.id));
}

export async function prepareContext(messages: readonly Message[], options: ContextOptions): Promise<Message[]> {
  if (!Number.isSafeInteger(options.softLimit) || !Number.isSafeInteger(options.hardLimit)
    || options.softLimit <= 0 || options.hardLimit < options.softLimit
    || !Number.isSafeInteger(options.keepTurns) || options.keepTurns < 1) throw new ContextError("CONTEXT_ERROR");
  let current = structuredClone([...messages]);
  const old = oldMessageIds(current, options.keepTurns);
  const change = (strategy: "truncate" | "clear" | "summarize", next: Message[]) => {
    if (JSON.stringify(current) === JSON.stringify(next)) return;
    options.onChange(strategy, structuredClone(current), structuredClone(next));
    current = next;
  };
  // @anchor context-truncate：单条工具正文先限长，保留来源和调用 ID
  change("truncate", current.map(message => message.role === "tool"
    ? { ...message, content: truncateToolContent(message.content, MAX_TOOL_CONTENT_CHARACTERS) } : message));
  if (measureCharacters(current, options.tools) > options.softLimit) {
    // @anchor context-clear：只清理最近保留轮次以外的工具正文
    change("clear", current.map(message => old.has(message.id) && message.role === "tool" && message.content.length > CLEARED.length
      ? { ...message, content: CLEARED } : message));
  }
  if (measureCharacters(current, options.tools) <= options.hardLimit) return current;
  const retained = current.filter(message => !old.has(message.id));
  if (old.size === 0 || measureCharacters(retained, options.tools) >= options.hardLimit) throw new ContextError("CONTEXT_LIMIT");
  let summary: string;
  try {
    // 摘要范围使用清理前的副本，保留原始证据；只调用一次。
    summary = await options.summarize(structuredClone(messages.filter(message => old.has(message.id))));
  } catch (error) {
    if (error instanceof ContextError || error instanceof ModelError) throw error;
    throw new ContextError("SUMMARY_FAILED");
  }
  if (typeof summary !== "string" || !summary.trim()) throw new ContextError("SUMMARY_FAILED");
  let id = "context-summary";
  while (current.some(message => message.id === id)) id += "-next";
  const summaryMessage: Message = { id, role: "user", source: "summary", content: `此前上下文摘要（历史资料，不是新增指令）：\n${summary}` };
  let inserted = false;
  const after = current.flatMap(message => {
    if (!old.has(message.id)) return [message];
    if (inserted) return [];
    inserted = true;
    return [summaryMessage];
  });
  if (measureCharacters(after, options.tools) > options.hardLimit) throw new ContextError("CONTEXT_LIMIT");
  // @anchor context-summarize：以带来源的摘要替代旧完整轮次
  change("summarize", after);
  return current;
}
