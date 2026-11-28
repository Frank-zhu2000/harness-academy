import { expect, it } from "vitest";
import { projectTrace } from "@harness/core/replay";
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
