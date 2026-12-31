import type { Job, Limits, Scenario, Usage } from "./types.ts";

const limits: Limits = { requests: 3, tools: 2, deadlineMs: 20, tokens: 25, credits: 36 };
const reported = (input: number, output: number): Usage => ({ source: "reported", input, output });
function model(id: string, actor: string, atMs: number, end: number, input: number, maxOutput: number,
  usage: Usage, purpose: "task" | "summary" = "task"): Job {
  return { id, actor, atMs, action: { kind: "model", purpose, input, maxOutput }, receipt: { atMs: end, usage } };
}
function tool(id: string, atMs: number, name: string, result: "ok" | "failed" = "ok"): Job {
  return { id, actor: "主任务", atMs, action: { kind: "tool", name }, result };
}

// 自造的微型排程。前两组只平移指南请求及其回执，同一毫秒先处理回执。
const plan = model("plan", "主任务", 0, 4, 4, 2, reported(4, 1));
const intro = model("intro", "介绍子任务", 5, 9, 6, 4, reported(6, 1));
const guide = (atMs: number) => model("guide", "指南子任务", atMs, atMs + 7, 6, 4, reported(6, 4));
const check = tool("links", 18, "check_links");
const parallel = [plan, intro, guide(5), check];
const write = tool("write", 20, "write_file");
export const scenarios = {
  parallel: { limits, jobs: parallel },
  serial: { limits, jobs: [plan, intro, guide(9), check] },
  tokens: { limits: { ...limits, tokens: 24, credits: 60 }, jobs: parallel },
  requests: { limits: { ...limits, requests: 2 }, jobs: [
    plan, model("compress", "主任务", 4, 6, 2, 2, reported(2, 1), "summary"), guide(7),
  ] },
  tools: { limits: { ...limits, tools: 1 }, jobs: [tool("read", 1, "read_file", "failed"), tool("retry", 2, "read_file")] },
  deadline: { limits, jobs: [tool("read", 1, "read_file"), write] },
  unknown: { limits: { ...limits, credits: 43 }, jobs: [plan,
    model("intro", "介绍子任务", 5, 9, 6, 4, { source: "reported", input: 6, output: null }), guide(5),
    tool("write", 13, "write_file"),
  ] },
  overrun: { limits: { ...limits, credits: 5 }, jobs: [
    model("plan", "主任务", 0, 4, 2, 1, reported(4, 3)), tool("write", 5, "write_file"),
  ] },
} satisfies Record<string, Scenario>;
