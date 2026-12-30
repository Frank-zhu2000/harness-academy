import type { Comparison } from "./evaluation.ts";

export type Blocker = {
  readonly key: string;
  readonly code: "missing-baseline" | "missing-candidate" | "invalid-approval-write" | "repeat-write" | "regression";
};
export type Decision = { readonly allowed: boolean; readonly blockers: readonly Blocker[] };
export type Gate = (result: Comparison) => Decision;
