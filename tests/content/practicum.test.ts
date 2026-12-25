import { readFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { describe, expect, test } from "vitest";
import { buildPracticum, findRecords, review, tasks } from "../../apps/web/lib/practicum.js";

const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/repo-review-live.json", "utf8")));

describe("第六课综合实战", () => {
  test("精选和搜索都能回到原始事件，区分错误返回与后续转述", () => {
    const records = buildPracticum(trace);
    expect(records.map(r => r.event)).toEqual(trace.events);
    expect(records.filter(r => r.snapshot)).toHaveLength(19);
    expect(records.every(r => r.text && r.title && r.actor)).toBe(true);
    const featured = findRecords(records, "", false);
    expect(featured).toHaveLength(22);
    for (const step of tasks.flatMap(t => t.requirements.flat(2))) {
      expect(featured.some(r => r.event.seq === step)).toBe(true);
    }
    expect(findRecords(records, "#043", true).map(r => r.related)).toEqual([42]);
    expect(findRecords(records, "  read_file ", false).some(r => r.event.seq === 37)).toBe(true);
    const hits = findRecords(records, "file_Not_Found", false);
    expect(hits.length).toBeGreaterThan(2);
    expect(hits.filter(r => r.failed).map(r => r.event.seq)).toEqual([37, 43]);
    expect(findRecords(records, "#0", true)).toEqual([]);
  });
  test("结论和证据须同时成立，允许子任务合证及两种保存回执", () => {
    expect(tasks).toHaveLength(4);
    const routes = [
      { index: 0, choice: 1, pins: [37, 43] },
      { index: 1, choice: 2, pins: [78, 88] },
      { index: 2, choice: 0, pins: [61, 97] },
      { index: 2, choice: 0, pins: [39, 49, 97] },
      { index: 3, choice: 1, pins: [104, 106] },
      { index: 3, choice: 1, pins: [105, 106] },
    ];
    for (const { index, choice, pins } of routes) {
      const task = tasks[index];
      if (!task) throw new Error("缺少判断");
      expect(review(task, { choice, pins }).state).toBe("pass");
      expect(review(task, { choice, pins: pins.slice(1) }).state).toBe("missing");
      expect(review(task, { choice, pins: [...pins, 108] }).state).toBe("extra");
      expect(review(task, { choice: (choice + 1) % 3, pins }).state).toBe("wrong");
      expect(review(task, { choice: null, pins }).state).toBe("blank");
    }
  });
  test("记忆提议、获批正文和末条工具消息必须对应同一次调用", () => {
    const changed = structuredClone(trace);
    const accepted = changed.events[103];
    if (accepted?.type !== "memory.updated") throw new Error("缺少记忆决定");
    accepted.payload.text = "另一条无关的约定";
    expect(() => buildPracticum(changed)).toThrow("记忆来源");

    const mixed = structuredClone(trace);
    const message = mixed.snapshots.at(-1)?.messages.at(-1);
    if (!message || message.role !== "tool") throw new Error("缺少工具回执");
    message.toolCallId = "unrelated-call";
    expect(() => buildPracticum(mixed)).toThrow("记忆来源");
  });

  test("录制、授权对象、复查文件或上下文一旦改变就停止评分", () => {
    for (const n of [37, 71, 78, 89, 97, 104, 106]) {
      const changed = structuredClone(trace);
      const event = changed.events[n - 1];
      if (!event) throw new Error("缺少测试事件");
      switch (event.type) {
        case "tool.finished":
          if (n === 37) event.payload.denied = true;
          else if (n === 89) event.payload.isError = true;
          else event.payload.content = event.payload.content.replace("README.md", "other.md");
          break;
        case "approval.resolved":
          event.payload.decision = "deny";
          break;
        case "memory.updated":
          event.payload.status = "rejected";
          break;
        case "model.requested":
          event.payload.snapshotId = "other";
          break;
        default:
          throw new Error("证据类型改变");
      }
      expect(() => buildPracticum(changed), String(n)).toThrow();
    }
    const wrong = structuredClone(trace);
    wrong.capture.mode = "scripted";
    expect(() => buildPracticum(wrong)).toThrow();
  });
});

test("读取调用和写入申请可补充对应结果，不能替代结果或用于其他判断", () => {
  const records = buildPracticum(trace);
  for (const { index, choice, first, second } of [
    { index: 0, choice: 1, first: 37, second: 43 },
    { index: 1, choice: 2, first: 78, second: 88 },
  ]) {
    const task = tasks[index];
    if (!task) throw new Error("缺少判断");
    const a = records[first - 1]?.related;
    const b = records[second - 1]?.related;
    if (!a || !b) throw new Error("缺少配对的调用或申请");
    for (const pins of [[a, first, second], [first, b, second], [second, a, first, b]]) {
      expect(review(task, { choice, pins })).toMatchObject({ state: "pass", extra: [] });
      expect(review(task, { choice: 0, pins }).state).toBe("wrong");
      expect(review(task, { choice, pins: [...pins, 71, 79, 108] })).toMatchObject({
        state: "extra",
        extra: [71, 79, 108],
      });
    }
    for (const pins of [[a, b], [a, second], [b, first], [a, first, b]]) {
      expect(review(task, { choice, pins })).toMatchObject({ state: "missing", extra: [] });
    }
  }
  for (const { task, pins, extra } of [
    { task: tasks[0], pins: [37, 43, 77], extra: [77] },
    { task: tasks[1], pins: [78, 88, 42, 76, 86], extra: [42, 76, 86] },
    { task: tasks[2], pins: [60, 61, 97], extra: [60] },
    { task: tasks[3], pins: [103, 104, 106], extra: [103] },
  ]) {
    if (!task) throw new Error("缺少判断");
    expect(review(task, { choice: task.answer, pins })).toMatchObject({ state: "extra", extra });
  }
});
