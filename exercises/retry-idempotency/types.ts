// 每次发送有独立的尝试编号。业务键只标识一次获准的追加。
export type Append = Readonly<{ key: string; board: string; text: string }>;
export type RecordState =
  | Readonly<{ kind: "pending"; request: Append }>
  | Readonly<{ kind: "committed"; request: Append; receipt: string }>;
export type Lookup = RecordState | { kind: "missing" } | { kind: "unavailable" };

export type Existing = { kind: "wait" } | { kind: "conflict" } | { kind: "reuse"; receipt: string };
export type Admission = { kind: "reserve" } | Existing;
export type Timeout = Readonly<{
  request: Append;
  approved: Append | null;
  lookup: Lookup;
  attempts: number;
  nowMs: number;
  deadlineMs: number;
  protectedUntilMs: number | null;
}>;
export type Decision = Existing
  | { kind: "stop"; reason: "APPROVAL" | "NO_GUARANTEE" | "LIMIT" | "DEADLINE" }
  | { kind: "retry"; request: Append; atMs: number };

export interface Policy {
  admit(this: void, request: Append, current: RecordState | undefined): Admission;
  afterTimeout(this: void, state: Timeout): Decision;
}
