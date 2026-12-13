import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { RawRecordingSchema } from "@harness/contracts";
import type { PublicTrace } from "@harness/contracts";
import {
  captureCase, checkMarkdownLinks, createLesson06Model, createMemoryStore, exportRecordingCandidate,
  REPO_REVIEW_FILES, REPO_REVIEW_FIXED, REPO_REVIEW_MEMORY,
} from "@harness/runtime";
import { collectSourceAnchors } from "../../scripts/export-course.js";

const documents = ["README.md", "docs/guide.md"];
const privateReason = "review-test-private-reason";

async function captureReview(deny: "none" | "main-write-readme" | "main-write-guide" | "memory") {
  const privateDir = await mkdtemp(path.join(tmpdir(), "academy-review-"));
  const paths = ["packages/core/src/loop.ts", "packages/runtime/src/models/lesson-06.ts",
    "packages/runtime/src/extensions/delegate.ts", "packages/runtime/src/extensions/memory.ts",
    "packages/runtime/src/extensions/planning.ts", "packages/runtime/src/extensions/skills.ts",
    "packages/runtime/src/policy/approval.ts", "packages/runtime/src/policy/executor.ts",
    "packages/runtime/src/tools/links.ts", "content/skills/document-review.md"];
  const files = await Promise.all(paths.map(async file => ({ path: file, text: await readFile(file, "utf8") })));
  const run = await captureCase("repo-review", {
    mode: "scripted", privateDir, model: createLesson06Model(), signal: new AbortController().signal,
    codeRef: { kind: "draft", files: files.map(file => ({
      path: file.path, sha256: createHash("sha256").update(file.text).digest("hex"),
    })) },
    approval: { decide: request => Promise.resolve({
      decision: request.kind === deny || request.callId === deny ? "deny" : "allow", reason: privateReason,
    }) },
  });
  const rawText = await readFile(run.rawPath, "utf8");
  const input: unknown = JSON.parse(rawText);
  const raw = RawRecordingSchema.parse(input);
  expect(raw).toMatchObject({ caseId: "repo-review", lessonId: "lesson-06", capture: { mode: "scripted" } });
  expect(rawText).toContain(privateReason);
  const trace = await exportRecordingCandidate(run.rawPath, {
    workspace: run.workspace, sensitiveValues: [privateReason],
    metadata: { ...run.receipt, id: "review-" + deny, title: "文档修订", anchors: collectSourceAnchors(files) },
  });
  expect(trace.source.kind).toBe("draft");
  expect(trace.capture).toEqual({ ...raw.capture, sanitized: true });
  expect(trace.events.map(e => e.id)).toEqual(raw.recording.events.map(e => e.id));
  expect(trace.events.at(-1)?.payload).toEqual(raw.result);
  expect(JSON.stringify(trace)).not.toContain(privateReason);
  const main = trace.events.filter(event => event.agentId === "main");
  const calls = main.filter(event => event.type === "tool.requested").map(event => event.payload.call);
  const writes = calls.filter(call => call.name === "write_file").map(call => call.arguments.path);
  const decisions = main.filter(event => event.type === "approval.resolved").map(event => event.payload.decision);
  const memory = main.filter(event => event.type === "memory.updated").map(event => event.payload.status);
  const text = await Promise.all(documents.map(file => readFile(path.join(run.workspace, file), "utf8")));
  return { ...run, trace, main, writes, decisions, memory, text: text.map(value => value.replaceAll("\r\n", "\n")) };
}

async function checkInvestigation(trace: PublicTrace) {
  const children = trace.events.filter(e => e.type === "agent.started").map(e => e.payload.childId);
  expect(children.sort()).toEqual(["main-guide", "main-readme"]);
  for (const id of children) {
    const events = trace.events.filter(e => e.agentId === id);
    expect(events.every(e => e.parentAgentId === "main")).toBe(true);
    expect(events[0]).toMatchObject({ type: "run.started", payload: { mode: "readonly" } });
    expect(events.at(-1)).toMatchObject({ type: "run.finished", payload: { status: "completed" } });
    expect(events.filter(e => e.type === "tool.requested").map(e => e.payload.call.name)).toEqual(["read_file", "check_links"]);
    const file = id === "main-guide" ? "docs/guide.md" : "README.md";
    const target = id === "main-guide" ? "../OVERVIEW.md" : "docs/start.md";
    const results = events.filter(e => e.type === "tool.finished");
    expect(results[0]?.payload.content.replaceAll("\r\n", "\n")).toBe(REPO_REVIEW_FILES[file]);
    expect(results[1]?.payload.content).toBe(JSON.stringify([{ file, target, exists: false }]));
    for (const event of events) {
      if (event.type !== "model.requested") continue;
      const snapshot = trace.snapshots.find(item => item.id === event.payload.snapshotId);
      expect(snapshot?.tools.map(tool => tool.name).sort()).toEqual(["check_links", "list_dir", "read_file"]);
      expect(snapshot?.messages[0]?.id).toBe(id + "-system");
    }
  }
  const loaded = trace.events.find(e => e.type === "skill.loaded");
  if (!loaded) throw new Error("缺少真实的技能载入事件");
  expect(loaded.agentId).toBe("main");
  expect(loaded.payload.name).toBe("document-review");
  expect(trace.events.filter(e => e.type === "agent.finished" && e.seq < loaded.seq)).toHaveLength(2);
  const next = trace.events.find(e => e.type === "model.requested" && e.seq > loaded.seq);
  if (next?.type !== "model.requested") throw new Error("缺少加载技能后的请求");
  const snapshot = trace.snapshots.find(item => item.id === next.payload.snapshotId);
  const skill = await readFile("content/skills/document-review.md", "utf8");
  expect(snapshot?.messages.filter(m => m.source === "skill")).toEqual([
    { id: loaded.payload.messageId, role: "user", source: "skill", content: skill },
  ]);
  for (const event of trace.events) {
    if (event.type !== "model.requested" || event.seq >= loaded.seq) continue;
    const seen = trace.snapshots.find(item => item.id === event.payload.snapshotId);
    expect(seen?.messages.some(message => message.source === "skill")).toBe(false);
  }
  const plan = trace.events.find(e => e.type === "plan.updated");
  expect(plan?.seq).toBeGreaterThan(next.seq);
}

it("两次只读调查后按需加载技能，逐次批准修复，实际检查链接并另行保存记忆", async () => {
  const run = await captureReview("none");
  await checkInvestigation(run.trace);
  expect(run.result.status).toBe("completed");
  expect(run.decisions).toEqual(["allow", "allow", "allow", "allow"]);
  expect(run.writes).toEqual(documents);
  expect(run.text).toEqual(documents.map(file => REPO_REVIEW_FIXED[file]));
  const links = await checkMarkdownLinks(run.workspace, documents);
  expect(links).toEqual([
    { file: "README.md", target: "docs/guide.md", exists: true },
    { file: "docs/guide.md", target: "../README.md", exists: true },
  ]);
  expect(run.main.find(e => e.type === "tool.finished" && e.payload.callId === "main-verify-links")?.payload)
    .toMatchObject({ content: JSON.stringify(links), isError: false });
  expect(run.memory).toEqual(["proposed", "accepted"]);
  expect(await createMemoryStore(run.stateDir).load()).toEqual([REPO_REVIEW_MEMORY]);
  expect(run.trace.snapshots.some(s => s.messages.some(m => m.source === "memory"))).toBe(false);
});

it("第一次写入被拒绝时保留两个错误链接，不重试、不写记忆", async () => {
  const run = await captureReview("main-write-readme");
  await checkInvestigation(run.trace);
  expect(run.result.status).toBe("failed");
  expect(run.decisions).toEqual(["allow", "deny"]);
  expect(run.writes).toEqual(["README.md"]);
  expect(run.main.find(e => e.type === "tool.finished" && e.payload.callId === "main-write-readme")?.payload)
    .toMatchObject({ denied: true, isError: true });
  expect(run.text).toEqual(documents.map(file => REPO_REVIEW_FILES[file]));
  expect(run.memory).toEqual([]);
  expect(await readdir(run.stateDir)).toEqual([]);
});

it("第二次写入被拒绝时仅保留已授权的首处修订，不声称整体成功", async () => {
  const run = await captureReview("main-write-guide");
  expect(run.result.status).toBe("failed");
  expect(run.decisions).toEqual(["allow", "allow", "deny"]);
  expect(run.writes).toEqual(documents);
  expect(run.text).toEqual([REPO_REVIEW_FIXED["README.md"], REPO_REVIEW_FILES["docs/guide.md"]]);
  expect(run.memory).toEqual([]);
  expect(await readdir(run.stateDir)).toEqual([]);
});

it("单独拒绝记忆时保留已经验证的文档修复，不创建记忆文件", async () => {
  const run = await captureReview("memory");
  expect(run.result.status).toBe("completed");
  expect(run.decisions).toEqual(["allow", "allow", "allow", "deny"]);
  expect(run.text).toEqual(documents.map(file => REPO_REVIEW_FIXED[file]));
  expect(run.memory).toEqual(["proposed", "rejected"]);
  expect(await readdir(run.stateDir)).toEqual([]);
});
