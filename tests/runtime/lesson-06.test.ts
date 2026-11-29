import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { checkMarkdownLinks, createLesson06Model, createMemoryStore, createRuntime, LESSON06_INPUT, REPO_REVIEW_FILES, REPO_REVIEW_FIXED, REPO_REVIEW_INPUT } from "@harness/runtime";

async function fixture() {
  const root = await mkdtemp(path.resolve(".verification/lesson-06-test-"));
  const workspace = path.join(root, "workspace"); const stateDir = path.join(root, "state");
  await mkdir(path.join(workspace, "docs"), { recursive: true }); await mkdir(stateDir);
  for (const [file, text] of Object.entries(REPO_REVIEW_FILES)) await writeFile(path.join(workspace, file), text);
  return { workspace, stateDir };
}

it("第六课短演示只读调查两个子任务，记忆独立确认，文件不变", async () => {
  const dirs = await fixture(); const approvals: string[] = [];
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: createLesson06Model(), approval: { decide: request => { approvals.push(request.kind); return Promise.resolve({ decision: "allow", reason: "明确的测试确认" }); } } });
  expect((await runtime.run(LESSON06_INPUT, "normal")).status).toBe("completed");
  expect(approvals).toEqual(["memory"]);
  expect(await createMemoryStore(dirs.stateDir).load()).toHaveLength(1);
  for (const [file, text] of Object.entries(REPO_REVIEW_FILES)) expect(await readFile(path.join(dirs.workspace, file), "utf8")).toBe(text);
  expect(runtime.recording().events.filter(event => event.type === "agent.finished")).toHaveLength(2);
});

it("repo-review 在本课自己闭环：调查、计划、两次写入、链接检查和记忆", async () => {
  const dirs = await fixture(); const approvals: string[] = [];
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: createLesson06Model(), approval: { decide: request => { approvals.push(request.kind); return Promise.resolve({ decision: "allow", reason: "明确的测试确认" }); } } });
  expect((await runtime.run(REPO_REVIEW_INPUT, "plan")).status).toBe("completed");
  expect(approvals).toEqual(["plan", "tool", "tool", "memory"]);
  for (const [file, text] of Object.entries(REPO_REVIEW_FIXED)) expect(await readFile(path.join(dirs.workspace, file), "utf8")).toBe(text);
  expect((await checkMarkdownLinks(dirs.workspace, ["README.md", "docs/guide.md"])).every(link => link.exists)).toBe(true);
});

it("repo-review 拒绝写入时不修改样本、不提出记忆，不冒充完成", async () => {
  const dirs = await fixture();
  const runtime = createRuntime({ ...dirs, lessonId: "lesson-06", model: createLesson06Model(), approval: { decide: request => Promise.resolve({ decision: request.kind === "plan" ? "allow" : "deny", reason: "保留原文件" }) } });
  expect((await runtime.run(REPO_REVIEW_INPUT, "plan")).status).toBe("failed");
  for (const [file, text] of Object.entries(REPO_REVIEW_FILES)) expect(await readFile(path.join(dirs.workspace, file), "utf8")).toBe(text);
  expect(runtime.recording().events.some(event => event.type === "memory.updated")).toBe(false);
  await expect(access(path.join(dirs.stateDir, "memory.json"))).rejects.toThrow();
});
