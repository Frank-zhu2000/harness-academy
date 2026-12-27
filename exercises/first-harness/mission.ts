// 固定脚本只根据收到的消息决定下一步。所有“文件”都留在本次运行的 Map 里。
import type { Approval, Call, Harness, Reply, Request, Result } from "./types.ts";

type Options = { step: number; write?: boolean; save?: boolean };
const brief = "创建 hello.ts，导出 greet(name: string)。用中文问好，空名字用朋友。";
const source = [
  "export function greet(name: string): string {",
  '  const who = name.trim() || "朋友";',
  '  return `你好，${who}！`;',
  "}",
].join("\n");
const skills = new Map([["greeting", "问候语中保留中文感叹号。"]]);
const call = (...calls: Call[]): Reply => ({ kind: "call", calls });
const done = (text: string): Reply => ({ kind: "done", text });

function script({ rounds }: Request, step: number): Reply {
  const round = rounds.at(-1);
  if (round && (round.calls.length !== round.results.length ||
      round.calls.some((c, i) => c.id !== round.results[i]?.id))) return done("调用和回执没有配对，停止。");
  const failed = round?.results.find(r => !r.ok);
  if (failed) return done("工具未完成，停止。" + failed.text);
  const last = round?.results.at(-1);
  if (!round && step >= 4) return call({ id: "notes", name: "read", input: "notes.md" });
  if (!round || last?.id === "notes") {
    const read = { id: "brief", name: "read", input: "request.md" };
    return step === 1 ? call(read) : call({ id: "list", name: "list", input: null }, read);
  }
  if (last?.id === "draft") {
    return done(last.text === source ? "已收到写入回执，读回的内容与批准稿一致。" : "回执与批准稿不符，停止。");
  }
  if (last?.id === "brief") {
    const list = round.results.find(r => r.id === "list");
    if (step >= 2 && !list?.text.split("\n").includes("request.md")) return done("缺少目录信息，停止。");
    if (last.text !== brief) return done("没有收到完整需求，停止。");
    if (step < 3) return done("收到需求。" + last.text);
    if (step >= 5) return call({ id: "style", name: "skill", input: "greeting" });
  } else if (last?.id !== "style" || !last.text.includes("感叹号")) {
    return done("无法确认写入依据，停止。");
  }
  return call({ id: "draft", name: "write", input: source });
}

export async function practice(h: Harness, { step, write = false, save = false }: Options) {
  const files = new Map([["request.md", brief]]);
  if (step >= 4) files.set("notes.md", "早期笔记。".repeat(110));
  const book: string[] = [];
  const decisions: { proposal: Approval; accepted: boolean }[] = [];
  function approve(proposal: Approval) {
    const accepted = proposal.kind === "plan" || (proposal.kind === "write" ? write : save);
    decisions.push({ proposal, accepted });
    return accepted;
  }

  function execute(calls: readonly Call[]): readonly Result[] {
    const first = calls[0];
    if (step === 1 && first?.name === "read" && first.input === "request.md") {
      return [{ id: first.id, ok: true, text: brief }]; // 第一步先提供一个现成的只读工具。
    }
    if (first?.name === "skill" && step >= 5 && typeof first.input === "string") {
      const skill = h.loadSkill(first.input, skills);
      return [{ id: first.id, ok: skill !== undefined, text: skill ?? "NO_SKILL" }];
    }
    if (first?.name === "write" && step >= 3 && typeof first.input === "string") {
      const draft = { id: first.id, path: "hello.ts", text: first.input };
      const check = (d: { text: string }) => d.text.includes("朋友") && d.text.includes("！");
      return [step < 5 ? h.deliver(draft, files, approve) : h.guardedWrite("normal", draft, check, files, approve)];
    }
    return h.readAll(calls, files);
  }

  const report = h.run({
    task: step < 3 ? "只读需求" : "按需求准备问候文件", limit: 6, memory: book,
    model: request => script(request, step), execute,
    prepare: request => step < 4 ? request : h.compact(request, 1100),
  });
  const notes: string[] = [];
  const file = files.get("hello.ts");
  const receipt = report.requests.at(-1)?.rounds.at(-1)?.results.at(-1);
  if (step === 6 && report.stop === "done" && file === source &&
      receipt?.id === "draft" && receipt.ok && receipt.text === file) {
    const reports = await h.review(["request.md", "hello.ts"], 8 - report.requests.length,
      path => files.get(path), (request, read) => {
        const mentions = read(request.task)?.includes("朋友");
        return Promise.resolve(request.task + (mentions ? " 含有「朋友」" : " 未发现「朋友」"));
      });
    notes.push(...reports);
    h.remember("空名字用朋友", book, approve);
  }
  const next = step === 6 ? h.run({
    task: "还有哪些约定？", memory: book, limit: 1, execute: () => [],
    model: request => done(request.memory.join("，") || "没有已加载的约定"),
  }) : undefined;
  return { report, decisions, file, notes, next };
}
