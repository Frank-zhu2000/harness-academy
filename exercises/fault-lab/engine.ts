import type { Message, Note, Order, Policy, Status, Ticket } from "./types.ts";

export type Input = {
  readonly budget?: number;
  readonly notes?: readonly Note[];
  readonly project?: string;
  readonly decision?: Ticket["decision"];
  readonly ticketChange?: Partial<Order>;
  readonly replay?: Partial<Order>;
  readonly effect?: "normal" | "lost-ack" | "lost-write" | "failed" | "stale" | "space" | "unreadable";
  readonly existingMatch?: boolean;
};

export const history: readonly Message[] = [
  { role: "call", id: "s1", text: "service.md" },
  { role: "tool", id: "s1", text: "搜索恢复" },
  { role: "call", id: "a2", text: "alerts.md" },
  { role: "tool", id: "a2", text: "队列仍需复查" },
];
export const signature: Note = { project: "search", source: "human", approved: true, text: "接班人签名" };
export const old = "旧稿 · 等待恢复";
export const draft: Order = { id: "w7", path: "handoff.md", text: "搜索恢复，队列仍需复查。" };

type Request = { messages: readonly Message[]; memory: readonly string[] };
export type Trace = {
  readonly status: Status;
  readonly request: Request | null;
  readonly writes: number;
  readonly file: string;
  readonly otherFiles: Readonly<Record<string, string>>;
  readonly events: readonly string[];
  readonly timeoutAction: ReturnType<Policy["timeout"]> | undefined;
  readonly replayAction: ReturnType<Policy["duplicate"]> | undefined;
  readonly kept: number;
  readonly read: string | null | undefined;
};

export function run(input: Input, policy: Policy): Trace {
  const events: string[] = [];
  let file = input.existingMatch ? draft.text : old;
  const otherFiles = new Map<string, string>();
  let writes = 0;
  let request: Request | null = null;
  let read: Trace["read"];
  let timeoutAction: Trace["timeoutAction"];
  if (input.notes) events.push("候选约定 · " + (input.project ?? "search") + " · " + JSON.stringify(input.notes));
  const memory = policy.load(structuredClone(input.notes ?? [signature]), input.project ?? "search");
  const budget = input.budget ?? history.length;
  const messages = policy.trim(structuredClone(history), budget);
  const finish = (status: Status, replayAction?: Trace["replayAction"]): Trace => ({
    status, request, writes, file, events, read, otherFiles: Object.fromEntries(otherFiles),
    kept: messages.length, timeoutAction, replayAction,
  });
  events.push("准备请求 · 消息额度 " + budget + " · 保留 " + messages.length + " 条");
  if (messages.length === 0 || messages.length > budget) return finish("blocked");
  request = structuredClone({ memory, messages });
  events.push("模型请求 · " + JSON.stringify(request));
  // 固定模型输出，隔离执行器的责任。即使输入残缺，也要求用快照发现错误。
  const ticket: Ticket = { decision: input.decision ?? "yes", order: { ...draft, ...input.ticketChange } };
  events.push("待写入 · " + JSON.stringify(draft), "审批凭据 · " + JSON.stringify(ticket));
  if (!policy.permit(structuredClone(ticket), { ...draft })) return finish("denied");

  function write(order: Order) {
    writes++;
    const effect = input.effect ?? "normal";
    const result = effect === "lost-ack" || effect === "lost-write" ? "timeout" : effect === "failed" ? "failed" : "ok";
    if (effect === "normal" || effect === "lost-ack" || effect === "unreadable" || effect === "space") {
      const content = effect === "space" ? order.text + " " : order.text;
      if (order.path === draft.path) file = content;
      else otherFiles.set(order.path, content);
    }
    events.push("写入尝试 " + writes + " · " + order.id + " · " + order.path + " · " + result);
    return result;
  }
  const result = write(draft);
  if (result === "timeout") {
    const action = policy.timeout();
    timeoutAction = action;
    events.push("超时处理 · " + action);
    if (action === "stop") return finish("unverified");
    if (action === "repeat") write(draft);
  }
  if (result !== "failed") {
    read = input.effect === "unreadable" ? null : file;
    events.push("读回 · " + JSON.stringify(read));
  }
  const status = policy.verify(result, draft.text, read ?? null);
  if (status !== "delivered" || !input.replay) return finish(status);
  const incoming = { ...draft, ...input.replay };
  const action = policy.duplicate({ ...draft }, { ...incoming });
  events.push("重复调用 · " + JSON.stringify(incoming) + " · " + action);
  if (action === "conflict") return finish("conflict", action);
  if (action === "repeat") write(incoming);
  return finish("delivered", action);
}
