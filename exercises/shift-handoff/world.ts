import type { Approval, Call, Desk, Draft, Reply, Request, Runner, Status } from "./types.ts";

// 一个完全离线的工作台。换数据做实验时无需改动读者的程序。
export interface Scenario {
  budget?: number;
  service?: string | null;
  alerts?: string | null;
  route?: "split" | "reverse" | "outside" | "wrong-target";
  decline?: Approval["kind"];
  effect?: "reject" | "stale" | "extra-space";
  memory?: readonly string[];
  rule?: string | null;
}
export type Event =
  | { kind: "approve"; proposal: Approval; allowed: boolean }
  | { kind: "load"; memory: readonly string[] }
  | { kind: "ask"; input: Request; reply: Reply }
  | { kind: "read"; path: string; text: string | null }
  | { kind: "write"; draft: Draft; ok: boolean }
  | { kind: "remember"; text: string };
export interface RecordBook {
  status: Status;
  events: Event[];
  memory: string[];
  file: string;
}

export const previous = "旧稿 · 继续观察昨晚的队列。";
export const plan = "汇总 service.md 和 alerts.md，核对 handoff.md 后再交班。";
export const convention = "交接单末尾注明接班人";
const service: Call = { id: "s8", path: "service.md" };
const alerts: Call = { id: "a3", path: "alerts.md" };

// 模型只读送进请求的回执。工作区的文件表不在这个函数的作用域里。
function scripted(route: Scenario["route"], rule: string | null = convention) {
  const batches: Call[][] = [[service, alerts]];
  if (route === "reverse") batches[0] = [{ ...alerts, id: "n2" }, { ...service, id: "n9" }];
  if (route === "outside") batches[0] = [service, { id: "x4", path: "private.md" }];
  if (route === "split") batches.splice(0, 1, [service], [alerts]);
  const notes = new Map<string, string>();
  let turn = 0;
  return (input: Request): Reply => {
    const last = batches[turn - 1] ?? [];
    for (const call of last) {
      const receipt = input.receipts.find(item => item.id === call.id);
      if (receipt?.text == null) return { kind: "missing" };
      notes.set(call.path, receipt.text);
    }
    const calls = batches[turn++];
    if (calls) return { kind: "read", calls: structuredClone(calls) };
    const entries = ["# 值班交接", "服务 · " + notes.get(service.path), "告警 · " + notes.get(alerts.path)];
    if (input.memory.includes(convention)) entries.push("接班人 · 林青");
    const path = route === "wrong-target" ? "service.md" : "handoff.md";
    return { kind: "draft", draft: { path, text: entries.join("\n") }, rule };
  };
}

export function observe(run: Runner, scenario: Scenario): RecordBook {
  const memory = [...(scenario.memory ?? [])];
  const events: Event[] = [];
  const notes = new Map<string, string | null>([
    [service.path, scenario.service === undefined ? "16:40 索引重建完成，搜索已恢复。" : scenario.service],
    [alerts.path, scenario.alerts === undefined ? "17:10 复查积压，超过 20 条通知值班人。" : scenario.alerts],
  ]);
  const model = scripted(scenario.route, scenario.rule);
  let file = previous;
  let requests = 0;
  function record(event: Event) {
    if (events.length >= 60) throw new Error("操作过多。检查每个分支是否能前进或退出。");
    events.push(structuredClone(event));
  }
  const desk: Desk = {
    plan,
    budget: scenario.budget ?? 4,
    approve(proposal) {
      const allowed = proposal.kind !== scenario.decline;
      record({ kind: "approve", proposal, allowed });
      return allowed;
    },
    load() {
      record({ kind: "load", memory });
      return [...memory];
    },
    ask(input) {
      if (++requests > desk.budget) throw new Error("请求超出预算。发出下一次请求前先核对剩余额度。");
      const reply = model(input);
      record({ kind: "ask", input, reply });
      return reply;
    },
    read(path) {
      const text = path === "handoff.md" ? file : (notes.get(path) ?? null);
      record({ kind: "read", path, text });
      return text;
    },
    write(draft) {
      const ok = draft.path === "handoff.md" && scenario.effect !== "reject";
      if (ok && scenario.effect !== "stale") file = draft.text + (scenario.effect === "extra-space" ? " " : "");
      record({ kind: "write", draft, ok });
      return ok;
    },
    remember(text) {
      record({ kind: "remember", text });
      memory.push(text);
    },
  };
  const status = run(Object.freeze(desk));
  return { status, events, file, memory };
}
