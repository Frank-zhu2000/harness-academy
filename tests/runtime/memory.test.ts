import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { createMemoryStore, createRecorder, proposeMemory } from "@harness/runtime";
import type { RunScope } from "@harness/core";

async function directory() { return mkdtemp(path.resolve(".verification/memory-")); }

it("拒绝记忆不落盘，批准后新 store 才读到持久内容", async () => {
  const state = await directory(); const store = createMemoryStore(state);
  expect(await store.load()).toEqual([]);
  expect(await proposeMemory("使用相对文档链接", store, { decide: () => Promise.resolve({ decision: "deny", reason: "不保存" }) }, new AbortController().signal)).toBe("rejected");
  expect(await readdir(state)).toEqual([]);
  expect(await proposeMemory("使用相对文档链接", store, { decide: request => {
    expect(request.kind).toBe("memory"); expect(request.summary).toContain("使用相对文档链接");
    return Promise.resolve({ decision: "allow", reason: "确认原文" });
  } }, new AbortController().signal)).toBe("accepted");
  expect(await createMemoryStore(state).load()).toEqual(["使用相对文档链接"]);
});

it("单条 300 字符，总量 2000 字符；无效建议不询问", async () => {
  const store = createMemoryStore(await directory());
  const decide = vi.fn(() => Promise.resolve({ decision: "allow", reason: "确认" } satisfies { decision: "allow"; reason: string }));
  await expect(proposeMemory("字".repeat(301), store, { decide }, new AbortController().signal)).rejects.toThrow(/MEMORY_LIMIT/u);
  await expect(store.save(Array.from({ length: 7 }, () => "字".repeat(300)))).rejects.toThrow(/MEMORY_LIMIT/u);
  expect(decide).not.toHaveBeenCalled();
});

it("损坏或超大记忆返回中文错误，不覆盖原文件", async () => {
  const state = await directory(); const filename = path.join(state, "memory.json");
  for (const content of ["损坏的 JSON", "[" + " ".repeat(40_000)]) {
    await writeFile(filename, content);
    const store = createMemoryStore(state);
    await expect(store.load()).rejects.toThrow(/记忆/u);
    await expect(store.save(["新内容"])).rejects.toThrow(/记忆/u);
    expect(await readFile(filename, "utf8")).toBe(content);
  }
});

it("审批期间存量改变时不覆盖新的已确认记忆", async () => {
  const store = createMemoryStore(await directory());
  const status = await proposeMemory("较早的建议", store, { decide: async () => { await store.save(["其他已确认内容"]); return { decision: "allow", reason: "确认" }; } }, new AbortController().signal);
  expect(status).toBe("rejected");
  expect(await store.load()).toEqual(["其他已确认内容"]);
});

it("审批期间记忆损坏时记录拒绝，原文件保持不变", async () => {
  const state = await directory(); const store = createMemoryStore(state); const recorder = createRecorder();
  const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 } };
  await expect(proposeMemory("新约定", store, { decide: async () => { await writeFile(path.join(state, "memory.json"), "损坏内容"); return { decision: "allow", reason: "确认" }; } }, new AbortController().signal, { scope, recorder })).rejects.toThrow(/记忆/u);
  expect(await readFile(path.join(state, "memory.json"), "utf8")).toBe("损坏内容");
  expect(recorder.read().events.filter(event => event.type === "memory.updated").map(event => event.payload.status)).toEqual(["proposed", "rejected"]);
});

it("已有同一条已确认记忆时不重复询问或写入", async () => {
  const store = createMemoryStore(await directory()); await store.save(["已确认约定"]);
  const decide = vi.fn(() => Promise.resolve({ decision: "deny", reason: "不应再询问" } satisfies { decision: "deny"; reason: string }));
  expect(await proposeMemory("已确认约定", store, { decide }, new AbortController().signal)).toBe("accepted");
  expect(await store.load()).toEqual(["已确认约定"]); expect(decide).not.toHaveBeenCalled();
});

it("取消或审批超时不会保存，迟到允许无效", async () => {
  const state = await directory(); const controller = new AbortController();
  let done: ((value: { decision: "allow"; reason: string }) => void) | undefined;
  const pending = proposeMemory("不要保存", createMemoryStore(state), { decide: () => { controller.abort(); return new Promise(resolve => { done = resolve; }); } }, controller.signal);
  expect(await pending).toBe("rejected"); done?.({ decision: "allow", reason: "迟到" });
  await new Promise(resolve => setTimeout(resolve, 0)); expect(await readdir(state)).toEqual([]);
  vi.useFakeTimers();
  try {
    const decide = vi.fn(() => new Promise<never>(() => undefined));
    const timeout = proposeMemory("超时建议", createMemoryStore(state), { decide }, new AbortController().signal);
    await vi.waitFor(() => { expect(decide).toHaveBeenCalledTimes(1); });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await timeout).toBe("rejected");
  } finally { vi.useRealTimers(); }
  expect(await readdir(state)).toEqual([]);
});
