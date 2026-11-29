import { describe, expect, it, vi } from "vitest";
import type { Message, ToolDefinition } from "@harness/contracts";
import { measureCharacters, prepareContext, truncateToolContent } from "@harness/core";
import type { ContextOptions } from "@harness/core";

const rules: Message = { id: "s", role: "system", source: "instruction", content: "工作区规则" };
function group(index: number, size = 20): Message[] {
  return [
    { id: `a${index}`, role: "assistant", source: "model", content: "说明", toolCalls: [{ id: `c${index}`, name: "read_file", arguments: { path: "x" } }] },
    { id: `t${index}`, role: "tool", source: "tool", toolCallId: `c${index}`, content: "文".repeat(size) },
  ];
}
function options(overrides: Partial<ContextOptions> = {}): ContextOptions {
  return { tools: [], softLimit: 2000, hardLimit: 2500, keepTurns: 1,
    summarize: () => Promise.resolve("此前已完成旧任务"), onChange: () => undefined, ...overrides };
}

describe("请求上下文的字符预算", () => {
  it("把消息元数据、调用参数和工具定义一并计数，明确使用 UTF-16 字符而非 token", () => {
    const messages = [rules, ...group(1)];
    const tools: ToolDefinition[] = [{ name: "read_file", description: "读取", inputSchema: { type: "object" } }];
    expect(measureCharacters(messages, tools)).toBe(JSON.stringify({ messages, tools }).length);
    expect(measureCharacters(messages, tools)).toBeGreaterThan(measureCharacters(messages, []));
  });

  it("小上下文仅返回副本，既不调用摘要也不记录虚假变更", async () => {
    const summarize = vi.fn(() => Promise.resolve("不应调用"));
    const onChange = vi.fn();
    const messages = [rules, ...group(1)];
    const result = await prepareContext(messages, options({ summarize, onChange }));
    expect(result).toEqual(messages);
    expect(result).not.toBe(messages);
    expect(result[0]).not.toBe(messages[0]);
    expect(summarize).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("摘要不修改原历史，保留最近调用结果组", async () => {
    const messages: Message[] = [rules,
      { id: "u0", role: "user", source: "user", content: "旧任务".repeat(3000) },
      { id: "a0", role: "assistant", source: "model", content: "旧回答" },
      { id: "u1", role: "user", source: "user", content: "新任务" }, ...group(1),
    ];
    const original = structuredClone(messages);
    const result = await prepareContext(messages, options());
    expect(messages).toEqual(original);
    expect(result.filter(message => ["a1", "t1"].includes(message.id))).toEqual(group(1));
    expect(result.some(message => message.source === "summary")).toBe(true);
    expect(result.find(message => message.id === "s")).toEqual(rules);
    expect(measureCharacters(result, [])).toBeLessThanOrEqual(2500);
  });

  it("软限制只清理旧工具正文，保留调用配对、最近两组、system 与技能", async () => {
    const skill: Message = { id: "skill", role: "user", source: "skill", content: "只读检查规范" };
    const messages = [rules, skill, ...group(0, 3000), ...group(1), ...group(2)];
    const summarize = vi.fn(() => Promise.resolve("不应摘要"));
    const changes: string[] = [];
    const result = await prepareContext(messages, options({ keepTurns: 2, hardLimit: 6000, summarize,
      onChange: strategy => { changes.push(strategy); } }));
    expect(result.find(message => message.id === "t0")?.content).toContain("已清理");
    expect(result.find(message => message.id === "a0")).toEqual(messages[2]);
    expect(result.filter(message => ["a1", "t1", "a2", "t2"].includes(message.id))).toEqual([...group(1), ...group(2)]);
    expect(result.find(message => message.id === "skill")).toEqual(skill);
    expect(changes).toEqual(["clear"]);
    expect(summarize).not.toHaveBeenCalled();
  });

  it("多工具请求作为完整组摘要，不留下孤立结果", async () => {
    const old: Message[] = [
      { id: "old", role: "assistant", source: "model", content: "旧回答".repeat(1500), toolCalls: [
        { id: "x", name: "read_file", arguments: {} }, { id: "y", name: "read_file", arguments: {} },
      ] },
      { id: "tx", role: "tool", source: "tool", toolCallId: "x", content: "X" },
      { id: "ty", role: "tool", source: "tool", toolCallId: "y", content: "Y" },
    ];
    const summarize = vi.fn(() => Promise.resolve("已经读过 X 和 Y"));
    const result = await prepareContext([rules, ...old, ...group(1)], options({ summarize }));
    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize.mock.calls[0]).toEqual([old]);
    expect(result.some(message => ["old", "tx", "ty"].includes(message.id))).toBe(false);
    expect(result.filter(message => message.role === "tool").map(message => message.toolCallId)).toEqual(["c1"]);
  });

  it("即使注入位置在历史中，技能正文也不会被摘要或清理", async () => {
    const skill: Message = { id: "skill", role: "user", source: "skill", content: "受信规范" };
    const messages: Message[] = [rules, ...group(0), skill,
      { id: "a-old", role: "assistant", source: "model", content: "旧分析".repeat(1500) }, ...group(1)];
    const result = await prepareContext(messages, options());
    expect(result.find(message => message.id === "skill")).toEqual(skill);
  });

  it.each(["necessary", "tools"])("必要内容自身超限时不花摘要预算：%s", async kind => {
    const summarize = vi.fn(() => Promise.resolve("摘要"));
    const messages = [rules, ...group(0), ...group(1, kind === "necessary" ? 3000 : 20)];
    const tools: ToolDefinition[] = kind === "tools" ? [{ name: "large", description: "定义".repeat(2000), inputSchema: {} }] : [];
    await expect(prepareContext(messages, options({ tools, summarize }))).rejects.toMatchObject({ code: "CONTEXT_LIMIT" });
    expect(summarize).not.toHaveBeenCalled();
  });

  it("摘要过长或失败只尝试一次，不循环重试", async () => {
    const messages: Message[] = [rules, { id: "old", role: "assistant", source: "model", content: "旧".repeat(5000) }, ...group(1)];
    for (const text of ["摘要".repeat(2000), ""]) {
      const summarize = vi.fn(() => Promise.resolve(text));
      await expect(prepareContext(messages, options({ summarize }))).rejects.toMatchObject({ code: text ? "CONTEXT_LIMIT" : "SUMMARY_FAILED" });
      expect(summarize).toHaveBeenCalledTimes(1);
    }
    await expect(prepareContext(messages, options({ summarize: () => Promise.reject(new Error("private-detail")) }))).rejects.toMatchObject({ code: "SUMMARY_FAILED" });
  });

  it("回调拿到独立副本，不能改写原始历史和最终请求", async () => {
    const messages: Message[] = [rules, { id: "old", role: "assistant", source: "model", content: "旧".repeat(5000) }, ...group(1)];
    const original = structuredClone(messages);
    const result = await prepareContext(messages, options({
      summarize: source => { source.forEach(message => { message.content = "破坏"; }); return Promise.resolve("历史摘要"); },
      onChange: (_strategy, before, after) => { [...before, ...after].forEach(message => { message.content = "破坏"; }); },
    }));
    expect(messages).toEqual(original);
    expect(result.some(message => message.content === "破坏")).toBe(false);
  });

  it("缺少工具结果的组不能送去摘要，孤立结果直接拒绝", async () => {
    const incomplete = group(0, 3000).slice(0, 1);
    incomplete.forEach(message => { message.content = "大".repeat(4000); });
    const summarize = vi.fn(() => Promise.resolve("摘要"));
    await expect(prepareContext([rules, ...incomplete, ...group(1)], options({ summarize }))).rejects.toMatchObject({ code: "CONTEXT_ERROR" });
    await expect(prepareContext([rules, ...group(1).slice(1)], options())).rejects.toMatchObject({ code: "CONTEXT_ERROR" });
    expect(summarize).not.toHaveBeenCalled();
  });

  it("同一用户任务连续调用工具时仍保留任务，旧组可独立摘要", async () => {
    const user: Message = { id: "task", role: "user", source: "user", content: "请检查三份文档" };
    const messages: Message[] = [rules, user, { id: "old", role: "assistant", source: "model", content: "公开复述".repeat(2000) }, ...group(1), ...group(2)];
    const result = await prepareContext(messages, options({ keepTurns: 2 }));
    expect(result.find(message => message.id === "task")).toEqual(user);
    expect(result.some(message => message.source === "summary")).toBe(true);
    expect(result.filter(message => message.role === "tool").map(message => message.toolCallId)).toEqual(["c1", "c2"]);
  });
});

it("单条工具结果限长，保留显式标记且不切断代理对", async () => {
  const original = "完整内容";
  expect(truncateToolContent(original, 20)).toBe(original);
  const output = truncateToolContent("🙂".repeat(100), 30);
  expect(output.length).toBeLessThanOrEqual(30);
  expect(output).toContain("已截断");
  expect(output).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  const messages = [rules, ...group(1, 20_000)];
  const strategies: string[] = [];
  const result = await prepareContext(messages, options({ softLimit: 18_000, hardLimit: 24_000,
    onChange: strategy => { strategies.push(strategy); } }));
  expect(result.at(-1)?.content.length).toBeLessThanOrEqual(8192);
  expect(messages.at(-1)?.content.length).toBe(20_000);
  expect(strategies).toEqual(["truncate"]);
});
