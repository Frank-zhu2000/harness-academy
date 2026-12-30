import type { Gate } from "./gate-contract.ts";

// 这是起步规则。只看总分会放行有严重回归的版本。
export const decide: Gate = ({ before, after }) => ({
  allowed: after.passed >= before.passed,
  blockers: [],
});
