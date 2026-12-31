import type { Admission, Append, Decision, RecordState, Timeout } from "./types.ts";

// 第一步。这里故意把重复到达也当成新操作。按 README 修好工具端的判断。
export function admit(request: Append, current: RecordState | undefined): Admission {
  void request;
  void current;
  return { kind: "reserve" };
}

// 第二步。这里故意在任何超时后都重发。只使用执行器此刻可见的证据。
export function afterTimeout(state: Timeout): Decision {
  return { kind: "retry", request: state.request, atMs: state.nowMs + 5 };
}
