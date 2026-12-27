import type { Result } from "../types.ts";
import type { Assistant, History } from "./protocol.ts";

// 一条助手消息对应整批调用。每条工具消息按原编号接在它后面。
export function bridge(assistant: Assistant, results: readonly Result[]): History {
  if (results.length !== assistant.tool_calls.length) throw new Error("MISSING_RESULT");
  const history: History = [assistant];
  for (const { id, ok, text } of results) {
    history.push({ role: "tool", tool_call_id: id, content: JSON.stringify({ ok, text }) });
  }
  return history;
}
