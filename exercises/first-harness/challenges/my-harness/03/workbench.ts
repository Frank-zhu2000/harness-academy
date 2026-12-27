import { readAll, remember, run, startSession } from "../harness.ts";
import type { Loop, Request, Report } from "../types.ts";
import { isDeepStrictEqual } from "node:util";

export class EvidenceError extends Error {}
export function same(actual: unknown, expected: unknown, reason: string) {
  if (!isDeepStrictEqual(actual, expected)) {
    throw new EvidenceError(reason + "。期望 " + JSON.stringify(expected) + "，实际 " + JSON.stringify(actual));
  }
}

export const modes = ["save", "deny", "other", "budget", "change", "blocked"];
const note = "空名字用朋友";
const later = "结尾加叹号";
const other = "先说早上好";
const task = "这里有哪些问候约定？";
const finish = (request: Request) => request.memory.join("，") || "没有收到约定";
const quiet: Omit<Loop, "memory"> = {
  task, limit: 1, model: request => ({ kind: "done", text: finish(request) }), execute: () => [],
};

// 除了检查报告，还在模型入口复制一份当时的请求。
export function scene(mode: string) {
  const first = mode === "budget" ? ["短句", "落款附上完整部门名"] : mode === "deny" ? ["保留标点"] : [];
  const book = [...first];
  const books = new Map([["hello", book], ["morning", [other]]]);
  const project = mode === "other" ? "morning" : "hello";
  const maxChars = mode === "budget" ? 8 : 40;
  const trace: string[] = [];
  const log = (label: string, value: unknown) => { trace.push(label + "　" + JSON.stringify(value)); };
  const previous = run({ ...quiet, memory: book });
  log("会话 A · 保存前的请求", previous.requests[0]?.memory);
  const saved = remember(note, book, () => mode !== "deny");
  log("会话 A · 保存到 hello", saved);
  log("保存后的 hello 记忆本", book);
  trace.push("会话 B · 项目 " + project + " · 记忆预算 " + maxChars);
  if (mode === "other") log("morning 记忆本", books.get("morning"));
  const prepared: string[][] = [], seen: Request[] = [];
  const report = startSession({
    task, limit: 2,
    prepare(request) {
      prepared.push([...request.memory]);
      log("准备请求时的记忆", request.memory);
      return mode === "blocked" ? undefined : request;
    },
    model(request) {
      seen.push(structuredClone(request));
      log("会话 B · 模型实际收到的请求 " + seen.length, request);
      if (mode === "change" && seen.length === 1) {
        remember(later, book, () => true);
        log("模型请求之后 · hello 新增", later);
        return { kind: "call", calls: [{ id: "r-7", name: "read", input: "request.md" }] };
      }
      return { kind: "done", text: finish(request) };
    },
    execute: calls => readAll(calls, new Map([["request.md", "更新问候语"]])),
  }, books, project, maxChars);
  log("会话 B · 模型请求次数", seen.length);
  log("会话 B · 停止原因", report.stop);
  let next: Report | undefined;
  const fresh: Request[] = [];
  if (mode === "change") {
    next = startSession({ ...quiet, model(request) {
      fresh.push(structuredClone(request));
      return { kind: "done", text: finish(request) };
    } }, books, project, maxChars);
    log("会话 C · 模型实际收到的请求 1", fresh[0]);
  }
  return { trace, saved, previous, first, books, report, prepared, seen, next, fresh };
}

export function verifyScene(mode: string, observed: ReturnType<typeof scene>) {
  const { first, previous, saved, books, report, seen, prepared, fresh, next } = observed;
  const expected = mode === "other" ? [other] : mode === "deny" ? ["保留标点"] : [note];
  const initial = mode === "deny" ? first : [...first, note];
  const final = mode === "change" ? [...initial, later] : initial;
  same(saved, mode !== "deny", "本次保存的审批结果不符");
  same(previous.requests[0]?.memory, first, "保存前发出的请求发生了变化");
  same([...books], [["hello", final], ["morning", [other]]], "记忆本或其他项目被改动");
  const attempts = mode === "change" ? 2 : 1;
  const sent = mode === "blocked" ? 0 : attempts;
  same(seen.length, sent, "请核对真正调用模型的次数");
  if (sent) same(seen[0]?.memory, expected, "请核对模型实际收到的第一份请求中的 memory");
  same(prepared, Array.from({ length: attempts }, () => expected), "请在 prepare 之前装入当前会话的记忆");
  same(report.requests, seen, "返回的请求记录与模型收到的不同");
  same(report.stop, sent ? "done" : "context-limit", "停止原因不符");
  same(report.text, sent ? expected.join("，") : "", "应返回实际模型给出的结果");
  if (mode === "change") {
    same(report.rounds, seen[1]?.rounds, "完成时应保留发生过的工具调用与回执");
    same(seen[1]?.memory, expected, "本会话中途保存的约定不应改写当前会话");
    same(seen[1]?.rounds[0]?.results[0], { id: "r-7", ok: true, text: "更新问候语" }, "第二次请求缺少工具回执");
    same(fresh.map(r => r.memory), [final], "会话 C 应能看到第二条新约定");
    same(next?.requests, fresh, "会话 C 的请求记录不一致");
  }
}
