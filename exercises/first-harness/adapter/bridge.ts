import type { Result } from "../types.ts";
import type { Assistant, History } from "./protocol.ts";

// 这里保留了模型提出的调用，却忘了把执行结果一同交回。只改这个函数。
export function bridge(assistant: Assistant, results: readonly Result[]): History {
  if (results.length !== assistant.tool_calls.length) throw new Error("MISSING_RESULT");
  return [assistant];
}
