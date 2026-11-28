import type { ModelPort, ModelResponse } from "@harness/core";
import { createScriptedModel } from "./scripted.js";

export function createLesson02Model(): ModelPort {
  const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
  const scripted = createScriptedModel([
    {
      message: {
        id: "lesson-02-inspect",
        role: "assistant",
        source: "model",
        content: "先列出工作区，再读取 request.md；每次调用都由宿主按 ID 记录结果。",
        toolCalls: [
          { id: "list-root", name: "list_dir", arguments: { path: "." } },
          { id: "read-request", name: "read_file", arguments: { path: "request.md" } },
        ],
      },
      finish: "tools",
      usage,
    },
    {
      message: {
        id: "lesson-02-answer",
        role: "assistant",
        source: "model",
        content: "已完成目录检查和需求读取。工具名称、参数、调用 ID 与结果都被标准化记录；下一课再加入写入审批。",
      },
      finish: "complete",
      usage,
    },
  ]);
  return {
    complete(request, signal) {
      const results = request.messages.filter(message => message.role === "tool");
      if (results.some(message => /^(?:[A-Z_]+)：/u.test(message.content))) {
        return Promise.resolve({
          message: { id: "lesson-02-read-failed", role: "assistant", source: "model", content: "工具结果中存在错误，因此本次检查尚未完成。" },
          finish: "refusal",
          usage,
        });
      }
      return scripted.complete(request, signal);
    },
  };
}
