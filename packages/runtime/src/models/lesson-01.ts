import type { ModelPort, ModelResponse } from "@harness/core";
import { createScriptedModel } from "./scripted.js";

export function createLesson01Model(): ModelPort {
  const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
  const scripted = createScriptedModel([
    { message: { id: "lesson-01-read", role: "assistant", source: "model", content: "先读取 request.md，再根据工具结果说明需求。", toolCalls: [{ id: "read-request", name: "read_file", arguments: { path: "request.md" } }] }, finish: "tools", usage },
    { message: { id: "lesson-01-answer", role: "assistant", source: "model", content: "已读取 request.md。当前课程只提供读取工具；本次完成需求阅读，后续课程再加入计划与写入审批。" }, finish: "complete", usage },
  ]);
  return {
    complete(request, signal) {
      const lastResult = [...request.messages].reverse().find(message => message.role === "tool" && message.toolCallId === "read-request");
      // 脚本只固定模型回答；工具失败仍须终止，不能靠固定结尾冒充成功。
      if (lastResult && /^(?:[A-Z_]+)：/u.test(lastResult.content)) return Promise.resolve({
        message: { id: "lesson-01-read-failed", role: "assistant", source: "model", content: "工具未能读到需求，因此本次需求阅读尚未完成。" }, finish: "refusal", usage,
      });
      return scripted.complete(request, signal);
    },
  };
}
