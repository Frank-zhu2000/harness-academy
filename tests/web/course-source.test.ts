import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { parseCourseBundle } from "@harness/contracts";
import { createStaticCourseSource } from "../../apps/web/lib/course-source.js";

function course() {
  const input: unknown = JSON.parse(readFileSync("apps/web/public/academy/courses/lesson-01.json", "utf8"));
  return parseCourseBundle(input);
}
afterEach(() => { vi.unstubAllGlobals(); });

it("从静态子路径读取课程包，校验实际文本哈希并传递取消信号", async () => {
  const signal = new AbortController().signal;
  const requested: string[] = [];
  vi.stubGlobal("fetch", (resource: string, options: RequestInit) => {
    requested.push(resource);
    expect(options.signal).toBe(signal);
    return Promise.resolve(Response.json(course()));
  });
  const bundle = await createStaticCourseSource("/harness-academy").load("lesson-01", signal);
  expect(bundle.source.tag).toBe("course-v1-01");
  expect(requested).toEqual(["/harness-academy/academy/courses/lesson-01.json"]);
});

it("拒绝未知课程、错误课程包、损坏 JSON 和网络失败", async () => {
  const fetcher = vi.fn(() => Promise.resolve(Response.json(course())));
  vi.stubGlobal("fetch", fetcher);
  await expect(createStaticCourseSource("").load("../private", new AbortController().signal)).rejects.toThrow(/课程/u);
  expect(fetcher).not.toHaveBeenCalled();
  for (const response of [Response.json({ ...course(), lessonId: "lesson-02" }), Response.json({}), new Response("<html>broken"), new Response("missing", { status: 404 })]) {
    vi.stubGlobal("fetch", () => Promise.resolve(response));
    await expect(createStaticCourseSource("").load("lesson-01", new AbortController().signal)).rejects.toThrow(/课程/u);
  }
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  await expect(createStaticCourseSource("").load("lesson-01", new AbortController().signal)).rejects.toThrow(/课程.*重试/u);
});

it("文本被改写但保留旧哈希时拒绝展示，不能只验证 JSON 结构", async () => {
  const bundle = course();
  const file = bundle.files[0];
  if (!file) throw new Error("课程缺少源码");
  file.text += "\n// 不属于固定版本\n";
  vi.stubGlobal("fetch", () => Promise.resolve(Response.json(bundle)));
  await expect(createStaticCourseSource("").load("lesson-01", new AbortController().signal)).rejects.toThrow(/校验/u);
});
