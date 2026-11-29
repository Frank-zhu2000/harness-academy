import { open, mkdtemp, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLesson01Model, createLesson02Model, createLesson03Model, createLesson04Model, createLesson05Model, createLesson06Model, createLiveModel, createRuntime, HELLO_WORKSPACE_INPUT, CONTEXT_WORKSPACE_INPUT, SKILLS_WORKSPACE_INPUT, LESSON06_INPUT, REPO_REVIEW_INPUT } from "@harness/runtime";
import type { ModelPort } from "@harness/core";
import { createDemoApproval, createTerminalApproval } from "./approval.js";

const HELP = `用法：npm run cli -- run (--lesson lesson-01|lesson-02|lesson-03|lesson-04|lesson-05|lesson-06 | --case hello-workspace|repo-review) --workspace <演示目录> [--model scripted|live] [--demo-approval allow|deny] [--state-dir <仓库外状态目录>] [--record <仓库外的新文件>]
默认使用确定性演示；只有显式 --model live 才会读取 MODEL_BASE_URL、MODEL_ID、MODEL_API_KEY。
--demo-approval 仅允许 scripted 第三、六课及其案例显式使用；第六课会分别确认记忆。live 始终使用终端人工确认。
--state-dir 仅第六课/repo-review 可用，须是工作区与仓库之外的已有目录；省略则使用独立临时状态。
非交互终端默认拒绝；所有课程均不执行生成程序。\n`;
type LessonId = "lesson-01" | "lesson-02" | "lesson-03" | "lesson-04" | "lesson-05" | "lesson-06";
type Target = { kind: "lesson"; lessonId: LessonId } | { kind: "case"; caseId: "hello-workspace" | "repo-review" };
type Options = { target: Target; workspace: string; mode: "scripted" | "live"; demoApproval: "allow" | "deny" | null; recordPath: string | null; stateDir: string | null };

function parseOptions(argv: readonly string[]): Options | null {
  if (argv[0] !== "run") return null;
  const values = new Map<string, string>();
  for (let index = 1; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key || !["--lesson", "--case", "--workspace", "--model", "--record", "--demo-approval", "--state-dir"].includes(key) || !value || value.startsWith("--") || values.has(key)) return null;
    values.set(key, value);
  }
  const lessonId = values.get("--lesson");
  const caseId = values.get("--case");
  const workspace = values.get("--workspace");
  const mode = values.get("--model") ?? "scripted";
  let target: Target;
  if ((caseId === "hello-workspace" || caseId === "repo-review") && lessonId === undefined) target = { kind: "case", caseId };
  else if (caseId === undefined && (lessonId === "lesson-01" || lessonId === "lesson-02" || lessonId === "lesson-03" || lessonId === "lesson-04" || lessonId === "lesson-05" || lessonId === "lesson-06")) target = { kind: "lesson", lessonId };
  else return null;
  if (!workspace || (mode !== "scripted" && mode !== "live")) return null;
  const demoApproval = values.get("--demo-approval") ?? null;
  if (demoApproval !== null && (demoApproval !== "allow" && demoApproval !== "deny")) return null;
  if (demoApproval !== null && (mode !== "scripted" || (target.kind === "lesson" && target.lessonId !== "lesson-03" && target.lessonId !== "lesson-06"))) return null;
  const stateDir = values.get("--state-dir") ?? null;
  if (stateDir !== null && !(target.kind === "lesson" ? target.lessonId === "lesson-06" : target.caseId === "repo-review")) return null;
  return { target, workspace, mode, demoApproval, recordPath: values.get("--record") ?? null, stateDir };
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

async function privateRecordPath(filename: string, workspace: string): Promise<string> {
  const root = await realpath(fileURLToPath(new URL("../../../", import.meta.url)));
  const target = path.resolve(filename);
  const actualParent = await realpath(path.dirname(target));
  const actual = path.join(actualParent, path.basename(target));
  if (isInside(root, actual) || isInside(workspace, actual)) throw new Error("RECORD_OUTSIDE_REQUIRED");
  return actual;
}

function selectModel(lessonId: LessonId, mode: Options["mode"]): { model: ModelPort; label: string } | null {
  if (mode === "scripted") return { model: lessonId === "lesson-01" ? createLesson01Model() : lessonId === "lesson-02" ? createLesson02Model() : lessonId === "lesson-03" ? createLesson03Model() : lessonId === "lesson-04" ? createLesson04Model() : lessonId === "lesson-05" ? createLesson05Model() : createLesson06Model(), label: "固定脚本模型" };
  const baseURL = process.env.MODEL_BASE_URL;
  const model = process.env.MODEL_ID;
  const apiKey = process.env.MODEL_API_KEY;
  if (!baseURL?.trim() || !model?.trim() || !apiKey?.trim()) return null;
  return { model: createLiveModel({ baseURL, model, apiKey }), label: model };
}

export async function main(argv: readonly string[], terminal?: Parameters<typeof createTerminalApproval>[0]): Promise<number> {
  if (argv.length === 1 && ["--help", "-h"].includes(argv[0] ?? "")) { process.stdout.write(HELP); return 0; }
  const options = parseOptions(argv);
  if (!options) { process.stderr.write(HELP); return 2; }
  const controller = new AbortController();
  const cancel = () => { controller.abort(); };
  process.once("SIGINT", cancel);
  let record: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const workspace = await realpath(options.workspace);
    const recordPath = options.recordPath ? await privateRecordPath(options.recordPath, workspace) : null;
    const lessonId = options.target.kind === "lesson" ? options.target.lessonId : options.target.caseId === "hello-workspace" ? "lesson-03" : "lesson-06";
    const selected = selectModel(lessonId, options.mode);
    if (!selected) { process.stderr.write("MODEL_CONFIG_REQUIRED：显式 live 模式需要 MODEL_BASE_URL、MODEL_ID、MODEL_API_KEY，未创建模型请求。\n"); return 2; }
    const stateDir = options.stateDir ? await realpath(options.stateDir) : await mkdtemp(path.join(os.tmpdir(), "harness-academy-state-"));
    const repositoryRoot = await realpath(fileURLToPath(new URL("../../../", import.meta.url)));
    if (options.stateDir && (isInside(repositoryRoot, stateDir) || isInside(workspace, stateDir))) throw new Error("STATE_OUTSIDE_REQUIRED");
    if (recordPath) record = await open(recordPath, "wx", 0o600);
    const approval = options.demoApproval === null ? createTerminalApproval(terminal) : createDemoApproval(options.demoApproval, lessonId === "lesson-06" ? options.demoApproval : "deny");
    const runtime = createRuntime({ workspace, stateDir, lessonId, model: selected.model, approval, signal: controller.signal });
    const recordedAt = new Date().toISOString();
    process.stdout.write(`模式：${options.mode === "scripted" ? "确定性演示 · 真实内核执行" : "真实模型运行"}\n`);
    if (options.demoApproval !== null) process.stdout.write(`演示审批：计划允许，文件写入 ${options.demoApproval}${lessonId === "lesson-06" ? `，记忆 ${options.demoApproval}` : ""}；仅用于本次 scripted 演示。\n`);
    const input = options.target.kind === "case" && options.target.caseId === "repo-review" ? REPO_REVIEW_INPUT : lessonId === "lesson-01"
      ? "读取 request.md，概括需求。当前是第一课，只读取文件，不生成或执行代码。"
      : lessonId === "lesson-02" ? "先列出工作区，再读取 request.md，说明工具调用与结果如何配对。当前只读，不生成或执行代码。" : lessonId === "lesson-03" ? HELLO_WORKSPACE_INPUT : lessonId === "lesson-04" ? CONTEXT_WORKSPACE_INPUT : lessonId === "lesson-05" ? SKILLS_WORKSPACE_INPUT : LESSON06_INPUT;
    const result = await runtime.run(input, options.target.kind === "case" || lessonId === "lesson-03" ? "plan" : lessonId === "lesson-06" ? "normal" : "readonly");
    const recording = runtime.recording();
    for (const event of recording.events) {
      if (event.type === "model.requested") process.stdout.write(`模型请求：${event.payload.purpose}\n`);
      if (event.type === "context.changed") process.stdout.write(`上下文变化：${event.payload.strategy}；${event.payload.beforeSnapshotId} → ${event.payload.afterSnapshotId}\n`);
      if (event.type === "skill.loaded") process.stdout.write(`技能载入：${event.payload.name}；source=skill；${event.payload.messageId}\n`);
      if (event.type === "hook.resolved") process.stdout.write(`钩子：${event.payload.hookId} ${event.payload.decision}；${event.payload.reason}\n`);
      if (event.type === "agent.started") process.stdout.write(`子任务：${event.payload.childId} started，只读独立上下文\n`);
      if (event.type === "agent.finished") process.stdout.write(`子任务：${event.payload.childId} ${event.payload.status}\n`);
      if (event.type === "memory.updated") process.stdout.write(`记忆：${event.payload.status}；${event.payload.text}\n`);
      if (event.type === "tool.requested") process.stdout.write(`工具：${event.payload.call.name} ${JSON.stringify(event.payload.call.arguments)}\n`);
      if (event.type === "tool.finished") process.stdout.write(`工具结果${event.payload.isError ? "（错误）" : ""}：\n${event.payload.content}\n`);
    }
    process.stdout.write(`状态：${result.status}${result.code ? `（${result.code}）` : ""}\n${result.content}\n`);
    if (record) {
      await record.writeFile(JSON.stringify({ schemaVersion: "raw-1", lessonId, caseId: options.target.kind === "case" ? options.target.caseId : null,
        capture: { mode: options.mode, recordedAt, modelLabel: selected.label }, recording, result: { status: result.status, code: result.code, content: result.content },
      }, null, 2), "utf8");
      process.stdout.write("私有录制已保存；公开数据仍需脱敏和人工审阅。\n");
    }
    return result.status === "completed" ? 0 : 1;
  } catch (error) {
    if (error instanceof Error && error.message === "RECORD_OUTSIDE_REQUIRED") process.stderr.write("RECORD_OUTSIDE_REQUIRED：录制文件必须位于仓库和工作区之外。\n");
    else if (error instanceof Error && error.message === "STATE_OUTSIDE_REQUIRED") process.stderr.write("STATE_OUTSIDE_REQUIRED：持久状态目录必须位于仓库和工作区之外。\n");
    else if (error instanceof Error && error.message.startsWith("MEMORY_")) process.stderr.write("MEMORY_ERROR：记忆文件损坏、超限或不可用，未覆盖原文件。\n");
    else if (error instanceof Error && "code" in error && error.code === "EEXIST") process.stderr.write("RECORD_EXISTS：拒绝覆盖已有文件。\n");
    else process.stderr.write("CLI_ERROR：参数、目录或本地录制不可用，请检查配置；原始错误未写入轨迹。\n");
    return 2;
  } finally {
    await record?.close();
    process.removeListener("SIGINT", cancel);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(() => { process.stderr.write("CLI_ERROR：命令未能完成。\n"); process.exitCode = 1; });
}
