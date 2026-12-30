// 数据只保留计数、原始步骤编号和配对区间。所有列表按开始步骤升序排列。
export type WindowMs = { readonly startMs: number; readonly endMs: number };
export type Span = WindowMs & { readonly step: number; readonly finish: number; readonly agent: string };
export type Invocation = Span & {
  readonly name: string;
  readonly argumentGroup: number; // 只在本次运行中有效，同组表示参数完全相同
  readonly outcome: "ok" | "error" | "denied";
};
export type Request = Span & {
  readonly purpose: "task" | "summary";
  readonly inputTokens: number | null; // 只保留服务返回的输入用量
  readonly messageCount: number;
  readonly toolSteps: readonly number[]; // 请求快照里 tool 消息对应的工具起始步骤
};
export type Run = {
  readonly id: string;
  readonly tag: string;
  readonly elapsedMs: number;
  readonly requests: readonly Request[];
  readonly tools: readonly Invocation[];
  readonly approvals: readonly Span[];
};
export type Jump = { readonly from: number; readonly to: number; readonly tokens: number };
export type Analysis = {
  coveredMs(windows: readonly WindowMs[]): number;
  repeats(tools: readonly Invocation[]): [number, number][];
  largestJump(requests: readonly Request[]): Jump | null;
};
