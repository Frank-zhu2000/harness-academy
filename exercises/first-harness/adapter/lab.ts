import { isDeepStrictEqual } from "node:util";
import type { Harness, Result } from "../types.ts";
import type { Assistant, Body, History, ToolCall } from "./protocol.ts";
import { parseReply, record, request, usage } from "./protocol.ts";

export type Send = (body: Body) => Promise<unknown>;
export type Link = (assistant: Assistant, results: readonly Result[]) => History;
type Options = {
  send: Send;
  model: string;
  bridge: Link;
  readAll: Harness["readAll"];
  who?: string;
  limit?: 1 | 2;
};
export type Attempt = ReturnType<typeof usage> & { carriesText: boolean; responded: boolean };
const failures = new Set(["TIMEOUT", "REFUSED", "TRUNCATED", "NETWORK", "HTTP", "RATE_LIMIT", "AUTH", "LIMIT",
  "BAD_READ", "MISSING_RESULT", "CONFIG"]);
export const sample = (who: string) => "创建 hello.ts，导出 greet(name: string)。用中文问好，空名字用" + who + "。";

// 只允许读取内存里的固定样本。未知工具与无效参数也各有一条同编号回执。
function execute(call: ToolCall, text: string, readAll: Options["readAll"]): Result {
  const fail = (reason: string) => ({ id: call.id, ok: false, text: reason });
  if (call.function.name !== "read") return fail("UNKNOWN_TOOL");
  let args: unknown;
  try { args = JSON.parse(call.function.arguments); } catch { return fail("INVALID_INPUT"); }
  if (!record(args) || Object.keys(args).length !== 1 || typeof args.path !== "string" || !args.path.trim()) {
    return fail("INVALID_INPUT");
  }
  if (args.path !== "request.md") return fail("NOT_FOUND");
  const results = readAll([{ id: call.id, name: "read", input: args.path }], new Map([[args.path, text]]));
  const result = { id: call.id, ok: true, text };
  if (!isDeepStrictEqual(results, [result])) throw new Error("BAD_READ");
  return result;
}

// 在本机检查即将发送的消息。遗漏或改错回执时，不浪费第二次付费请求。
function validate(link: Link, assistant: Assistant, results: Result[]): History {
  const input = structuredClone(assistant);
  const rows = structuredClone(results);
  const draft = link(input, rows);
  // 即使返回了正确的副本，原始调用和回执也应保留，供后续复核。
  if (!isDeepStrictEqual(input, assistant) || !isDeepStrictEqual(rows, results)) throw new Error("MISSING_RESULT");
  const [original, ...messages] = draft;
  if (!isDeepStrictEqual(original, assistant) || messages.length !== results.length) throw new Error("MISSING_RESULT");
  for (const [index, message] of messages.entries()) {
    const result = results[index];
    if (!result || message.role !== "tool" || message.tool_call_id !== result.id ||
        typeof message.content !== "string" || Object.keys(message).length !== 3) throw new Error("MISSING_RESULT");
    let payload: unknown;
    try { payload = JSON.parse(message.content); } catch { throw new Error("MISSING_RESULT"); }
    if (!isDeepStrictEqual(payload, { ok: result.ok, text: result.text })) throw new Error("MISSING_RESULT");
  }
  return draft;
}

export async function exercise({ send, model, bridge, readAll, who = "朋友", limit = 2 }: Options) {
  const attempts: Attempt[] = [];
  let read = false;
  const stop = (reason: string) => ({ stop: reason, attempts, read });
  async function ask(body: Body) {
    const attempt: Attempt = { carriesText: read && body.messages.length > 1, responded: false, ...usage(null) };
    attempts.push(attempt);
    const raw = await send(body);
    Object.assign(attempt, usage(raw), { responded: true });
    return parseReply(raw);
  }
  try {
    const first = await ask(request(model));
    if (typeof first === "string") return stop("NO_CALL");
    const results = first.tool_calls.map(call => execute(call, sample(who), readAll));
    read = results.some(result => result.ok);
    if (!read) return stop("NO_READ");
    if (limit === 1) return stop("limit");
    const history = validate(bridge, first, results);
    const answer = await ask(request(model, history));
    if (typeof answer !== "string") return stop("CALL_AGAIN");
    return stop(answer === who ? "done" : "ANSWER_MISMATCH");
  } catch (error) {
    return stop(error instanceof Error && failures.has(error.message) ? error.message : "INVALID_RESPONSE");
  }
}

// 离线模型只根据收到的消息回答。把文件放在宿主进程里，并不会让模型看见它。
export const simulate: Send = body => {
  if (body.messages.length === 1) {
    const tool = { id: "call_73", type: "function", function: { name: "read", arguments: '{"path":"request.md"}' } };
    return Promise.resolve({ choices: [{ finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [tool] } }] });
  }
  const reply = body.messages[2];
  const data: unknown = reply ? JSON.parse(reply.content) : null;
  const content = record(data) && data.ok === true && typeof data.text === "string"
    ? /空名字用(.+?)。/u.exec(data.text)?.[1] : undefined;
  return Promise.resolve({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: content ?? "未收到" } }] });
};
