import { expect, it, vi } from "vitest";
import { createTransport } from "../exercises/first-harness/adapter/transport.ts";

// 所有请求都由注入的函数回答，域名、模型和密钥均为测试占位值。
const settings = { MODEL_BASE_URL: "https://example.invalid/test/v1/", MODEL_ID: "demo/reader", MODEL_API_KEY: "fixture-only" };
const sample = { model: settings.MODEL_ID, stream: false, messages: [{ role: "user", content: "只读需求" }] };

it("只发送指定的请求体，保留基址路径，禁止自动重定向", async () => {
  for (const url of ["https://example.invalid/test/v1", "https://example.invalid/test/v1///"]) {
    const post = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ choices: [] })));
    const client = createTransport({ ...settings, MODEL_BASE_URL: url, OTHER: "ignore" }, post);
    expect(client.model).toBe(sample.model);
    await expect(client.send(sample)).resolves.toEqual({ choices: [] });
    expect(post).toHaveBeenCalledTimes(1);
    const [endpoint, options] = post.mock.calls[0] ?? [];
    expect(endpoint).toBe("https://example.invalid/test/v1/chat/completions");
    expect(options?.method).toBe("POST");
    expect(options?.redirect).toBe("error");
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options?.body).toBe(JSON.stringify(sample));
    expect(Object.fromEntries(new Headers(options?.headers))).toEqual({
      authorization: "Bearer fixture-only", "content-type": "application/json",
    });
  }
});

it("配置缺失或非法时拒绝创建，不回显任何配置值", () => {
  const post = vi.fn<typeof fetch>();
  const invalid = [
    {}, { ...settings, MODEL_BASE_URL: undefined }, { ...settings, MODEL_ID: " " },
    { ...settings, MODEL_API_KEY: "" }, { ...settings, MODEL_API_KEY: "fake\nkey" },
    ...["not a url", "http://example.invalid", "https:/example.invalid", "https://user:pass@example.invalid",
      "https://example.invalid?test=1", "https://example.invalid#part", "https://example.invalid?", "https://example.invalid#",
      "https://example.invalid:99999", "https://example.invalid/a b"].map(MODEL_BASE_URL => ({ ...settings, MODEL_BASE_URL })),
  ];
  for (const config of invalid) expect(() => createTransport(config, post)).toThrow(/^CONFIG$/u);
  expect(post).not.toHaveBeenCalled();
});

it("并发请求共享两次尝试，网络错误不返还次数", async () => {
  const post = vi.fn<typeof fetch>(() => Promise.reject(new Error("provider detail")));
  const client = createTransport(settings, post);
  const results = await Promise.all([1, 2, 3].map(() => client.send(sample).catch((e: unknown) => e)));
  expect(results).toEqual([new Error("NETWORK"), new Error("NETWORK"), new Error("LIMIT")]);
  expect(post).toHaveBeenCalledTimes(2);
});

it("请求体序列化期间若已用完次数，不再发送第三次请求", async () => {
  const post = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({})));
  const client = createTransport(settings, post);
  const nested: Promise<unknown>[] = [];
  const result = client.send({ toJSON() {
    nested.push(client.send(sample), client.send(sample));
    return sample;
  } });
  await expect(result).rejects.toEqual(new Error("LIMIT"));
  await Promise.all(nested);
  expect(post).toHaveBeenCalledTimes(2);
});

it.each([[401, "AUTH"], [403, "AUTH"], [429, "RATE_LIMIT"], [302, "HTTP"], [503, "HTTP"]])(
  "状态 %i 映射为 %s，不重试、不回显错误正文", async (status, code) => {
    const cancel = vi.fn();
    const post = vi.fn<typeof fetch>(() => Promise.resolve(new Response(new ReadableStream({ cancel }), { status })));
    await expect(createTransport(settings, post).send(sample)).rejects.toEqual(new Error(code));
    expect(post).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  },
);

it("分块收到多字节字符时，恰好 64 KiB 的 UTF-8 JSON 可以解析", async () => {
  const value = "汉".repeat(21844) + "ok";
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  expect(bytes.byteLength).toBe(65536);
  const response = new Response(new ReadableStream({ start(controller) {
    controller.enqueue(bytes.slice(0, 2));
    controller.enqueue(bytes.slice(2));
    controller.close();
  } }));
  await expect(createTransport(settings, () => Promise.resolve(response)).send(sample)).resolves.toBe(value);
});

it("跨块超过限制时按字节立即停止读取，即使声明的长度偏小", async () => {
  const cancel = vi.fn();
  const chunk = new TextEncoder().encode("汉".repeat(12000));
  const response = new Response(new ReadableStream({ cancel, start(controller) {
    controller.enqueue(chunk);
    controller.enqueue(chunk);
  } }), { headers: { "Content-Length": "10" } });
  await expect(createTransport(settings, () => Promise.resolve(response)).send(sample)).rejects.toEqual(new Error("INVALID_RESPONSE"));
  expect(cancel).toHaveBeenCalledTimes(1);
});

it("拒绝空响应、错误 JSON 和无效 UTF-8，错误里没有响应正文", async () => {
  for (const body of [null, "not-json-private", new Uint8Array([34, 255, 34])]) {
    const client = createTransport(settings, () => Promise.resolve(new Response(body)));
    await expect(client.send(sample)).rejects.toEqual(new Error("INVALID_RESPONSE"));
  }
});

it("错误的请求体不发往网络，同步网络异常也不泄露细节", async () => {
  const post = vi.fn<typeof fetch>(() => { throw new Error("private provider text"); });
  const client = createTransport(settings, post);
  await expect(client.send(1n)).rejects.toEqual(new Error("INVALID_RESPONSE"));
  await expect(client.send(undefined)).rejects.toEqual(new Error("INVALID_RESPONSE"));
  expect(post).not.toHaveBeenCalled();
  await expect(client.send(sample)).rejects.toEqual(new Error("NETWORK"));
});

it.each(["等待响应头", "读取正文"])("%s计入同一 30 秒时限，超时取消且不重试", async stage => {
  vi.useFakeTimers();
  try {
    const cancel = vi.fn();
    const post = vi.fn<typeof fetch>(() => new Promise<Response>(resolve => {
      if (stage === "读取正文") setTimeout(() => resolve(new Response(new ReadableStream({ cancel }))), 28000);
    }));
    const result = createTransport(settings, post).send(sample).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(29999);
    const signal = post.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal?.aborted).toBe(true);
    expect(await result).toEqual(new Error("TIMEOUT"));
    expect(post).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(stage === "读取正文" ? 1 : 0);
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});
