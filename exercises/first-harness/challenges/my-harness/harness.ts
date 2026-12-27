import type {
  Approve, Before, Call, Draft, Loop, Mode, Read, Report, Request, Result, Reviewer, Round,
} from "./types.ts";

// 01 追加的是完整的一轮。请求只看到当时已完成的轮次。
export function run({ task, model, execute, limit, memory = [], prepare = request => request }: Loop): Report {
  const requests: Request[] = [];
  const rounds: Round[] = [];
  const initialMemory = [...memory];
  while (requests.length < limit) {
    const request = prepare({ task, memory: initialMemory, rounds: [...rounds] });
    if (!request) return { stop: "context-limit", text: "", requests, rounds };
    requests.push(request);
    const reply = model(request);
    if (reply.kind === "done") return { stop: "done", text: reply.text, requests, rounds };
    rounds.push({ calls: reply.calls, results: execute(reply.calls) });
  }
  return { stop: "limit", text: "", requests, rounds };
}

// 02 无论成功还是失败，都把结果交回提出调用的那个编号。
export function readAll(calls: readonly Call[], files: ReadonlyMap<string, string>): Result[] {
  return calls.map(({ id, name, input }) => {
    const invalid = { id, ok: false, text: "INVALID_INPUT" };
    if (name === "list") {
      if (input !== null) return invalid;
      return { id, ok: true, text: [...files.keys()].sort().join("\n") };
    }
    if (name !== "read") return { id, ok: false, text: "UNKNOWN_TOOL" };
    if (typeof input !== "string" || !input.trim()) return invalid;
    const text = files.get(input);
    if (text === undefined) return { id, ok: false, text: "NOT_FOUND" };
    return { id, ok: true, text };
  });
}

// 03 审批只针对本次提案。再读一次才能比对交付内容。
export function deliver(draft: Draft, files: Map<string, string>, approve: Approve): Result {
  const { id, path, text } = draft;
  if (path !== "hello.ts") return { id, ok: false, text: "BLOCKED" };
  if (!approve({ kind: "plan", path })) return { id, ok: false, text: "DENIED" };

  // 故障起点。只拿到计划批准，就报告交付成功，文件却没有变。
  void files;
  return { id, ok: true, text };
}

// 04 在副本上整轮裁剪。记录留在 run，模型只收到放得下的部分。
export function compact(request: Request, maxChars: number): Request | undefined {
  const rounds = [...request.rounds];
  const next = { ...request, rounds };
  while (JSON.stringify(next).length > maxChars) {
    if (rounds.length <= 2) return undefined;
    rounds.shift();
  }
  return next;
}

// 05 技能提供资料。钩子通过后仍要检查目标和执行两次审批。
export function loadSkill(name: string, skills: ReadonlyMap<string, string>): string | undefined {
  return skills.get(name);
}

export function guardedWrite(mode: Mode, draft: Draft, before: Before, files: Map<string, string>, approve: Approve): Result {
  if (mode !== "normal" || draft.path !== "hello.ts" || !before({ ...draft })) {
    return { id: draft.id, ok: false, text: "BLOCKED" };
  }
  return deliver(draft, files, approve);
}

// 06 两位助手只得到各自的问题和一个读函数。Promise.all 按输入顺序收集结果。
export function review(tasks: readonly [string, string], remaining: number, read: Read, worker: Reviewer): Promise<string[]> {
  if (remaining < tasks.length) return Promise.resolve([]);
  const jobs = tasks.map(task => worker({ task, memory: [], rounds: [] }, read));
  return Promise.all(jobs);
}

export function remember(text: string, book: string[], approve: Approve): boolean {
  if (!text.trim() || text.length > 300) return false;
  const used = book.reduce((sum, entry) => sum + entry.length, 0);
  if (used + text.length > 2000 || !approve({ kind: "memory", text })) return false;
  book.push(text);
  return true;
}

export function startSession(
  loop: Omit<Loop, "memory">, books: ReadonlyMap<string, readonly string[]>, project: string, maxChars: number,
): Report {
  // 故障起点。已经批准的约定还留在记忆本里，新的请求里却没有它。
  void books;
  void project;
  void maxChars;
  return run(loop);
}
