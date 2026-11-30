import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { projectTrace, readPlayerLocation, writePlayerLocation, selectSnapshot, getPlayerLocationNotice } from "@harness/core/replay";
import { makeToolTrace } from "../helpers/trace.js";

it("从事件重算状态，快进后回退与直接跳转完全一致", () => {
  const trace = makeToolTrace();
  const original = structuredClone(trace);
  const before = projectTrace(trace, 1);
  projectTrace(trace, trace.events.length - 1);
  expect(projectTrace(trace, 1)).toEqual(before);
  expect(before.snapshotId).toBe(trace.snapshots[0]?.id);
  expect(before.visibleEvents).toHaveLength(2);
  expect(trace).toEqual(original);
});
it("最后一步显示真实结果与根运行状态，投影可变结果不影响原始数据", () => {
  const trace = makeToolTrace();
  const state = projectTrace(trace, trace.events.length - 1);
  expect(state.status).toBe("completed");
  expect(state.lastContent).toBe("已完成测试");
  state.visibleEvents.length = 0;
  expect(trace.events.length).toBeGreaterThan(0);
});
it("工具步骤展示实际工具文本，回到开始不遗留快照和输出", () => {
  const trace = makeToolTrace();
  const toolIndex = trace.events.findIndex(event => event.type === "tool.finished");
  expect(projectTrace(trace, toolIndex).lastContent).toBe("需求文本");
  expect(projectTrace(trace, 0)).toMatchObject({ activeAgentId: "main", snapshotId: null, lastContent: "", status: "idle" });
});
it.each([-30, Number.NaN, Number.NEGATIVE_INFINITY])("无效或负步骤 %s 回到开始", step => {
  expect(projectTrace(makeToolTrace(), step).step).toBe(0);
});
it("超出范围夹到结尾，小数向下取整", () => {
  const trace = makeToolTrace();
  expect(projectTrace(trace, 999).step).toBe(trace.events.length - 1);
  expect(projectTrace(trace, 2.8).step).toBe(2);
});

it("按请求 ID 取得独立快照，不暴露可变的原始记录", () => {
  const trace = makeToolTrace();
  const snapshot = selectSnapshot(trace, "r1");
  expect(snapshot.id).toBe("s1");
  snapshot.messages.length = 0;
  expect(trace.snapshots[0]?.messages).toHaveLength(1);
});

it("缺少请求或其快照时明确报错，不能替换为其他快照", () => {
  const trace = makeToolTrace();
  expect(() => selectSnapshot(trace, "not-recorded")).toThrow(/请求/u);
  trace.snapshots = [{ id: "unrelated", messages: [], tools: [] }];
  expect(() => selectSnapshot(trace, "r1")).toThrow(/快照/u);
});

it("URL 对外步骤从 1 开始，保留子路径、其他查询和锚点", () => {
  const trace = makeToolTrace();
  const url = new URL("https://academy.test/harness-academy/playground/test-trace/?other=keep#source");
  const written = writePlayerLocation(url, { step: 2, agentId: "main" });
  expect(written).toBe("/harness-academy/playground/test-trace/?other=keep&step=3&agent=main#source");
  expect(readPlayerLocation(new URL(written, url), trace)).toEqual({ step: 2, agentId: "main" });
  expect(url.searchParams.has("step")).toBe(false);
});

it("默认检查全部 Agent，空筛选写回时去掉 agent 参数", () => {
  const trace = makeToolTrace();
  const url = new URL("https://academy.test/playground/test-trace/?step=2&agent=main");
  expect(readPlayerLocation(new URL("https://academy.test/"), trace)).toEqual({ step: 0, agentId: "" });
  expect(writePlayerLocation(url, { step: 0, agentId: "" })).toBe("/playground/test-trace/?step=1");
});

it.each(["0", "-1", "2.5", "NaN", "Infinity", "1e2", "999999999999999999999", "999"])("非法 URL 步骤 %s 回退到第一步", value => {
  const url = new URL("https://academy.test/");
  url.searchParams.set("step", value);
  expect(readPlayerLocation(url, makeToolTrace()).step).toBe(0);
  expect(getPlayerLocationNotice(url, makeToolTrace())).toMatch(/回退/u);
});

it("重复 step 或未知 Agent 参数明确回退，不接受任意筛选值", () => {
  const trace = makeToolTrace();
  const url = new URL("https://academy.test/?step=2&step=3&agent=%3Cscript%3E");
  expect(readPlayerLocation(url, trace)).toEqual({ step: 0, agentId: "" });
  expect(getPlayerLocationNotice(url, trace)).toMatch(/Agent/u);
  expect(getPlayerLocationNotice(new URL("https://academy.test/?step=2&agent=main"), trace)).toBeNull();
  expect(() => writePlayerLocation(url, { step: Number.NaN, agentId: "" })).toThrow(/步骤/u);
});

it("并行子任务之后切回父 Agent，不能泄漏最后一个子任务的请求快照", () => {
  const input: unknown = JSON.parse(readFileSync("apps/web/public/academy/traces/lesson-06-scripted.json", "utf8"));
  const trace = parseTrace(input);
  const childRequest = trace.events.find(event => event.type === "model.requested" && event.parentAgentId !== null);
  if (childRequest?.type !== "model.requested") throw new Error("第六课缺少子请求");
  const parentIndex = trace.events.findIndex(event => event.seq > childRequest.seq && event.agentId === "main" && event.type === "agent.finished");
  expect(parentIndex).toBeGreaterThan(0);
  const prior = trace.events.slice(0, parentIndex + 1);
  const rootRequest = prior.filter(event => event.type === "model.requested").filter(event => event.agentId === "main").at(-1);
  if (!rootRequest) throw new Error("第六课缺少父请求");
  expect(projectTrace(trace, parentIndex).snapshotId).toBe(rootRequest.payload.snapshotId);
  const childState = projectTrace(trace, parentIndex, childRequest.agentId);
  expect(childState.activeAgentId).toBe(childRequest.agentId);
  expect(childState.visibleEvents.map(event => event.seq)).toEqual(prior.map(event => event.seq));
  const locationUrl = new URL("https://academy.test/");
  locationUrl.searchParams.set("step", String(parentIndex + 1));
  locationUrl.searchParams.set("agent", childRequest.agentId);
  expect(readPlayerLocation(locationUrl, trace)).toEqual({ step: parentIndex, agentId: childRequest.agentId });
});
