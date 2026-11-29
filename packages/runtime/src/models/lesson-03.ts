import { createHash } from "node:crypto";
import type { ModelPort, ModelResponse } from "@harness/core";
import { createScriptedModel } from "./scripted.js";

export const HELLO_WORKSPACE_CODE = [
  "export function greet(name: string): string {",
  '  const displayName = name.trim() || "朋友";',
  "  return `你好，${displayName}！`;",
  "}", "",
].join("\n");

export const HELLO_WORKSPACE_INPUT = "读取 request.md，提出完整计划并提交确认；计划批准后为 hello.ts 单独申请写入，再读回核对文件内容。只检查文本，不执行生成的程序。";
// 固定示例输入的指纹；只归一化换行和首尾空白，不把修改后的需求当作同一案例。
const REQUEST_SHA256 = "2744c617297544220052025c480543bfb8a098da86dd05efacfb2bbcf0e9165c";

export function createLesson03Model(): ModelPort {
  const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
  const scripted = createScriptedModel([
    { message: { id: "lesson-03-read", role: "assistant", source: "model", content: "先读取实际需求。", toolCalls: [{ id: "read-request", name: "read_file", arguments: { path: "request.md" } }] }, finish: "tools", usage },
    { message: { id: "lesson-03-plan", role: "assistant", source: "model", content: "将需求拆成可检查的计划。", toolCalls: [{ id: "update-plan", name: "update_plan", arguments: { items: [
      "依据 request.md 创建导出 greet(name: string): string 的 hello.ts。",
      "为完整文件内容申请单次写入批准；拒绝后停止，不改名重试。",
      "读回核对文本符合预期；不执行生成程序，不声称测试运行通过。",
    ] } }] }, finish: "tools", usage },
    { message: { id: "lesson-03-submit", role: "assistant", source: "model", content: "等待计划审批。", toolCalls: [{ id: "submit-plan", name: "submit_plan", arguments: {} }] }, finish: "tools", usage },
    { message: { id: "lesson-03-write", role: "assistant", source: "model", content: "计划已经通过；具体文件写入仍需单独批准。", toolCalls: [{ id: "write-hello", name: "write_file", arguments: { path: "hello.ts", content: HELLO_WORKSPACE_CODE } }] }, finish: "tools", usage },
    { message: { id: "lesson-03-verify", role: "assistant", source: "model", content: "读回已写入文件，只核对文本。", toolCalls: [{ id: "read-verify", name: "read_file", arguments: { path: "hello.ts" } }] }, finish: "tools", usage },
    { message: { id: "lesson-03-answer", role: "assistant", source: "model", content: "已读回核对 hello.ts，文件内容符合要求；未执行生成程序，也未运行其测试。" }, finish: "complete", usage },
  ]);
  return {
    complete(request, signal) {
      const latest = [...request.messages].reverse().find(message => message.role === "tool");
      let failure: string | null = null;
      if (latest && /^(?:[A-Z_]+)：/u.test(latest.content)) failure = "工具被拒绝或执行失败；本次任务尚未完成，已停止，不自动重试被拒绝操作。";
      if (!failure && latest?.toolCallId === "read-request" && createHash("sha256").update(latest.content.replaceAll("\r\n", "\n").trim()).digest("hex") !== REQUEST_SHA256) failure = "本确定性演示只支持附带的 hello-workspace 需求，当前需求不匹配，未写入文件。";
      if (!failure && latest?.toolCallId === "read-verify" && latest.content !== HELLO_WORKSPACE_CODE) failure = "读回内容与本案例固定预期不同，不能报告核对通过。";
      if (failure) return Promise.resolve({ message: { id: "lesson-03-stopped", role: "assistant", source: "model", content: failure }, finish: "refusal", usage });
      return scripted.complete(request, signal);
    },
  };
}
