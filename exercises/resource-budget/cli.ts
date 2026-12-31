import { check } from "./checks.ts";
import { scenarios } from "./scenarios.ts";
import { simulate } from "./simulator.ts";
import type { Amount, Limits, Policy, Row, Scenario } from "./types.ts";

type Write = (line: string) => void;
const text = (v: Amount) => v.tokens + " token / " + v.credits + " 点";
const examples = new Map<string, Scenario>(Object.entries(scenarios));

function explain(row: Row, limits: Limits) {
  const { paid, held } = row.ledger;
  switch (row.kind) {
    case "reserved": {
      const task = row.request.purpose === "summary" ? "摘要" : "请求";
      return task + "输入 " + row.request.input + "，最多输出 " + row.request.maxOutput + "，预留 " + text(row.quote);
    }
    case "tool": return "模拟工具 " + row.name + (row.result === "ok" ? " 成功" : " 失败，已计一次");
    case "receipt": {
      const { settlement, usage } = row;
      const inputs = "回执 " + usage.source + " · 输入" + (usage.input ?? "未知") + "，输出" + (usage.output ?? "未知");
      if (settlement.kind === "unknown") return inputs + "，用量不完整或不可靠，保留原预留";
      return inputs + (settlement.kind === "overrun" ? "，超出预留，仍入账 " : "，入账 ") + text(settlement.actual);
    }
    case "refused": {
      const deny = "未启动 · " + row.reason + " · ";
      switch (row.reason) {
        case "DEADLINE": return deny + "启动截止 " + limits.deadlineMs + " ms";
        case "TOOL_LIMIT": return deny + "已尝试 " + row.ledger.tools + " 次工具，达到上限";
        case "REQUEST_LIMIT": return deny + "共享的 " + limits.requests + " 次请求已经用完";
        case "CREDIT_LIMIT":
        case "TOKEN_LIMIT": {
          const key = row.reason === "CREDIT_LIMIT" ? "credits" : "tokens";
          const total = paid[key] + held[key] + row.quote[key];
          return deny + "已结算 + 在途 + 本次 = " + paid[key] + " + " + held[key] + " + " + row.quote[key]
            + " = " + total + "，上限 " + limits[key] + "，还差 " + (total - limits[key]) + (key === "credits" ? " 点" : " token");
        }
      }
    }
  }
}

function report(name: string, scenario: Scenario, policy: Policy, write: Write) {
  const { limits } = scenario;
  const result = simulate(scenario, policy);
  write("离线模拟 · " + name + " · 教学点数不代表真实账单。没有模型请求或文件操作。");
  write("上限 · " + limits.requests + " 次请求 · " + limits.tools + " 次工具 · " + text(limits) + " · 启动截止 " + limits.deadlineMs + " ms");
  write("以下是当前 policy.ts 的判断，运行 node budget.ts check 核验。");
  for (const row of result.rows) {
    write(row.atMs + " ms · " + row.actor + " " + row.id + " · " + explain(row, limits));
    write("  已结算 " + text(row.ledger.paid) + " · 预留 " + text(row.ledger.held));
  }
  const { stop, ledger } = result;
  write(stop ? "首次停止 · " + stop.atMs + " ms · " + stop.id + " · " + stop.reason + "，不再启动新动作，已发出的请求仍收回执。" : "排程完成");
  write("最终 · " + ledger.requests + " 次请求 · " + ledger.tools + " 次工具 · 已结算 " + text(ledger.paid) + " · 预留 " + text(ledger.held));
}

function grade(policy: Policy, write: Write) {
  const results = check(policy);
  for (const group of ["reserve", "refuse", "settle", "run"]) {
    const rows = results.filter(row => row.area === group);
    const first = rows.find(row => !row.pass);
    write(group + " · " + rows.filter(row => row.pass).length + " / " + rows.length);
    if (first) {
      write("  先修 · " + first.title);
      write("  预期 " + JSON.stringify(first.expected) + "，得到 " + JSON.stringify(first.actual));
      write("  " + first.hint);
    }
  }
  const count = results.filter(row => row.pass).length;
  write("通过 " + count + " / " + results.length + " 项");
  return count === results.length ? 0 : 1;
}

export function run(args: string[], policy: Policy, write: Write) {
  const [command, name, raw] = args;
  try {
    if (command === "check" && args.length === 1) return grade(policy, write);
    if (command === "run" && name && args.length <= 3) {
      const scenario = examples.get(name);
      if (scenario && (raw === undefined || (/^(0|[1-9][0-9]{0,9})$/u.test(raw) && Number(raw) <= 1_000_000_000))) {
        const credits = raw === undefined ? scenario.limits.credits : Number(raw);
        report(name, { ...scenario, limits: { ...scenario.limits, credits } }, policy, write);
        return 0;
      }
    }
  } catch (error) {
    write("策略执行失败 · " + (error instanceof Error ? error.message : "请检查 policy.ts"));
    return 1;
  }
  const help = !args.length || (command === "help" && args.length === 1);
  if (!help) write("参数有误。点数为 0 到 1000000000 的十进制整数。");
  write("用法 · node budget.ts run 案例 [点数上限] 或 node budget.ts check");
  write("案例 · " + [...examples.keys()].join("、"));
  return help ? 0 : 2;
}
