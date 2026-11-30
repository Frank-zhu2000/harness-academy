import { afterEach, expect, it, vi } from "vitest";
import { createStaticTraceSource } from "../../apps/web/lib/trace-source.js";
import { makeTrace } from "../helpers/trace.js";

afterEach(() => { vi.unstubAllGlobals(); });
it("从带子路径的静态 JSON 加载并传递取消信号", async () => {
  const signal = new AbortController().signal;
  const requests: string[] = [];
  vi.stubGlobal("fetch", (resource: string, options: RequestInit) => {
    requests.push(resource);
    expect(options.signal).toBe(signal);
    return Promise.resolve(Response.json(makeTrace()));
  });
  expect((await createStaticTraceSource("/harness-academy").load("test-trace", signal)).id).toBe("test-trace");
  expect(requests).toEqual(["/harness-academy/academy/traces/test-trace.json"]);
});
it("拒绝未知版本、不配对事件、错误 ID 与网络错误，不播放部分数据", async () => {
  for (const response of [Response.json({ ...makeTrace(), schemaVersion: "999" }), Response.json({ ...makeTrace(), events: [] }), Response.json({ ...makeTrace(), id: "other" }), new Response("missing", { status: 404 })]) {
    vi.stubGlobal("fetch", () => Promise.resolve(response));
    await expect(createStaticTraceSource("").load("test-trace", new AbortController().signal)).rejects.toThrow(/轨迹/);
  }
});

it("损坏 JSON 和网络拒绝保留中文错误，已取消请求不再读取", async () => {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("<html>missing")));
  await expect(createStaticTraceSource("").load("test-trace", new AbortController().signal)).rejects.toThrow(/轨迹.*JSON/u);
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  await expect(createStaticTraceSource("").load("test-trace", new AbortController().signal)).rejects.toThrow(/轨迹.*重试/u);
  const fetcher = vi.fn(() => Promise.resolve(Response.json(makeTrace())));
  vi.stubGlobal("fetch", fetcher);
  const controller = new AbortController();
  controller.abort();
  await expect(createStaticTraceSource("").load("test-trace", controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher).not.toHaveBeenCalled();
});
