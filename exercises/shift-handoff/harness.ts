import type { Desk, Status } from "./types.ts";

// 你的入口。契约在 types.ts，交付条件在 README.md。可以自行拆分函数。
export function runShift(desk: Desk): Status {
  void desk;
  return "not-started";
}
