// @vitest-environment happy-dom

import { readFileSync } from "node:fs";
import { act, createElement, Profiler } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseCourseBundle, parseTrace } from "@harness/contracts";
import { TracePlayer } from "../../apps/web/components/player/TracePlayer.js";
import { TraceLoader } from "../../apps/web/components/player/TraceLoader.js";
import { makeToolTrace } from "../helpers/trace.js";

const mounted: { root: Root; container: HTMLDivElement }[] = [];
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });

async function update(action: () => void) {
  await act(async () => { action(); await Promise.resolve(); });
}

async function mount(element: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await update(() => { root.render(element); });
  return { root, container };
}
function button(container: HTMLElement, name: string): HTMLButtonElement {
  const result = [...container.querySelectorAll("button")].find(item => item.textContent?.trim() === name);
  if (!result) throw new Error(`未找到按钮：${name}`);
  return result;
}
async function click(container: HTMLElement, name: string) {
  await update(() => { button(container, name).click(); });
}
function position(container: HTMLElement): string | null | undefined {
  return container.querySelector('[data-testid="step-position"]')?.textContent;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/playground/test-trace/");
  vi.stubGlobal("fetch", (resource: string) => {
    const lessonId = /\/courses\/(lesson-0[1-6])\.json$/u.exec(resource)?.[1];
    if (!lessonId) return Promise.reject(new Error("组件测试收到意外资源请求"));
    const input: unknown = JSON.parse(readFileSync(`apps/web/public/academy/courses/${lessonId}.json`, "utf8"));
    return Promise.resolve(Response.json(parseCourseBundle(input)));
  });
});
afterEach(async () => {
  await update(() => { for (const item of mounted.splice(0)) { item.root.unmount(); item.container.remove(); } });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("首次呈现就使用链接指定的步骤，浏览器历史切换仍按地址恢复", async () => {
  const trace = makeToolTrace();
  window.history.replaceState(null, "", "/playground/test-trace/?step=5&agent=main");
  const steps: string[] = [];
  const { container } = await mount(createElement(Profiler, {
    id: "player",
    onRender() {
      const label = document.querySelector('[data-testid="step-position"]')?.textContent;
      if (label) steps.push(label);
    },
  }, createElement(TracePlayer, { trace, notes: {} })));
  expect(steps[0]).toBe(`5 / ${trace.events.length}`);
  expect(button(container, "main（主任务）").getAttribute("aria-pressed")).toBe("true");
  const restore = (search: string) => update(() => {
    window.history.replaceState(null, "", "/playground/test-trace/" + search);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await restore("?step=wrong&agent=main");
  expect(container.querySelector(".player-notice")?.textContent).toContain("URL 步骤无效");
  await restore("?step=2");
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  expect(button(container, "全部 Agent").getAttribute("aria-pressed")).toBe("true");
  expect(container.querySelector(".player-notice")).toBeNull();
  expect(new URL(window.location.href).searchParams.has("agent")).toBe(false);
});

it("读取 URL 步骤并写回跳步，重置后停止且回到初始状态", async () => {
  const trace = makeToolTrace();
  window.history.replaceState(null, "", "/playground/test-trace/?step=2&agent=main");
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  await click(container, "下一步");
  expect(new URL(window.location.href).searchParams.get("step")).toBe("3");
  await click(container, "播放");
  await click(container, "重置");
  await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  expect(button(container, "播放")).toBeDefined();
});

it("1× 为 1000ms，暂停不继续跳动，2× 为 500ms，末步自动暂停", async () => {
  const trace = makeToolTrace();
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  await click(container, "播放");
  await act(async () => { await vi.advanceTimersByTimeAsync(999); });
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  await click(container, "暂停");
  await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  const speed = container.querySelector<HTMLSelectElement>('select[aria-label="播放速度"]');
  if (!speed) throw new Error("缺少倍速选择");
  await update(() => { speed.value = "2"; speed.dispatchEvent(new Event("change", { bubbles: true })); });
  await click(container, "播放");
  await act(async () => { await vi.advanceTimersByTimeAsync(499); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  for (let index = 0; index < trace.events.length; index++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(index === 0 ? 1 : 500); });
  }
  expect(position(container)).toBe(`${trace.events.length} / ${trace.events.length}`);
  expect(button(container, "播放")).toBeDefined();
  expect(button(container, "下一步").disabled).toBe(true);
});

it("播放中改为 0.5× 会撤销旧计时，按 2000ms 前进一步", async () => {
  const trace = makeToolTrace();
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  await click(container, "播放");
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  const speed = container.querySelector<HTMLSelectElement>('select[aria-label="播放速度"]');
  if (!speed) throw new Error("缺少倍速选择");
  await update(() => { speed.value = "0.5"; speed.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1999); });
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  await click(container, "重置");
  expect(speed.value).toBe("1");
});

it("切换轨迹时不延续上一条的播放计时器，卸载会清理计时", async () => {
  const trace = makeToolTrace();
  const { root, container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  await click(container, "播放");
  await update(() => { root.render(createElement(TracePlayer, { trace: { ...trace, id: "another-trace" }, notes: {} })); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  await click(container, "播放");
  await update(() => { root.render(null); });
  expect(vi.getTimerCount()).toBe(0);
});

it("原始事件和作者讲解中的脚本都按字面文本显示，互不改写", async () => {
  const trace = makeToolTrace();
  const start = trace.events[0];
  if (start?.type !== "run.started") throw new Error("测试缺少输入事件");
  const text = '<script>window.injected=true</script><img src=x onerror="alert(1)">';
  start.payload.input = text;
  const original = structuredClone(trace);
  const { container } = await mount(createElement(TracePlayer, { trace, notes: { [start.id]: text } }));
  expect(container.querySelector('[data-testid="event-content"]')?.textContent).toBe(text);
  expect(container.querySelector('[data-testid="author-note"]')?.textContent).toContain(text);
  expect(container.querySelectorAll("script, img")).toHaveLength(0);
  expect(trace).toEqual(original);
});

it("非法 URL 参数显示明确回退，浏览器返回会恢复步骤并暂停", async () => {
  const trace = makeToolTrace();
  window.history.replaceState(null, "", "/playground/test-trace/?step=999&agent=unknown");
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  expect(container.textContent).toContain("回退");
  await click(container, "播放");
  await update(() => {
    window.history.pushState(null, "", "/playground/test-trace/?step=3&agent=main");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(position(container)).toBe(`3 / ${trace.events.length}`);
  await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
  expect(position(container)).toBe(`3 / ${trace.events.length}`);
});

it("Agent 筛选保留全局序号和步骤，父子请求快照独立", async () => {
  const input: unknown = JSON.parse(readFileSync("apps/web/public/academy/traces/lesson-06-scripted.json", "utf8"));
  const trace = parseTrace(input);
  const request = trace.events.find(event => event.type === "model.requested" && event.parentAgentId !== null);
  if (request?.type !== "model.requested") throw new Error("缺少子请求");
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  const eventButton = container.querySelector<HTMLButtonElement>(`button[data-event-step="${request.seq}"]`);
  if (!eventButton) throw new Error("缺少子请求时间线按钮");
  await update(() => { eventButton.click(); });
  expect(container.querySelector('[data-testid="snapshot-id"]')?.textContent).toBe(request.payload.snapshotId);
  const before = position(container);
  await click(container, "main（主任务）");
  expect(position(container)).toBe(before);
  expect(container.querySelector('[data-testid="snapshot-id"]')?.textContent).toContain("main-request-1-snapshot");
  await click(container, `${request.agentId}（子任务）`);
  const displayed = [...container.querySelectorAll<HTMLButtonElement>(".event-list button")].map(item => Number(item.dataset.eventStep));
  expect(displayed).toEqual(trace.events.filter(event => event.agentId === request.agentId).map(event => event.seq));
  expect(position(container)).toBe(before);
  expect(new URL(window.location.href).searchParams.get("agent")).toBe(request.agentId);
});

it("按请求 ID 选择旧快照，全部历史与当前请求工作集分别显示", async () => {
  const trace = makeToolTrace();
  const result = trace.events.find(event => event.type === "tool.finished");
  if (!result) throw new Error("缺少工具结果");
  window.history.replaceState(null, "", `/playground/test-trace/?step=${result.seq}`);
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  expect(container.querySelector(".message-stack")?.textContent).not.toContain("需求文本");
  await click(container, "全部历史");
  expect(container.querySelector('[data-testid="public-history"]')?.textContent).toContain("需求文本");
  await click(container, "本次请求");
  expect(container.querySelector('[data-testid="snapshot-id"]')?.textContent).toBe("s1");
  expect(container.querySelector('[data-testid="context-usage"]')?.textContent).toContain("未知");
});

it("快照缺失显示错误而不替换；估算用量保留估算标记", async () => {
  const trace = makeToolTrace();
  trace.snapshots = [];
  window.history.replaceState(null, "", "/playground/test-trace/?step=2");
  const { root, container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  expect(container.querySelector(".context-panel")?.textContent).toContain("快照缺失");
  expect(container.querySelector(".message-stack")).toBeNull();
  const estimate = makeToolTrace();
  const response = estimate.events.find(event => event.type === "model.responded");
  if (response?.type !== "model.responded") throw new Error("缺少模型响应");
  response.payload.usage = { source: "estimated", inputTokens: 50, outputTokens: 3 };
  window.history.replaceState(null, "", "/playground/estimated/?step=3");
  await update(() => { root.render(createElement(TracePlayer, { trace: { ...estimate, id: "estimated" }, notes: {} })); });
  expect(container.querySelector('[data-testid="context-usage"]')?.textContent).toMatch(/50.*3.*估算/u);
});

it("键盘只在播放器获得焦点且不在输入控件时响应", async () => {
  const trace = makeToolTrace();
  const { container } = await mount(createElement(TracePlayer, { trace, notes: {} }));
  const player = container.querySelector<HTMLDivElement>('[data-testid="trace-player"]');
  if (!player) throw new Error("缺少播放器焦点区域");
  await update(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(position(container)).toBe(`1 / ${trace.events.length}`);
  await update(() => { player.focus(); player.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  const speed = container.querySelector<HTMLSelectElement>('select[aria-label="播放速度"]');
  if (!speed) throw new Error("缺少速度控件");
  await update(() => { speed.focus(); speed.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(position(container)).toBe(`2 / ${trace.events.length}`);
  await update(() => { player.focus(); player.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })); });
  expect(button(container, "暂停")).toBeDefined();
});

it("加载失败可重试，切换轨迹会取消旧请求并阻止迟到数据覆盖", async () => {
  const first = makeToolTrace();
  const second = { ...makeToolTrace(), id: "second-trace", title: "第二条测试轨迹" };
  const secondStart = second.events[0];
  if (secondStart?.type !== "run.started") throw new Error("缺少输入");
  secondStart.payload.input = "第二条输入";
  let resolveOld: ((response: Response) => void) | undefined;
  let oldSignal: AbortSignal | null | undefined;
  let failure = true;
  vi.stubGlobal("fetch", (resource: string, options: RequestInit) => {
    if (resource.includes("/courses/")) {
      const input: unknown = JSON.parse(readFileSync("apps/web/public/academy/courses/lesson-01.json", "utf8"));
      return Promise.resolve(Response.json(input));
    }
    if (resource.includes("second-trace")) return Promise.resolve(Response.json(second));
    if (failure) { failure = false; return Promise.resolve(new Response("missing", { status: 503 })); }
    oldSignal = options.signal;
    return new Promise<Response>(resolve => { resolveOld = resolve; });
  });
  const { root, container } = await mount(createElement(TraceLoader, { traceId: first.id, lessonPath: "/learn/minimal-loop/", notes: {} }));
  expect(container.textContent).toContain("暂时无法播放");
  await click(container, "重试加载");
  expect(container.textContent).toContain("正在读取运行记录");
  window.history.replaceState(null, "", "/playground/second-trace/");
  await update(() => { root.render(createElement(TraceLoader, { traceId: second.id, lessonPath: "/learn/minimal-loop/", notes: {} })); });
  expect(oldSignal?.aborted).toBe(true);
  const finishOld = resolveOld;
  if (!finishOld) throw new Error("旧请求未开始");
  await update(() => { finishOld(Response.json(first)); });
  expect(container.querySelector('[data-testid="event-content"]')?.textContent).toBe("第二条输入");
});
