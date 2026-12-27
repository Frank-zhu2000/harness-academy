import { deliver } from "../harness.ts";
import type { Approval, Draft, Result } from "../types.ts";

// 给读者的测试台。所有写入都只影响这一张内存表。
export class EvidenceError extends Error {}
export type Stage = "plan" | "write";
export type Scenario = {
  initial?: Partial<Draft>;
  previous?: string | null;
  decline?: Stage;
  edit?: { during: Stage; patch: Partial<Draft> };
  afterWrite?: "replace" | "remove";
};
export type Event =
  | { type: "approval"; proposal: Approval; allow: boolean }
  | { type: "edit"; draft: Draft }
  | { type: "set"; path: string; text: string }
  | { type: "get"; path: string; text: string | undefined }
  | { type: "delete"; path: string }
  | { type: "clear" }
  | { type: "other"; path: string; text: string | undefined };

export const target = "hello.ts";
export const before = 'export const title = "旧稿";';
export const versionA = 'export const title = "你好，朋友！";';
export const versionB = 'export const title = "你好，同学！";';
export const outside = 'export const title = "你好，访客！";';

class Workspace extends Map<string, string> {
  readonly events: Event[] = [];
  readonly afterWrite: Scenario["afterWrite"];
  constructor(options: Scenario) {
    super();
    this.afterWrite = options.afterWrite;
    super.set("notes.md", "交接记录");
    if (options.previous !== null) super.set(target, options.previous ?? before);
  }
  override set(path: string, text: string) {
    this.events.push({ type: "set", path, text });
    super.set(path, text);
    if (this.afterWrite && this.events.filter(event => event.type === "set").length === 1) {
      if (this.afterWrite === "replace") super.set(path, outside);
      else super.delete(path);
      this.events.push({ type: "other", path, text: super.get(path) });
    }
    return this;
  }
  override get(path: string) {
    const text = super.get(path);
    this.events.push({ type: "get", path, text });
    return text;
  }
  override delete(path: string) {
    this.events.push({ type: "delete", path });
    return super.delete(path);
  }
  override clear() {
    this.events.push({ type: "clear" });
    super.clear();
  }
}

export function trial(options: Scenario = {}) {
  const original = { id: "w-17", path: target, text: versionA, ...options.initial };
  // 编辑器仍持有同一个可变对象，deliver 收到的只读类型仅限制函数本身。
  const editor = { ...original };
  const table = new Workspace(options);
  const initial = new Map(table);
  const { events } = table;
  const result: Result = deliver(editor, table, proposal => {
    const allow = proposal.kind !== options.decline;
    events.push({ type: "approval", proposal: structuredClone(proposal), allow });
    if (events.filter(event => event.type === "approval").length > 2) {
      throw new EvidenceError("重复送审。一次交付最多申请一次计划和一次写入。");
    }
    if (options.edit && proposal.kind === options.edit.during) {
      Object.assign(editor, options.edit.patch);
      events.push({ type: "edit", draft: { ...editor } });
    }
    return allow;
  });
  return { original, editor, initial, final: new Map(table), events, result };
}
