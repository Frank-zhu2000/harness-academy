// 只取这次只读练习需要的字段。不要把整份供应商响应直接拼入下一次请求。
export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
export type Assistant = { role: "assistant"; content: string | null; tool_calls: ToolCall[] };
export type Tool = { role: "tool"; tool_call_id: string; content: string };
export type History = [Assistant, ...Tool[]];
export type Body = {
  model: string;
  stream: false;
  max_tokens: number;
  tools: typeof tools;
  messages: [{ role: "user"; content: string }] | [{ role: "user"; content: string }, ...History];
};

const task = '请先调用一次 read 工具读取 request.md，参数为 {"path":"request.md"}。根据工具返回的正文回答：如果名字为空，应当称呼对方什么？只回答两个汉字，不加标点或解释。';
const tools = [{ type: "function", function: {
  name: "read", description: "读取教学样本 request.md。",
  parameters: { type: "object", properties: { path: { type: "string", enum: ["request.md"] } },
    required: ["path"], additionalProperties: false },
} }];

export function request(model: string, history?: History): Body {
  const user: Body["messages"][0] = { role: "user", content: task };
  return { model, stream: false, max_tokens: 512, tools, messages: history ? [user, ...history] : [user] };
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toolCall(value: unknown): ToolCall {
  if (!record(value) || typeof value.id !== "string" || !value.id.trim() || value.type !== "function" ||
      !record(value.function) || typeof value.function.name !== "string" || !value.function.name.trim() ||
      typeof value.function.arguments !== "string") throw new Error("INVALID_RESPONSE");
  return { id: value.id, type: "function", function: { name: value.function.name, arguments: value.function.arguments } };
}

export function parseReply(raw: unknown): Assistant | string {
  if (!record(raw) || !Array.isArray(raw.choices) || raw.choices.length !== 1) throw new Error("INVALID_RESPONSE");
  const choice: unknown = raw.choices[0];
  if (!record(choice) || !record(choice.message) || choice.message.role !== "assistant") throw new Error("INVALID_RESPONSE");
  const { message, finish_reason: finish } = choice;
  if (message.function_call != null || (message.refusal != null && typeof message.refusal !== "string")) {
    throw new Error("INVALID_RESPONSE");
  }
  if (finish === "content_filter" || message.refusal) throw new Error("REFUSED");
  if (finish === "length") throw new Error("TRUNCATED");
  const content = message.content ?? null;
  const calls: unknown = message.tool_calls ?? [];
  if (!Array.isArray(calls) || (content !== null && typeof content !== "string")) throw new Error("INVALID_RESPONSE");
  if (finish === "stop" && calls.length === 0 && content?.trim()) return content.trim();
  if (finish !== "tool_calls" || !calls.length || calls.length > 8) throw new Error("INVALID_RESPONSE");
  const batch = calls.map(toolCall);
  if (new Set(batch.map(c => c.id)).size !== batch.length) throw new Error("INVALID_RESPONSE");
  return { role: "assistant", content, tool_calls: batch };
}

export function usage(raw: unknown) {
  const data = record(raw) && record(raw.usage) ? raw.usage : {};
  const count = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
  return { inputTokens: count(data.prompt_tokens), outputTokens: count(data.completion_tokens) };
}
