// 所有数字都是非负整数。模拟器用整数点计价，不对应任何服务商的账单。
export type Amount = Readonly<{ tokens: number; credits: number }>;
export function amount(input: number, output: number): Amount {
  return { tokens: input + output, credits: input + 3 * output };
}

export type Limits = Amount & Readonly<{ requests: number; tools: number; deadlineMs: number }>;
export type Ledger = Readonly<{ requests: number; tools: number; paid: Amount; held: Amount }>;
export type Request = Readonly<{ kind: "model"; purpose: "task" | "summary"; input: number; maxOutput: number }>;
export type Action = Request | Readonly<{ kind: "tool"; name: string }>;
export type Usage = Readonly<{
  source: "reported" | "estimated" | "unknown";
  input: number | null;
  output: number | null;
}>;
export type Settlement = { kind: "unknown" } | { kind: "paid" | "overrun"; actual: Amount };
export type Refusal = "DEADLINE" | "TOOL_LIMIT" | "REQUEST_LIMIT" | "TOKEN_LIMIT" | "CREDIT_LIMIT";
export type Reason = Refusal | "USAGE_UNKNOWN" | "OVER_RESERVATION";

export interface Policy {
  reserve(this: void, request: Request): Amount;
  refuse(this: void, limits: Limits, ledger: Ledger, atMs: number, action: Action, next: Amount): Refusal | null;
  settle(this: void, request: Request, usage: Usage): Settlement;
}

export type Job = Readonly<{ id: string; actor: string; atMs: number }> & (
  | Readonly<{ action: Request; receipt: { atMs: number; usage: Usage } }>
  | Readonly<{ action: Extract<Action, { kind: "tool" }>; result: "ok" | "failed" }>
);
export type Scenario = Readonly<{ limits: Limits; jobs: readonly Job[] }>;
export type Row = Readonly<{ id: string; actor: string; atMs: number; ledger: Ledger }> & (
  | { kind: "reserved"; request: Request; quote: Amount }
  | { kind: "tool"; name: string; result: "ok" | "failed" }
  | { kind: "refused"; reason: Refusal; quote: Amount }
  | { kind: "receipt"; usage: Usage; settlement: Settlement }
);
export type Result = { ledger: Ledger; stop: { id: string; atMs: number; reason: Reason } | null; rows: Row[] };
