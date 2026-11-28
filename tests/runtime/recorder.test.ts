import { expect, it } from "vitest";
import { createRecorder } from "@harness/runtime";
import type { RunMode, Snapshot } from "@harness/contracts";

const context = { agentId: "main", parentAgentId: null, anchorId: null };

it("记录器为不同 Agent 生成全局连续序号和不倒退的相对时间", () => {
  let time = 100;
  const recorder = createRecorder(() => time);
  recorder.emit("run.started", { input: "任务", mode: "readonly" }, context);
  time = 90;
  recorder.emit("run.started", { input: "子任务", mode: "readonly" }, { ...context, agentId: "child", parentAgentId: "main" });
  time = 120;
  recorder.emit("run.finished", { status: "completed", content: "完成", code: null }, context);
  const { events } = recorder.read();
  expect(events.map(event => event.seq)).toEqual([1, 2, 3]);
  expect(events.map(event => event.atMs)).toEqual([0, 0, 20]);
  expect(new Set(events.map(event => event.id)).size).toBe(3);
});

it("输入和读出的可变数据都不能篡改已记录事件或快照", () => {
  const recorder = createRecorder();
  const payload: { input: string; mode: RunMode } = { input: "原始任务", mode: "readonly" };
  recorder.emit("run.started", payload, context);
  const snapshot: Snapshot = { id: "s1", messages: [{ id: "u1", role: "user", source: "user", content: "原始消息" }], tools: [] };
  recorder.snapshot(snapshot);
  payload.input = "改写";
  if (snapshot.messages[0]) snapshot.messages[0].content = "改写";
  const read = recorder.read();
  read.events.length = 0;
  read.snapshots.length = 0;
  expect(recorder.read().events[0]).toMatchObject({ payload: { input: "原始任务" } });
  expect(recorder.read().snapshots[0]?.messages[0]?.content).toBe("原始消息");
  expect(() => recorder.snapshot(snapshot)).toThrow(/快照.*重复/);
});
