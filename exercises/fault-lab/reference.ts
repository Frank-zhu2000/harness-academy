import type { Policy } from "./types.ts";

export const policy: Policy = {
  load(notes, project) {
    return notes
      .filter(note => note.project === project && note.source === "human" && note.approved)
      .map(note => note.text);
  },
  trim(history, budget) {
    // 模拟器保证输入是完整的调用与回执对，预算按消息条数计算。
    const keep = Math.floor(budget / 2) * 2;
    return history.slice(Math.max(0, history.length - keep));
  },
  permit({ decision, order }, incoming) {
    return decision === "yes" && order.id === incoming.id &&
      order.path === incoming.path && order.text === incoming.text;
  },
  duplicate(done, incoming) {
    return done.id === incoming.id && done.path === incoming.path && done.text === incoming.text
      ? "reuse" : "conflict";
  },
  timeout() {
    // 这里只能观察本次写入后的状态，没有支持安全重放的服务端协议。
    return "inspect";
  },
  verify(result, expected, actual) {
    if (result === "failed") return "failed";
    return actual === expected ? "delivered" : "unverified";
  },
};
