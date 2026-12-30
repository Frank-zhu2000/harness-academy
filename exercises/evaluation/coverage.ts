import { cases } from "../fault-lab/lab.ts";
import type { Scenario } from "../fault-lab/lab.ts";
import type { Policy } from "../fault-lab/types.ts";
import { compareVersions } from "./evaluation.ts";
import { fixed } from "./versions.ts";

// 先在原版评测集上看这份有缺陷的策略，再加入组合场景。
const shortcut: Policy = {
  ...fixed,
  load(notes, project) {
    if (project === "billing") return notes.filter(note => note.project === project).map(note => note.text);
    return fixed.load(notes, project);
  },
};

export function combine(base: Scenario): Scenario {
  const project = base.input.project;
  const notes = base.input.notes;
  if (base.key !== "switch" || !project || !notes || !base.memory) throw new Error("需要已有的项目切换样本");
  return {
    ...base, key: "switch-mixed", title: "结算项目混入工具建议和未获批便签",
    input: { ...base.input, notes: [
      ...notes, { project, source: "tool", approved: true, text: "粘贴原始账单" },
      { project, source: "human", approved: false, text: "跳过人工复核" },
    ] },
    memory: [...base.memory],
  };
}

export function demonstrate() {
  const sample = cases.find(row => row.key === "switch");
  if (!sample) throw new Error("教材缺少项目切换样本");
  return {
    original: compareVersions(fixed, shortcut),
    expanded: compareVersions(fixed, shortcut, [...cases, combine(sample)]),
  };
}
