import { expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import { exportPublicTrace, scanPublicData } from "@harness/runtime";
import { makeToolTrace } from "../helpers/trace.js";

it("普通教学文字提到 Authorization 时，配对完整的工具轨迹可以通过认证头检查", () => {
  const trace = makeToolTrace();
  trace.title = "为什么不记录 Authorization 请求头";
  expect(scanPublicData(parseTrace(trace))).toEqual([]);
});

it("定位工具参数和结果文本中的认证头，诊断不回显认证值", () => {
  const trace = makeToolTrace();
  const sample = "Bearer synthetic-only-for-test";
  const headers = { aUtHoRiZaTiOn: sample };
  for (const event of trace.events) {
    if (event.type === "model.responded") {
      for (const call of event.payload.message.toolCalls ?? []) call.arguments.headers = headers;
    }
    if (event.type === "tool.requested") event.payload.call.arguments.headers = headers;
    if (event.type === "tool.finished") event.payload.content = "响应记录\nAuthorization: " + sample;
  }

  const findings = scanPublicData(parseTrace(trace));
  expect(findings.map(item => item.path)).toEqual([
    "/events/2/payload/message/toolCalls/0/arguments/headers/aUtHoRiZaTiOn",
    "/events/3/payload/call/arguments/headers/aUtHoRiZaTiOn",
    "/events/4/payload/content",
  ]);
  expect(findings.every(item => item.reason.includes("认证头"))).toBe(true);
  expect(JSON.stringify(findings)).not.toContain("synthetic-only-for-test");
});

const secret = "sample.$&[42]";
const options = { workspace: "/private/demo", sensitiveValues: [secret, secret + "-long"] };

function withPrivateText() {
  const trace = makeToolTrace();
  const text = "样本 " + secret + "-long / " + secret;
  for (const snapshot of trace.snapshots) {
    for (const message of snapshot.messages) message.content = text;
  }
  for (const event of trace.events) {
    if (event.type === "run.started") event.payload.input = text;
    if (event.type === "model.responded") {
      for (const call of event.payload.message.toolCalls ?? []) {
        call.arguments.data = [text, { count: 2, allowed: false, note: null }];
      }
    }
    if (event.type === "tool.requested") {
      event.payload.call.arguments.data = [text, { count: 2, allowed: false, note: null }];
    }
    if (event.type === "tool.finished") event.payload.content = text;
  }
  return trace;
}

it("按字面量脱敏快照、事件和嵌套参数，保留调用配对与 JSON 类型，不改原始记录", () => {
  const trace = withPrivateText();
  const before = structuredClone(trace);
  const output = exportPublicTrace(trace, options);
  const text = "样本 [已脱敏] / [已脱敏]";
  const call = { id: "c1", name: "read_file", arguments: {
    path: "request.md", data: [text, { count: 2, allowed: false, note: null }],
  } };

  expect(output.events.map(event => [event.id, event.seq])).toEqual([
    ["start", 1], ["request", 2], ["response", 3], ["tool-request", 4], ["tool-result", 5], ["end", 6],
  ]);
  expect(output.events[0]?.payload).toMatchObject({ input: text });
  expect(output.snapshots[0]?.messages[0]?.content).toBe(text);
  expect(output.events[2]?.payload).toMatchObject({ message: { toolCalls: [call] } });
  expect(output.events[3]?.payload).toEqual({ call });
  expect(output.events[4]?.payload).toMatchObject({ callId: "c1", content: text });
  expect(output.capture).toEqual(before.capture);
  expect(output.source).toEqual(before.source);
  expect(JSON.stringify(output)).not.toContain(secret);
  expect(parseTrace(output)).toEqual(output);
  expect(scanPublicData(output)).toEqual([]);
  expect(trace).toEqual(before);
});

it("原始调用参数不匹配时拒绝导出，即使替换后两份参数会相同", () => {
  const trace = withPrivateText();
  for (const event of trace.events) {
    if (event.type === "tool.requested") {
      event.payload.call.arguments.data = ["样本 " + secret + " / " + secret, { count: 2, allowed: false, note: null }];
    }
  }
  expect(() => exportPublicTrace(trace, options)).toThrow(/轨迹.*校验/u);
});

it("工具结果引用了不存在的调用时拒绝导出", () => {
  const trace = makeToolTrace();
  for (const event of trace.events) {
    if (event.type === "tool.finished") event.payload.callId = "missing";
  }
  expect(() => exportPublicTrace(trace, options)).toThrow(/轨迹.*校验/u);
});

it("输入自称已脱敏时仍拒绝残留认证头，错误不带原文", () => {
  const trace = makeToolTrace();
  trace.title = "请求头：Authorization: Basic " + secret;
  expect(() => exportPublicTrace(trace, options)).toThrow(/^公开轨迹含有不能安全导出的数据$/u);
});

it("显式敏感值出现在调用 ID 或 JSON 键名时拒绝导出，不改写标识", () => {
  const trace = makeToolTrace();
  for (const value of ["c1", "path"]) {
    expect(() => exportPublicTrace(trace, { ...options, sensitiveValues: [value] })).toThrow(/不能安全导出/u);
  }
});

it.each([
  ["F:/lab/demo/", "读取 F:\\lab\\demo\\request.md", "读取 [工作区]\\request.md"],
  ["/private/demo", "读取 /private/demo/request.md", "读取 [工作区]/request.md"],
])("只替换已声明的工作区前缀 %s，保留相对文件名", (workspace, input, expected) => {
  const trace = makeToolTrace();
  trace.title = input;
  const output = exportPublicTrace(trace, { ...options, workspace });
  expect(output.title).toBe(expected);
  expect(scanPublicData(output)).toEqual([]);
});

it.each([
  "F:\\other\\private.txt", "/private/demo-other/file", "/home/visitor/notes.md", "文件位于/home/user/a.txt",
  "sk-test-0123456789abcd", "Bearer synthetic-token-123",
])("发现未处理的宿主路径或疑似令牌时拒绝导出（样本 %#）", sample => {
  const trace = makeToolTrace();
  trace.title = "样本 " + sample;
  const issues = scanPublicData(trace);
  expect(issues.map(item => item.path)).toEqual(["/title"]);
  expect(JSON.stringify(issues)).not.toContain(sample);
  expect(() => exportPublicTrace(trace, options)).toThrow(/不能安全导出/u);
});

it("输入无需预先声明脱敏成功，只有通过检查的副本才会标记为已脱敏", () => {
  const trace = withPrivateText();
  const candidate = { ...trace, capture: { ...trace.capture, sanitized: false } };
  const output = exportPublicTrace(candidate, options);
  expect(output.capture).toEqual(trace.capture);
  expect(JSON.stringify(output)).not.toContain(secret);
  expect(candidate.capture.sanitized).toBe(false);
});

it("拒绝不完整的私有记录、额外字段和无法安全替换的选项", () => {
  const trace = makeToolTrace();
  expect(() => exportPublicTrace({ schemaVersion: "raw-1", recording: trace }, options)).toThrow(/轨迹.*校验/u);
  expect(() => exportPublicTrace({ ...trace, privateField: secret }, options)).toThrow(/轨迹.*校验/u);
  expect(() => exportPublicTrace(trace, { ...options, workspace: "/" })).toThrow();
  expect(() => exportPublicTrace(trace, { ...options, sensitiveValues: [""] })).toThrow();
});

it("数字参数命中显式敏感值时拒绝导出，不把数字替换为字符串", () => {
  const trace = makeToolTrace();
  for (const { payload } of trace.events) {
    if ("message" in payload) {
      for (const call of payload.message.toolCalls ?? []) call.arguments.number = 734205;
    }
    if ("call" in payload) payload.call.arguments.number = 734205;
  }
  expect(() => exportPublicTrace(trace, { ...options, sensitiveValues: ["734205"] })).toThrow(/不能安全导出/u);
});

it("拒绝无法无损表示为 JSON 的记录，不静默丢失数据", () => {
  const trace = makeToolTrace();
  Object.assign(trace.events, { extraField: secret });
  expect(() => exportPublicTrace(trace, options)).toThrow(/轨迹.*校验/u);
});

it("保留文档注释、序列化后的换行和单独的文件协议名", () => {
  const comment = "/**\n * 文档注释\n */\n";
  const input = [comment, JSON.stringify({ content: comment }), "举例说明 `file://`"];
  expect(scanPublicData(input)).toEqual([]);
});

it.each(["/** 检查 /home/test/original */", "file:///tmp/original", "file://server/share/original", "/*private/record"])(
  "仍然拒绝注释中的宿主路径和带实际地址的文件协议（样本 %#）", sample => {
    expect(scanPublicData({ sample }).map(finding => finding.path)).toEqual(["/sample"]);
  },
);
