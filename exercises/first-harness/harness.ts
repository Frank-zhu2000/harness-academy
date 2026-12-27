import type {
  Approve, Before, Call, Draft, Loop, Mode, Read, Report, Request, Result, Reviewer, Round,
} from "./types.ts";

// 01 这里故意只走一轮。把它改成真正的循环，并保留每次发给模型的请求。
export function run({ task, model, execute, limit, memory = [], prepare = request => request }: Loop): Report {
  const requests: Request[] = [];
  const rounds: Round[] = [];
  // 第一次先限制为一次请求。放开这个限制时仍要按已发次数检查 limit。
  while (requests.length < Math.min(1, limit)) {
    const request = prepare({ task, memory: [...memory], rounds: [] });
    if (!request) return { stop: "context-limit", text: "", requests, rounds };
    requests.push(request);
    const reply = model(request);
    if (reply.kind === "done") return { stop: "done", text: reply.text, requests, rounds };
    rounds.push({ calls: reply.calls, results: execute(reply.calls) });
  }
  return { stop: "limit", text: "", requests, rounds };
}

// 02 每个调用都要得到自己的结果。文件表是只读的。
export function readAll(calls: readonly Call[], files: ReadonlyMap<string, string>): Result[] {
  return calls.map(call => {
    const text = typeof call.input === "string" ? files.get(call.input) : undefined;
    return { id: call.id, ok: false, text: text ?? "TODO_02" };
  });
}

// 03 先确认计划，再确认这一个写入。只允许写入内存的 hello.ts。
export function deliver(draft: Draft, files: Map<string, string>, approve: Approve): Result {
  const { id, path } = draft;
  if (path !== "hello.ts") return { id, ok: false, text: "BLOCKED" };
  if (!approve({ kind: "plan", path })) return { id, ok: false, text: "DENIED" };
  // 到这里还没拿到写入许可。补上第二次审批、写入和读回。
  return { id, ok: false, text: files.get(path) ?? "TODO_03" };
}

// 04 只裁剪下一次请求。保留最近两轮，实在放不下时返回 undefined。
export function compact(request: Request, maxChars: number): Request | undefined {
  if (JSON.stringify(request).length <= maxChars) return request;
  return undefined;
}

// 05 技能是按需读取的文字。钩子只能收紧规则，允许后仍须走第 03 步。
export function loadSkill(name: string, skills: ReadonlyMap<string, string>): string | undefined {
  return skills.has(name) ? "TODO_05" : undefined;
}

export function guardedWrite(mode: Mode, draft: Draft, before: Before, files: Map<string, string>, approve: Approve): Result {
  // 先判断模式、文件名和钩子。拒绝时不应该弹出审批。
  const blocked = { id: draft.id, ok: false, text: "BLOCKED" };
  if (mode !== "normal" || !before(draft)) return blocked;
  // 暂时只允许确认计划。让 deliver 接手原来的审批规则。
  return deliver(draft, files, proposal => proposal.kind === "plan" && approve(proposal));
}

// 06 两位只读助手各有一份干净的请求。每人一次请求，共用剩余预算。
export async function review(tasks: readonly [string, string], remaining: number, read: Read, worker: Reviewer): Promise<string[]> {
  if (remaining < tasks.length) return [];
  const first = await worker({ task: tasks[0], rounds: [], memory: [] }, read);
  return [first];
}

// 记忆本单独保存。由下一个 run 复制，当前请求保持原样。
export function remember(text: string, book: string[], approve: Approve): boolean {
  if (!text.trim() || text.length > 300) return false;
  // 还要检查总长度，经过单独确认后才能写到 book。
  if (book.length > 0) return false; // 暂时只能保存第一条。
  if (!approve({ kind: "memory", text })) return false;
  book.push(text);
  return true;
}
