import assert from "node:assert/strict";
import { test } from "node:test";
import * as policy from "./policy.ts";
import { compare, run } from "./simulator.ts";

await test("对照 · 同一个键拿回同一回执，换键会多写一条、多扣 4 点", () => {
  const { same, fresh } = compare(policy);
  assert.deepEqual(same, { sends: 2, receipts: ["R1", "R1"], writes: 1, credits: 4 });
  assert.deepEqual(fresh, { sends: 2, receipts: ["R1", "R2"], writes: 2, credits: 8 });
});
await test("正常 · 一次发送，一条记录，扣 4 点", () => {
  const report = run("ok", policy);
  assert.deepEqual([report.sends, report.writes, report.credits, report.result], [1, 1, 4, "R1"]);
});
await test("回执丢失 · 查到已提交就返回原回执", () => {
  const report = run("lost-ack", policy);
  assert.deepEqual([report.sends, report.writes, report.credits, report.result], [1, 1, 4, "R1"]);
});
await test("请求丢失 · 保护期内补发，使用新尝试编号和原业务键", () => {
  const report = run("lost-write", policy);
  assert.deepEqual(report.sentAt, [0, 10]);
  assert.deepEqual([report.writes, report.credits, report.result], [1, 4, "R1"]);
});
await test("收件迟到 · 首发在重试之后到达，仍只提交一次", () => {
  const report = run("late", policy);
  assert.deepEqual(report.sentAt, [0, 10]);
  assert.deepEqual([report.writes, report.credits, report.result], [1, 4, "R1"]);
  assert.ok(report.events.some(row => row.time === 12 && row.attempt === 1 && row.kind === "reuse"));
});
await test("仍在执行 · 不能拿事后可见的提交冒充已收到回执", () => {
  const report = run("pending", policy);
  assert.deepEqual([report.sends, report.writes, report.result], [1, 1, "WAIT"]);
});
await test("查询失败 · 重发撞上未完成的占位时必须等待", () => {
  const report = run("overlap", policy);
  assert.deepEqual([report.sends, report.writes, report.credits, report.result], [2, 1, 4, "WAIT"]);
});
await test("查询失败 · 有效的防重承诺允许同键取回原结果", () => {
  const report = run("unavailable", policy);
  assert.deepEqual([report.sends, report.writes, report.result], [2, 1, "R1"]);
});
await test("无可靠防重或窗口不够 · 停下核对，拒绝盲发", () => {
  for (const name of ["legacy", "short-window"] satisfies Parameters<typeof run>[0][]) {
    const report = run(name, policy);
    assert.deepEqual([report.sends, report.writes, report.result], [1, 1, "NO_GUARANTEE"]);
  }
});
await test("连续丢失 · 退避 5 和 10 毫秒，首发计入上限", () => {
  const report = run("exhausted", policy);
  assert.deepEqual(report.sentAt, [0, 10, 25]);
  assert.deepEqual([report.result, report.writes], ["LIMIT", 0]);
});
await test("截止时刻 · 不能把超时前剩下的几毫秒当成重试时间", () => {
  const report = run("deadline", policy);
  assert.deepEqual([report.sends, report.writes, report.result], [1, 0, "DEADLINE"]);
});
await test("批准在退避期间撤回 · 发送前还要查一次", () => {
  const report = run("revoked", policy);
  assert.deepEqual([report.sentAt, report.result, report.credits], [[0], "APPROVAL", 0]);
});
