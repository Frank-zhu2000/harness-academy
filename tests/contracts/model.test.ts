import { describe, expect, it } from "vitest";
import { JsonSchema, MessageSchema, ToolCallSchema, UsageSchema } from "@harness/contracts";

describe("模型与工具的输入边界", () => {
  it("保留嵌套 JSON 工具参数", () => {
    expect(ToolCallSchema.parse({ id: "call-1", name: "read_file", arguments: {
      path: "request.md", options: { lines: [1, 2], enabled: true, fallback: null },
    } })).toEqual({ id: "call-1", name: "read_file", arguments: {
      path: "request.md", options: { lines: [1, 2], enabled: true, fallback: null },
    } });
  });

  it.each([
    { label: "函数", value: () => "禁止" },
    { label: "undefined", value: undefined },
    { label: "无穷数", value: Infinity },
    { label: "NaN", value: NaN },
    { label: "大整数", value: 1n },
    { label: "非 JSON 对象", value: new Date("2026-11-28T00:00:00Z") },
    { label: "嵌套函数", value: { options: { callback: () => "禁止" } } },
  ])("拒绝 $label 进入 JSON 值", ({ value }) => {
    expect(JsonSchema.safeParse(value).success).toBe(false);
  });

  it.each([
    { id: "", name: "read_file", arguments: {} },
    { id: "c1", name: "", arguments: {} },
    { id: "c1", name: "read_file", arguments: [] },
    { id: "c1", name: "read_file", arguments: {}, handler: "外部代码" },
  ])("拒绝不完整或携带额外执行字段的调用 %#", input => {
    expect(ToolCallSchema.safeParse(input).success).toBe(false);
  });

  it("允许携带调用 ID 的工具消息", () => {
    const input = { id: "t1", role: "tool", source: "tool", content: "已读取", toolCallId: "c1" };
    expect(MessageSchema.parse(input)).toEqual(input);
  });

  it.each([
    { id: "m1", role: "tool", source: "tool", content: "缺少关联" },
    { id: "m1", role: "user", source: "user", content: "错误关联", toolCallId: "c1" },
    { id: "m1", role: "user", source: "user", content: "不能调用", toolCalls: [{ id: "c1", name: "read_file", arguments: {} }] },
    { id: "m1", role: "assistant", source: "model", content: "重复调用", toolCalls: [
      { id: "c1", name: "read_file", arguments: {} }, { id: "c1", name: "read_file", arguments: {} },
    ] },
  ])("拒绝角色与工具关联矛盾的消息 %#", input => {
    expect(MessageSchema.safeParse(input).success).toBe(false);
  });

  it("未知用量保留 null，不能伪装成零", () => {
    expect(UsageSchema.parse({ source: "unknown", inputTokens: null, outputTokens: null }))
      .toEqual({ source: "unknown", inputTokens: null, outputTokens: null });
    expect(UsageSchema.safeParse({ source: "unknown", inputTokens: 0, outputTokens: 0 }).success).toBe(false);
  });

  it.each([
    { source: "reported", inputTokens: -1, outputTokens: 2 },
    { source: "estimated", inputTokens: 1.5, outputTokens: 2 },
    { source: "reported", inputTokens: 3, outputTokens: Infinity },
  ])("拒绝非法用量 %#", input => {
    expect(UsageSchema.safeParse(input).success).toBe(false);
  });
});
