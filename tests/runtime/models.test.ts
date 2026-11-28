import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelRequest, ModelResponse } from "@harness/core";
import { createLiveModel, createScriptedModel } from "@harness/runtime";

const request: ModelRequest = {
  messages: [{ id: "u1", role: "user", source: "user", content: "读取文件" }],
  tools: [{ name: "read_file", description: "读取文件", inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } }],
  purpose: "task",
};
const config = { baseURL: "https://fixture.invalid/v1", model: "fixture-model", apiKey: "fixture-token-unused-on-network" };
const signal = new AbortController().signal;
const final: ModelResponse = { message: { id: "m1", role: "assistant", source: "model", content: "已读" }, finish: "complete", usage: { source: "unknown", inputTokens: null, outputTokens: null } };
function completion(message: object = { role: "assistant", content: "已读" }, finish = "stop", usage?: object): Response {
  return new Response(JSON.stringify({ id: "completion-fixture", object: "chat.completion", created: 1, model: "fixture-model", choices: [{ index: 0, message, finish_reason: finish }], ...(usage ? { usage } : {}) }), { headers: { "content-type": "application/json" } });
}

afterEach(() => { vi.useRealTimers(); });

describe("固定响应也经过模型端口", () => {
  it("按顺序消费、深拷贝，不自动编造成功", async () => {
    const original = structuredClone(final);
    const model = createScriptedModel([original, { ...final, message: { ...final.message, id: "m2", content: "第二轮" } }]);
    original.message.content = "改写";
    expect((await model.complete(request, signal)).message.content).toBe("已读");
    expect((await model.complete(request, signal)).message.content).toBe("第二轮");
    await expect(model.complete(request, signal)).rejects.toMatchObject({ code: "SCRIPT_EXHAUSTED" });
  });
  it("取消不会消费下一条脚本响应", async () => {
    const model = createScriptedModel([final]);
    await expect(model.complete(request, AbortSignal.abort())).rejects.toThrow();
    expect(await model.complete(request, signal)).toEqual(final);
  });
});

describe("官方 SDK 适配器只访问注入的 HTTP stub", () => {
  it("标准化多个工具调用，下一轮保留每个结果的 tool_call_id", async () => {
    const bodies: unknown[] = [];
    const fetchStub: typeof globalThis.fetch = (_url, init) => {
      if (typeof init?.body !== "string") throw new Error("缺少 JSON 请求体");
      const body: unknown = JSON.parse(init.body);
      bodies.push(body);
      if (bodies.length > 1) return Promise.resolve(completion());
      return Promise.resolve(completion({ role: "assistant", content: null, tool_calls: [
        { id: "a", type: "function", function: { name: "read_file", arguments: '{"path":"a.md"}' } },
        { id: "b", type: "function", function: { name: "read_file", arguments: '{"path":"b.md"}' } },
      ] }, "tool_calls", { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 }));
    };
    const model = createLiveModel({ ...config, fetch: fetchStub });
    const first = await model.complete(request, signal);
    expect(first).toMatchObject({ finish: "tools", usage: { source: "reported", inputTokens: 20, outputTokens: 5 } });
    expect(first.message.toolCalls).toEqual([{ id: "a", name: "read_file", arguments: { path: "a.md" } }, { id: "b", name: "read_file", arguments: { path: "b.md" } }]);
    const next = await model.complete({ ...request, messages: [...request.messages, first.message,
      { id: "ta", role: "tool", source: "tool", toolCallId: "a", content: "甲" },
      { id: "tb", role: "tool", source: "tool", toolCallId: "b", content: "乙" },
    ] }, signal);
    expect(next.usage).toEqual(final.usage);
    expect(next.message.id).not.toBe(first.message.id);
    expect(bodies[1]).toMatchObject({ model: "fixture-model", messages: [
      { role: "user", content: "读取文件" },
      { role: "assistant", tool_calls: [{ id: "a", type: "function", function: { arguments: '{"path":"a.md"}' } }, { id: "b" }] },
      { role: "tool", tool_call_id: "a", content: "甲" }, { role: "tool", tool_call_id: "b", content: "乙" },
    ] });
  });
  it.each([
    { message: { role: "assistant", content: null, refusal: "无法协助" }, finish: "stop", expected: "refusal", content: "无法协助" },
    { message: { role: "assistant", content: "未写完" }, finish: "length", expected: "limit", content: "未写完" },
    { message: { role: "assistant", content: null }, finish: "content_filter", expected: "refusal", content: "模型拒绝了请求" },
  ])("保留 $expected 与公开内容", async ({ message, finish, expected, content }) => {
    const model = createLiveModel({ ...config, fetch: () => Promise.resolve(completion(message, finish)) });
    expect(await model.complete(request, signal)).toMatchObject({ finish: expected, message: { content }, usage: { source: "unknown", inputTokens: null, outputTokens: null } });
  });
  it.each(["not-json", "[]", "null", '{"path":', '"request.md"'])("拒绝无效工具参数 %s", async argumentsText => {
    const model = createLiveModel({ ...config, fetch: () => Promise.resolve(completion({ role: "assistant", content: null, tool_calls: [{ id: "a", type: "function", function: { name: "read_file", arguments: argumentsText } }] }, "tool_calls")) });
    await expect(model.complete(request, signal)).rejects.toMatchObject({ code: "INVALID_MODEL_RESPONSE" });
  });
  it("拒绝不存在的选择与未知终止原因", async () => {
    for (const fetchStub of [() => Promise.resolve(new Response('{"choices":[]}', { headers: { "content-type": "application/json" } })), () => Promise.resolve(completion(undefined, "unknown"))]) {
      await expect(createLiveModel({ ...config, fetch: fetchStub }).complete(request, signal)).rejects.toMatchObject({ code: "INVALID_MODEL_RESPONSE" });
    }
  });
  it("429 最多重试两次，不泄漏供应商报文", async () => {
    let attempts = 0;
    const model = createLiveModel({ ...config, fetch: () => {
      attempts++;
      return Promise.resolve(new Response('{"error":{"message":"private-provider-detail"}}', { status: 429, headers: { "content-type": "application/json", "retry-after-ms": "1" } }));
    } });
    await expect(model.complete(request, signal)).rejects.toMatchObject({ code: "MODEL_RATE_LIMIT", message: "MODEL_RATE_LIMIT" });
    expect(attempts).toBe(3);
  });
  it("30 秒请求超时，最多两次重试后返回明确超时码", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const model = createLiveModel({ ...config, fetch: (_url, init) => {
      attempts++;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => { reject(new DOMException("请求已取消", "AbortError")); }, { once: true });
      });
    } });
    const result = model.complete(request, signal).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(95_000);
    expect(await result).toMatchObject({ code: "MODEL_TIMEOUT" });
    expect(attempts).toBe(3);
  });
  it("外部取消传入 SDK，取消后不重试", async () => {
    const controller = new AbortController();
    let attempts = 0;
    const model = createLiveModel({ ...config, fetch: (_url, init) => {
      attempts++;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => { reject(new DOMException("请求已取消", "AbortError")); }, { once: true });
        controller.abort();
      });
    } });
    await expect(model.complete(request, controller.signal)).rejects.toThrow();
    expect(attempts).toBe(1);
  });
});
