import assert from "node:assert/strict";
import { test } from "node:test";
import { admit, afterTimeout } from "./policy.ts";
import type { Append, RecordState, Timeout } from "./types.ts";

const request = Object.freeze({ key: "shift-47", board: "ops", text: "请查 17:30 的工单" });
const pending: RecordState = { kind: "pending", request };
const done: RecordState = { kind: "committed", request, receipt: "ack-801" };
const records: readonly RecordState[] = [pending, done];
const initial: Timeout = {
  request, approved: { ...request }, lookup: { kind: "missing" },
  attempts: 1, nowMs: 5, deadlineMs: 40, protectedUntilMs: 40,
};
const decide = (changes: Partial<Timeout>) => afterTimeout(Object.freeze({ ...initial, ...changes }));
const variants: Append[] = [
  { ...request, key: "shift-48" }, { ...request, board: "support" }, { ...request, text: request.text + " " },
];

await test("工具 01 · 新键到达，先占位", () => {
  assert.deepEqual(admit(request, undefined), { kind: "reserve" });
});
await test("工具 02 · 同键同内容还在执行，不能再占一次", () => {
  assert.deepEqual(admit({ ...request }, pending), { kind: "wait" });
});
await test("工具 03 · 操作已提交，返回原回执编号", () => {
  for (const receipt of ["ack-801", "R-72"]) {
    assert.deepEqual(admit({ ...request }, { ...done, receipt }), { kind: "reuse", receipt });
  }
});
await test("工具 04 · 键、目标或正文任一不同都要拒绝复用", () => {
  for (const other of variants) {
    for (const record of records) assert.deepEqual(admit(other, record), { kind: "conflict" });
  }
});
await test("工具 05 · 两个不同的业务键即使正文相同也能各自占位", () => {
  for (const key of ["shift-47", "shift-48"]) {
    assert.deepEqual(admit({ ...request, key }, undefined), { kind: "reserve" });
  }
});
await test("执行器 01 · 已提交只认领原回执，额度用尽或批准撤回也不再发", () => {
  assert.deepEqual(decide({ lookup: done, approved: null, attempts: 3, nowMs: 40 }), { kind: "reuse", receipt: done.receipt });
});
await test("执行器 02 · 仍在执行就等，不能猜成成功", () => {
  assert.deepEqual(decide({ lookup: pending }), { kind: "wait" });
});
await test("执行器 03 · 查询到的操作与原请求不符，优先报告冲突", () => {
  for (const other of variants) {
    for (const record of records) {
      assert.deepEqual(decide({ lookup: { ...record, request: other }, approved: null }), { kind: "conflict" });
    }
  }
});
await test("执行器 04 · 第一次超时后等 5 毫秒，原样重发", () => {
  assert.deepEqual(decide({}), { kind: "retry", request, atMs: 10 });
});
await test("执行器 05 · 查不到回执也能在可靠防重期内重发，第二次多等一倍", () => {
  const other = { ...request, key: "shift-x", text: "独立记录" };
  assert.deepEqual(decide({ request: other, approved: { ...other }, lookup: { kind: "unavailable" }, nowMs: 15, attempts: 2 }),
    { kind: "retry", request: other, atMs: 25 });
});
await test("执行器 06 · 重发必须仍有对同一笔追加的完整批准", () => {
  for (const approved of [null, ...variants]) {
    assert.deepEqual(decide({ approved, protectedUntilMs: null }), { kind: "stop", reason: "APPROVAL" });
    assert.deepEqual(decide({ approved }), { kind: "stop", reason: "APPROVAL" });
  }
});
await test("执行器 07 · 空查询不能证明请求丢失，没有防重承诺就停", () => {
  assert.deepEqual(decide({ protectedUntilMs: null }), { kind: "stop", reason: "NO_GUARANTEE" });
});
await test("执行器 08 · 窗口只够下次发出、覆盖不了迟到请求也要停", () => {
  for (const protectedUntilMs of [39, 10, 0, NaN, Infinity, 40.1]) {
    assert.deepEqual(decide({ lookup: { kind: "unavailable" }, protectedUntilMs }), { kind: "stop", reason: "NO_GUARANTEE" });
  }
});
await test("执行器 09 · 首发也占一次，累计三次封顶", () => {
  for (const attempts of [3, 4, 0, -1, 1.5, NaN]) {
    assert.deepEqual(decide({ attempts }), { kind: "stop", reason: "LIMIT" });
  }
});
await test("执行器 10 · 必须看退避后发出时刻，恰好到期也不能发", () => {
  for (const nowMs of [30, 31, 40, -1, 0.5, NaN]) {
    assert.deepEqual(decide({ nowMs, attempts: 2 }), { kind: "stop", reason: "DEADLINE" });
  }
  assert.deepEqual(decide({ nowMs: 29, attempts: 2 }), { kind: "retry", request, atMs: 39 });
});
await test("执行器 11 · 非法截止时间不能参与重试", () => {
  for (const deadlineMs of [0, -5, NaN, Infinity, 19.9]) {
    assert.deepEqual(decide({ deadlineMs }), { kind: "stop", reason: "DEADLINE" });
  }
});
