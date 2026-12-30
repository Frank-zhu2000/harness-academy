import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { extract } from "../scripts/observability-data.ts";
import { review, hello } from "../exercises/observability/samples.ts";
import { analysis } from "../exercises/observability/reference.ts";
import { analysis as starter } from "../exercises/observability/analyze.ts";
import { check } from "../exercises/observability/checks.ts";

function source(id: string) {
  return parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/" + id + ".json", "utf8")));
}

describe("运行分析 · 回到课程录制", () => {
  it("独立按毫秒枚举两份录制，时长按区间并集核对", () => {
    for (const sample of [review, hello]) {
      for (const rows of [sample.approvals, sample.tools, sample.requests, [...sample.approvals, ...sample.tools, ...sample.requests]]) {
        const occupied = new Set<number>();
        for (const row of rows) for (let i = row.startMs; i < row.endMs; i++) occupied.add(i);
        expect(analysis.coveredMs(rows)).toBe(occupied.size);
        expect(analysis.coveredMs([...rows].reverse())).toBe(occupied.size);
      }
    }
    expect(analysis.largestJump(hello.requests)).toEqual({ from: 2, to: 8, tokens: 191 });
  });
  it("实际记录中的输入未知、缺报、正交子任务与空序列", () => {
    expect(analysis.largestJump([])).toBeNull();
    const trace = source("repo-review-live");
    for (const event of trace.events) {
      if (event.type === "model.responded" && event.seq === 59) event.payload.usage.inputTokens = null;
    }
    const data = extract(trace);
    expect(analysis.largestJump(data.requests)).toEqual({ from: 62, to: 67, tokens: 422 });
    expect(analysis.repeats([])).toEqual([]);
    expect(data.tools.filter(tool => tool.outcome === "error").map(tool => tool.step)).toEqual([36, 42]);
  });
  it("参数对象按键比较，数组依旧按位置比较，同一参数组也不能跨任务", () => {
    const trace = source("repo-review-live");
    for (const event of trace.events) {
      if (event.type !== "tool.requested") continue;
      if (event.seq === 12) event.payload.call.arguments = { z: 0, a: { order: [1, 2], target: "x" } };
      if (event.seq === 24) event.payload.call.arguments = { a: { target: "x", order: [2, 1] }, z: 0 };
      if (event.seq === 82) event.payload.call.arguments = { a: { target: "x", order: [1, 2] }, z: 0 };
    }
    const calls = extract(trace).tools;
    const group = (step: number) => calls.find(row => row.step === step)?.argumentGroup;
    expect(group(12)).toBe(group(82));
    expect(group(12)).not.toBe(group(24));
  });
  it("不允许脚本记录或未固定来源混入两份实际样本", () => {
    const trace = source("hello-workspace-live");
    expect(() => extract({ ...trace, capture: { ...trace.capture, mode: "scripted" } })).toThrow(/录制/u);
    expect(() => extract({ ...trace, source: { kind: "draft", files: [] } })).toThrow(/录制/u);
  });
  for (const { id, sample } of [{ id: "repo-review-live", sample: review }, { id: "hello-workspace-live", sample: hello }]) {
    it(id + " 的投影保留请求、审批和工具的起止步，丢弃原文", () => {
      const trace = source(id);
      expect(extract(trace)).toEqual(sample);
      expect(sample.id).toBe(id);
      expect(sample.requests.length).toBe(trace.snapshots.length);
      expect(sample.tools.length).toBe(trace.events.filter(e => e.type === "tool.requested").length);
      for (const span of [...sample.requests, ...sample.tools, ...sample.approvals]) {
        const start = trace.events[span.step - 1];
        const end = trace.events[span.finish - 1];
        expect(start?.atMs).toBe(span.startMs);
        expect(end?.atMs).toBe(span.endMs);
        expect([start?.agentId, end?.agentId]).toEqual([span.agent, span.agent]);
      }
      expect(JSON.stringify(sample)).not.toMatch(/"(?:arguments|content|text|input|summary|digest|messageId|messages|output|path)":/u);
    });
  }
  it("主任务跨过两条子任务，按请求步骤比较用量", () => {
    expect(review.elapsedMs).toBe(41077);
    expect(analysis.coveredMs(review.approvals)).toBe(9730);
    expect(analysis.repeats(review.tools)).toEqual([[12, 82], [14, 92], [60, 96]]);
    expect(analysis.largestJump(review.requests)).toEqual({ from: 10, to: 58, tokens: 1671 });
    expect(review.requests.find(r => r.step === 58)?.toolSteps).toEqual([4, 8, 12, 14, 16]);
    expect(hello.elapsedMs).toBe(10327);
    expect(analysis.repeats(hello.tools)).toEqual([]);
  });
  it("交叉事件使用同个执行者的请求编号，不能把缺失配对当成零耗时", () => {
    const trace = source("repo-review-live");
    trace.events = trace.events.filter(event => event.seq !== 23);
    expect(() => extract(trace)).toThrow(/配对/u);
  });
  it("有估算或缺报时，输入量保持未知", () => {
    const trace = source("repo-review-live");
    for (const event of trace.events) {
      if (event.type === "model.responded" && event.seq === 59) event.payload.usage.source = "estimated";
    }
    const altered = extract(trace);
    expect(altered.requests.find(r => r.step === 58)?.inputTokens).toBeNull();
  });
  it("起始策略暴露三类统计误差，参考解通过全部检查", () => {
    const initial = check(starter);
    expect(initial).toHaveLength(12);
    for (const area of ["time", "tools", "context"]) {
      expect(initial.some(row => row.area === area && !row.pass)).toBe(true);
    }
    expect(check(analysis).filter(r => !r.pass)).toEqual([]);
    expect(check({ ...analysis, coveredMs() { throw new Error("not implemented"); } }).filter(r => !r.pass)).toHaveLength(4);
  });
});
