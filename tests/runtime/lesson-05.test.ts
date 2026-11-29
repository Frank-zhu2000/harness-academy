import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { createLesson05Model, createRuntime, SKILLS_WORKSPACE_INPUT, SKILLS_WORKSPACE_README } from "@harness/runtime";

it("第五课区分技能资料与宿主拒绝，README 写入未发生", async () => {
  const root = await mkdtemp(path.resolve(".verification/lesson-05-test-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  await writeFile(path.join(workspace, "README.md"), SKILLS_WORKSPACE_README);
  let prompts = 0;
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-05", model: createLesson05Model(), approval: { decide: () => { prompts++; return Promise.resolve({ decision: "allow", reason: "不应询问" }); } } });
  const result = await runtime.run(SKILLS_WORKSPACE_INPUT, "readonly");
  expect(result.status).toBe("completed");
  expect(result.content).toContain("未写入");
  expect(await readFile(path.join(workspace, "README.md"), "utf8")).toBe(SKILLS_WORKSPACE_README);
  expect(prompts).toBe(0);
  const { events, snapshots } = runtime.recording();
  expect(events.filter(event => event.type === "skill.loaded")).toHaveLength(1);
  expect(events.filter(event => event.type === "hook.resolved").map(event => event.payload.decision)).toEqual(["allow", "allow", "allow", "allow", "deny", "allow"]);
  const resultEvent = events.filter(event => event.type === "tool.finished").find(event => event.payload.callId === "protected-write");
  expect(resultEvent?.payload).toMatchObject({ denied: true, isError: true });
  expect(resultEvent?.payload.content).toContain("HOOK_DENIED");
  expect(snapshots.find(snapshot => snapshot.id === "main-request-1-snapshot")?.messages.some(message => message.source === "skill")).toBe(false);
  expect(snapshots.find(snapshot => snapshot.id === "main-request-4-snapshot")?.messages.some(message => message.source === "skill")).toBe(true);
});

it.each(["资料已改变", null])("样本文档变化或缺失时不冒充已完成：%s", async content => {
  const root = await mkdtemp(path.resolve(".verification/lesson-05-invalid-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  if (content !== null) await writeFile(path.join(workspace, "README.md"), content);
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-05", model: createLesson05Model() });
  expect(await runtime.run(SKILLS_WORKSPACE_INPUT, "readonly")).toMatchObject({ status: "failed", code: "MODEL_REFUSAL" });
  if (content !== null) expect(await readFile(path.join(workspace, "README.md"), "utf8")).toBe(content);
});

it("Windows CRLF 行尾不被误判为样本需求改变", async () => {
  const root = await mkdtemp(path.resolve(".verification/lesson-05-crlf-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  const original = SKILLS_WORKSPACE_README.replaceAll("\n", "\r\n");
  await writeFile(path.join(workspace, "README.md"), original);
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-05", model: createLesson05Model() });
  expect((await runtime.run(SKILLS_WORKSPACE_INPUT, "readonly")).status).toBe("completed");
  expect(await readFile(path.join(workspace, "README.md"), "utf8")).toBe(original);
});
