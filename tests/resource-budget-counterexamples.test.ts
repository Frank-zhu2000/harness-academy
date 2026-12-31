import { describe, expect, it } from "vitest";
import { check } from "../exercises/resource-budget/checks.ts";
import { policy } from "../exercises/resource-budget/reference.ts";
import type { Policy } from "../exercises/resource-budget/types.ts";

describe("读者自检能识别看似正确的修法", () => {
  const broken: Record<string, Partial<Policy>> = {
    "输出也只按一点扣": { reserve: r => ({ tokens: r.input + r.maxOutput, credits: r.input + r.maxOutput }) },
    "将摘要请求排除在次数限制外": { refuse: (l, b, t, a, n) => a.kind === "model" && a.purpose === "summary" ? null : policy.refuse(l, b, t, a, n) },
    "工具失败后可以忽略次数上限": { refuse: (l, b, t, a, n) => policy.refuse(l, { ...b, tools: 0 }, t, a, n) },
    "工具额度耗尽时也禁止请求模型": { refuse: (l, b, t, a, n) => b.tools >= l.tools ? "TOOL_LIMIT" : policy.refuse(l, b, t, a, n) },
    "时间只用大于号判断": { refuse: (l, b, t, a, n) => policy.refuse({ ...l, deadlineMs: l.deadlineMs + 1 }, b, t, a, n) },
    "还没收到账单就当作没花": { refuse: (l, b, t, a, n) => policy.refuse(l, { ...b, held: { credits: 0, tokens: 0 } }, t, a, n) },
    "没扣已结算的点数": { refuse: (l, b, t, a, n) => policy.refuse(l, { ...b, paid: { ...b.paid, credits: 0 } }, t, a, n) },
    "恰好够却拦住": { refuse: (l, b, t, a, n) => policy.refuse({ ...l, credits: l.credits - 1 }, b, t, a, n) },
    "把估算直接记成支出": { settle: (r, u) => policy.settle(r, { ...u, source: "reported" }) },
    "把零用量按未知处理": { settle: (r, u) => !u.output || !u.input ? { kind: "unknown" } : policy.settle(r, u) },
    "点数相等时误判成超额": { settle: (r, u) => u.output === r.maxOutput ? { kind: "unknown" } : policy.settle(r, u) },
    "只看合计没有检查各项": { settle: (r, u) => u.input !== null && u.output !== null && u.input + u.output <= r.input + r.maxOutput ? policy.settle({ ...r, input: 99, maxOutput: 99 }, u) : policy.settle(r, u) },
    "超过预留便截掉多用的 token": { settle: (r, u) => policy.settle(r, { ...u, output: u.output === null ? null : Math.min(u.output, r.maxOutput) }) },
  };
  it.each(Object.keys(broken))("%s", name => {
    const results = check({ ...policy, ...broken[name] });
    expect(results.some(row => !row.pass)).toBe(true);
  });
});
