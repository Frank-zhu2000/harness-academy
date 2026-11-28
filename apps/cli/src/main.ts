import { open, mkdtemp, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLesson01Model, createLesson02Model, createLiveModel, createRuntime } from "@harness/runtime";
import type { ModelPort } from "@harness/core";

const HELP = `用法：npm run cli -- run --lesson lesson-01|lesson-02 --workspace <演示目录> [--model scripted|live] [--record <仓库外的新文件>]
默认使用确定性演示；只有显式 --model live 才会读取 MODEL_BASE_URL、MODEL_ID、MODEL_API_KEY。
第一课只读 request.md；第二课增加 list_dir，但仍不提供写文件或执行程序的工具。\n`;
type LessonId = "lesson-01" | "lesson-02";
type Options = { lessonId: LessonId; workspace: string; mode: "scripted" | "live"; recordPath: string | null };

function parseOptions(argv: readonly string[]): Options | null {
  if (argv[0] !== "run") return null;
  const values = new Map<string, string>();
  for (let index = 1; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key || !["--lesson", "--workspace", "--model", "--record"].includes(key) || !value || value.startsWith("--") || values.has(key)) return null;
    values.set(key, value);
  }
  const lessonId = values.get("--lesson");
  const workspace = values.get("--workspace");
  const mode = values.get("--model") ?? "scripted";
  if (lessonId !== "lesson-01" && lessonId !== "lesson-02") return null;
  if (!workspace || (mode !== "scripted" && mode !== "live")) return null;
  return { lessonId, workspace, mode, recordPath: values.get("--record") ?? null };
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
  if (mode === "scripted") return { model: lessonId === "lesson-01" ? createLesson01Model() : createLesson02Model(), label: "固定脚本模型" };
  const baseURL = process.env.MODEL_BASE_URL;
  const model = process.env.MODEL_ID;
  const apiKey = process.env.MODEL_API_KEY;
  if (!baseURL?.trim() || !model?.trim() || !apiKey?.trim()) return null;
  return { model: createLiveModel({ baseURL, model, apiKey }), label: model };
}

export async function main(argv: readonly string[]): Promise<number> {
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
    const selected = selectModel(options.lessonId, options.mode);
    if (!selected) { process.stderr.write("MODEL_CONFIG_REQUIRED：显式 live 模式需要 MODEL_BASE_URL、MODEL_ID、MODEL_API_KEY，未创建模型请求。\n"); return 2; }
    if (recordPath) record = await open(recordPath, "wx", 0o600);
    const stateDir = await mkdtemp(path.join(os.tmpdir(), "harness-academy-state-"));
    const runtime = createRuntime({ workspace, stateDir, lessonId: options.lessonId, model: selected.model, signal: controller.signal });
    const recordedAt = new Date().toISOString();
    process.stdout.write(`模式：${options.mode === "scripted" ? "确定性演示 · 真实内核执行" : "真实模型运行"}\n`);
    const input = options.lessonId === "lesson-01"
      ? "读取 request.md，概括需求。当前是第一课，只读取文件，不生成或执行代码。"
      : "先列出工作区，再读取 request.md，说明工具调用与结果如何配对。当前只读，不生成或执行代码。";
    const result = await runtime.run(input, "readonly");
    const recording = runtime.recording();
    for (const event of recording.events) {
      if (event.type === "tool.requested") process.stdout.write(`工具：${event.payload.call.name} ${JSON.stringify(event.payload.call.arguments)}\n`);
      if (event.type === "tool.finished") process.stdout.write(`工具结果${event.payload.isError ? "（错误）" : ""}：\n${event.payload.content}\n`);
    }
    process.stdout.write(`状态：${result.status}${result.code ? `（${result.code}）` : ""}\n${result.content}\n`);
    if (record) {
      await record.writeFile(JSON.stringify({ schemaVersion: "raw-1", lessonId: options.lessonId, caseId: null,
        capture: { mode: options.mode, recordedAt, modelLabel: selected.label }, recording, result: { status: result.status, code: result.code, content: result.content },
      }, null, 2), "utf8");
      process.stdout.write("私有录制已保存；公开数据仍需脱敏和人工审阅。\n");
    }
    return result.status === "completed" ? 0 : 1;
  } catch (error) {
    if (error instanceof Error && error.message === "RECORD_OUTSIDE_REQUIRED") process.stderr.write("RECORD_OUTSIDE_REQUIRED：录制文件必须位于仓库和工作区之外。\n");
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
