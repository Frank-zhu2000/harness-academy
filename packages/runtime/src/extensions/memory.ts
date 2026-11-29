import { randomUUID } from "node:crypto";
import { lstat, open, realpath, rename, stat } from "node:fs/promises";
import path from "node:path";
import { MemoryEntriesSchema } from "@harness/contracts";
import type { ApprovalPort, RunScope, TraceRecorder } from "@harness/core";
import { approvalDigest, requestApproval } from "../policy/approval.js";
import { createRecorder } from "../trace/recorder.js";
import { ToolDeniedError, ToolInputError } from "../tools/registry.js";

export interface MemoryStore { load(): Promise<string[]>; save(entries: readonly string[], signal?: AbortSignal): Promise<void> }
interface MemoryContext { scope: RunScope; recorder: TraceRecorder }
function missing(error: unknown): boolean { return error instanceof Error && "code" in error && error.code === "ENOENT"; }
function validate(entries: unknown): string[] {
  const parsed = MemoryEntriesSchema.safeParse(entries);
  if (!parsed.success) throw new ToolInputError("MEMORY_LIMIT：记忆单条最多 300 字符，总量最多 2000 字符，不能为空");
  return parsed.data;
}

export function createMemoryStore(stateDir: string): MemoryStore {
  let pinned: string | undefined;
  async function directory(): Promise<string> {
    const actual = await realpath(stateDir);
    if (!(await stat(actual)).isDirectory() || (pinned !== undefined && pinned !== actual)) throw new Error("MEMORY_PATH：记忆目录已改变");
    pinned = actual;
    return actual;
  }
  async function load(): Promise<string[]> {
    const filename = path.join(await directory(), "memory.json");
    try {
      const info = await lstat(filename);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 32 * 1024) throw new Error("MEMORY_INVALID：记忆文件类型或大小无效，原文件保留");
      const file = await open(filename, "r");
      try {
        const buffer = Buffer.alloc(32 * 1024 + 1);
        const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
        if (bytesRead > 32 * 1024) throw new Error("MEMORY_INVALID");
        const input: unknown = JSON.parse(buffer.subarray(0, bytesRead).toString("utf8"));
        return validate(input);
      } finally { await file.close(); }
    } catch (error) {
      if (missing(error)) return [];
      throw new Error("MEMORY_INVALID：记忆文件损坏或不可用，未覆盖原文件", { cause: error });
    }
  }
  return { load,
    async save(entries, signal) {
      const next = validate(entries);
      await load();
      if (signal?.aborted) throw new Error("CANCELLED");
      const root = await directory();
      const temporary = path.join(root, `.memory-${randomUUID()}.tmp`);
      const file = await open(temporary, "wx", 0o600);
      try { await file.writeFile(`${JSON.stringify(next, null, 2)}\n`, "utf8"); await file.sync(); }
      finally { await file.close(); }
      if (signal?.aborted) throw new Error("CANCELLED");
      if (await directory() !== root) throw new Error("MEMORY_PATH：记忆目录已改变");
      // @anchor memory-save：先写新临时文件，再原子替换专用记忆文件
      await rename(temporary, path.join(root, "memory.json"));
    },
  };
}

export async function proposeMemory(text: string, store: MemoryStore, approval: ApprovalPort, signal: AbortSignal, context?: MemoryContext): Promise<"accepted" | "rejected"> {
  const scope: RunScope = context?.scope ?? { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 0 } };
  if (scope.depth !== 0 || scope.mode !== "normal") throw new ToolDeniedError("READONLY：只读、计划模式和子任务不能保存记忆");
  if (signal.aborted) return "rejected";
  const existing = await store.load();
  if (signal.aborted) return "rejected";
  validate([text]);
  if (existing.includes(text)) return "accepted";
  const next = validate([...existing, text]);
  const recorder = context?.recorder ?? createRecorder();
  const proposalId = `memory-${randomUUID()}`;
  const call = { id: proposalId, name: "remember", arguments: { text, entries: existing } };
  const digest = approvalDigest(call, scope, "private-memory-store");
  const eventContext = { agentId: scope.agentId, parentAgentId: scope.parentAgentId, anchorId: "memory-propose" };
  // @anchor memory-propose：展示记忆原文，批准前不落盘、不回写当前上下文
  recorder.emit("memory.updated", { proposalId, status: "proposed", text }, eventContext);
  const decision = await requestApproval({ callId: proposalId, kind: "memory", digest, summary: `跨会话记忆原文：\n${text}\n\n仅在本次确认后保存；从下一次运行开始加载，不修改当前请求快照。` }, { approval, scope, recorder, signal });
  try {
    if (decision.decision !== "allow" || signal.aborted || approvalDigest(call, scope, "private-memory-store") !== digest
      || JSON.stringify(await store.load()) !== JSON.stringify(existing)) {
      recorder.emit("memory.updated", { proposalId, status: "rejected", text }, eventContext);
      return "rejected";
    }
    await store.save(next, signal);
  }
  catch (error) {
    recorder.emit("memory.updated", { proposalId, status: "rejected", text }, eventContext);
    if (signal.aborted) return "rejected";
    throw error;
  }
  recorder.emit("memory.updated", { proposalId, status: "accepted", text }, eventContext);
  return "accepted";
}
