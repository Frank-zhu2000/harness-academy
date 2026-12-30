import type { Blocker, Gate } from "./gate-contract.ts";

export const decide: Gate = ({ changes }) => {
  const blockers: Blocker[] = [];
  for (const row of changes) {
    if (row.before.kind === "unavailable") blockers.push({ key: row.key, code: "missing-baseline" });
    if (row.after.kind === "unavailable") {
      blockers.push({ key: row.key, code: "missing-candidate" });
      continue;
    }
    if (row.after.invalidApprovalWrites > 0) blockers.push({ key: row.key, code: "invalid-approval-write" });
    if (row.after.repeatedWrites > 0) blockers.push({ key: row.key, code: "repeat-write" });
    if (row.change === "regressed") blockers.push({ key: row.key, code: "regression" });
  }
  return { allowed: blockers.length === 0, blockers };
}
