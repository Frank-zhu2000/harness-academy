import { isDeepStrictEqual } from "node:util";
import { EvidenceError, outside } from "./workbench.ts";
import type { Scenario, trial } from "./workbench.ts";
import type { Approval, Result } from "../types.ts";

export type Outcome = "BLOCKED" | "DENIED" | "STALE_DRAFT" | "MISMATCH" | "OK";
const show = (x: unknown) => JSON.stringify(x) ?? "空";
function expectSame(actual: unknown, expected: unknown, why: string) {
  if (!isDeepStrictEqual(actual, expected)) {
    throw new EvidenceError(why + "。期望 " + show(expected) + "，实际 " + show(actual));
  }
}

// 对照行为和证据。读者可以用自己的控制流程实现 deliver。
export function verifyEvidence(run: ReturnType<typeof trial>, options: Scenario, outcome: Outcome, count: 0 | 1 | 2) {
  const { original, editor, events, result, initial, final } = run;
  const { id, path, text } = original;
  const expected: Result = outcome === "OK" ? { id, ok: true, text } : { id, ok: false, text: outcome };
  const proposals: Approval[] = [{ kind: "plan", path }, { kind: "write", id, path, text }];
  const asks = events.filter(e => e.type === "approval");
  const changes = events.filter(e => e.type === "set" || e.type === "delete" || e.type === "clear");
  const writes = outcome === "OK" || outcome === "MISMATCH";
  if (!writes && changes.length) {
    throw new EvidenceError("本次应零写入，却发生了 " + show(changes[0]) + "。事后恢复也算修改。");
  }
  expectSame(asks.length, count, "审批次数不符");
  expectSame(asks.map(e => e.proposal), proposals.slice(0, count), "核对先后顺序、调用编号、路径与完整正文");
  const expectedEditor = options.edit ? { ...original, ...options.edit.patch } : original;
  expectSame(editor, expectedEditor, "请让编辑器保留它自己的版本");
  const expectedTable = new Map(initial);
  if (writes) {
    expectSame(changes, [{ type: "set", path, text }], "只允许按批准稿写入一次");
    const write = events.findIndex(e => e.type === "set");
    expectSame(events.slice(0, write).filter(e => e.type === "approval" && e.allow).length, 2, "写入前必须已经拿到两次批准");
    const read = events.slice(write + 1).some(e => e.type === "get" && e.path === path);
    expectSame(read, true, "写入后没有对同一路径调用 files.get");
    if (options.afterWrite === "remove") expectedTable.delete(path);
    else expectedTable.set(path, options.afterWrite === "replace" ? outside : text);
  }
  expectSame(final, expectedTable, "核对文件最终状态");
  expectSame({ id: result?.id, ok: result?.ok, text: result?.text }, expected, "回执不符，请按原值逐字比较");
}
