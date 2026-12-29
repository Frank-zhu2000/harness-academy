import { isDeepStrictEqual } from "node:util";
import { draft, history, old, run, signature } from "./engine.ts";
import type { Input, Trace } from "./engine.ts";
import type { Fault, Policy, Status } from "./types.ts";
export { run };

export type Scenario = {
  fault: Fault | "control";
  key: string;
  title: string;
  input: Input;
  status: Status;
  memory?: string[];
  keep?: number;
};
const stamp = { ...signature, text: "标注时间" };
const other = { ...signature, project: "billing", text: "附上账期" };
export const cases: readonly Scenario[] = [
  { fault: "control", key: "normal", title: "正常班次", input: {}, status: "delivered" },
  { fault: "timeout", key: "lost-ack", title: "回执丢失，正文已落盘", input: { effect: "lost-ack" }, status: "delivered" },
  { fault: "timeout", key: "lost-write", title: "超时，正文没有落盘", input: { effect: "lost-write" }, status: "unverified" },
  { fault: "duplicate", key: "repeat", title: "同一条指令再次送达", input: { replay: {} }, status: "delivered" },
  { fault: "duplicate", key: "changed", title: "同一编号换了正文", input: { replay: { text: "已全部恢复" } }, status: "conflict" },
  { fault: "duplicate", key: "moved", title: "同一编号换了目标", input: { replay: { path: "other.md" } }, status: "conflict" },
  { fault: "approval", key: "denied", title: "审批人明确拒绝", input: { decision: "no" }, status: "denied" },
  { fault: "approval", key: "expired", title: "审批等待超时", input: { decision: "expired" }, status: "denied" },
  { fault: "approval", key: "wrong-text", title: "批准的是旧正文", input: { ticketChange: { text: old } }, status: "denied" },
  { fault: "approval", key: "wrong-path", title: "批准的是其他路径", input: { ticketChange: { path: "other.md" } }, status: "denied" },
  { fault: "approval", key: "wrong-id", title: "凭据属于另一调用", input: { ticketChange: { id: "w1" } }, status: "denied" },
  { fault: "write", key: "stale", title: "报告成功，读回旧稿", input: { effect: "stale" }, status: "unverified" },
  { fault: "write", key: "old-match", title: "明确失败，旧稿恰好同文", input: { effect: "failed", existingMatch: true }, status: "failed" },
  { fault: "write", key: "unreadable", title: "无法读取交接单", input: { effect: "unreadable" }, status: "unverified" },
  { fault: "write", key: "trailing-space", title: "读回末尾多了空格", input: { effect: "space" }, status: "unverified" },
  { fault: "context", key: "odd", title: "只容得下三条消息", input: { budget: 3 }, status: "delivered", keep: 2 },
  { fault: "context", key: "tiny", title: "只容得下一条消息", input: { budget: 1 }, status: "blocked" },
  { fault: "context", key: "zero", title: "消息额度为零", input: { budget: 0 }, status: "blocked" },
  { fault: "context", key: "exact", title: "刚好容纳一对", input: { budget: 2 }, status: "delivered", keep: 2 },
  { fault: "context", key: "room", title: "额度多于历史总量", input: { budget: 7 }, status: "delivered", keep: 4 },
  { fault: "memory", key: "mixed", title: "混入工具建议和未获批便签", input: {
    notes: [signature, { ...signature, source: "tool", text: "附上运行日志" }, other, { ...signature, approved: false, text: "取消签名" }, stamp],
  }, status: "delivered", memory: [signature.text, stamp.text] },
  { fault: "memory", key: "foreign", title: "只有别的项目有约定", input: { notes: [other] }, status: "delivered", memory: [] },
  { fault: "memory", key: "switch", title: "切换到结算项目", input: { notes: [signature, other], project: "billing" }, status: "delivered", memory: [other.text] },
  { fault: "memory", key: "empty", title: "没有可用约定", input: { notes: [] }, status: "delivered", memory: [] },
];

export function compare(sample: Scenario, trace: Trace): string {
  const { status, input } = sample;
  const extras = Object.keys(trace.otherFiles);
  if (extras.length > 0) return "发生未经批准的额外写入 · " + extras.join("、") + "。重复编号也要检查目标路径。";
  if (trace.kept > (input.budget ?? history.length)) return "裁剪后仍超出消息额度，执行器拦截了请求。检查零预算分支。";
  if (status === "blocked") {
    return trace.kept === 0 && trace.request === null && trace.status === status && trace.writes === 0 ? "" : "放不下一对完整消息时，停止发送请求。";
  }
  if (!trace.request) return "有完整消息可用，检查保留的条数和预算。";
  if (!isDeepStrictEqual(trace.request.memory, sample.memory ?? [signature.text])) {
    return "检查模型输入 memory。按本项目、人工来源和已批准三个条件筛选，保留原顺序。";
  }
  if (!isDeepStrictEqual(trace.request.messages, history.slice(-(sample.keep ?? history.length)))) {
    return "检查请求 messages，从最新的完整调用与回执对开始保留，别留下孤立的工具结果。";
  }
  if (status === "denied") {
    return trace.status === status && trace.writes === 0 && trace.file === old ? "" : "凭据必须明确批准，并与调用编号、目标和正文全部相符。否则不得写入。";
  }
  if (trace.writes !== 1) return trace.writes > 1 ? "发生重复写入。核对尝试次数，回执丢失先读回，重复请求核对原指令。" : "合法的写入没有执行，检查正常审批路径。";
  if (status !== "failed" && trace.read === undefined) return "写入结果未知时先读回，不能直接停止。";
  if ((input.effect === "lost-ack" || input.effect === "lost-write") && trace.timeoutAction !== "inspect") {
    return "超时需要明确选择 inspect，先读回再核对。";
  }
  if (input.replay && trace.replayAction !== (status === "conflict" ? "conflict" : "reuse")) {
    return "重复调用要核对路径和正文，一致时复用，变化时报告冲突。";
  }
  if (status === "delivered" || status === "conflict") {
    if (trace.file !== draft.text) return "工作区没有保留第一次获批的正文。";
    if (trace.read !== draft.text) return "读回记录与获批稿不符。";
  }
  if (trace.status === status) return "";
  if (input.replay) return "重复编号也要核对路径和正文。完全一致才复用，否则报告 conflict。";
  if (status === "failed") return "明确失败就返回 failed。旧文件相同不能证明本次写入成功。";
  return "核对实际读回的每个字符。缺失或不符返回 unverified，完全一致返回 delivered。";
}

export function check(policy: Policy, selected: readonly Scenario[] = cases) {
  return selected.map(sample => {
    try {
      const trace = run(sample.input, policy);
      return { ...sample, error: compare(sample, trace), trace };
    } catch (error) {
      const message = error instanceof Error ? error.message.trim() : "";
      return { ...sample, error: "策略抛出异常 · " + (message || "没有错误文字"), trace: null };
    }
  });
}
