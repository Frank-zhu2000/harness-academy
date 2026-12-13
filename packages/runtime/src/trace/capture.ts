import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { RawRecordingSchema, RecordingMetadataSchema } from "@harness/contracts";
import type { PublicTrace, RecordingMetadata } from "@harness/contracts";
import type { ApprovalPort, ModelPort, RunResult } from "@harness/core";
import { HELLO_WORKSPACE_INPUT } from "../models/lesson-03.js";
import { REPO_REVIEW_FILES, REPO_REVIEW_INPUT } from "../models/lesson-06.js";
import { createRuntime } from "../runtime.js";
import { isWithinPath, resolveWorkspacePath } from "../policy/workspace.js";
import { exportPublicTrace } from "./redact.js";

const repository = fileURLToPath(new URL("../../../../", import.meta.url));

type CandidateOptions = Parameters<typeof exportPublicTrace>[1] & { metadata: RecordingMetadata };

async function readPrivateFile(rawPath: string, workspace: string): Promise<Buffer> {
  try {
    const [repo, demo, file, info] = await Promise.all([
      realpath(repository),
      realpath(workspace), realpath(rawPath), lstat(rawPath),
    ]);
    if (!info.isFile() || info.isSymbolicLink() || !(await stat(demo)).isDirectory()
        || isWithinPath(repo, file) || isWithinPath(demo, file)) throw new Error();
    return await readFile(file);
  } catch {
    throw new Error("请从仓库和演示工作区之外的私有目录读取普通录制文件");
  }
}

// 只返回内存候选。调用方负责核实实际运行的源码，文件摘要仅用于核对该次录制。
export async function exportRecordingCandidate(rawPath: string, options: CandidateOptions): Promise<PublicTrace> {
  const metadata = RecordingMetadataSchema.safeParse(options.metadata);
  if (!metadata.success) throw new Error("录制来源校验失败");
  const { id, title, source, anchors, rawSha256 } = metadata.data;
  const bytes = await readPrivateFile(rawPath, options.workspace);
  if (createHash("sha256").update(bytes).digest("hex") !== rawSha256) throw new Error("录制文件摘要不符");
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    // 不透传解析器错误，避免回显私有内容。
    throw new Error("私有录制格式校验失败");
  }
  const parsed = RawRecordingSchema.safeParse(input);
  if (!parsed.success) throw new Error("私有录制格式校验失败");
  const { lessonId, caseId, capture, recording, result } = parsed.data;
  if (lessonId !== metadata.data.lessonId || caseId !== metadata.data.caseId || capture.mode !== metadata.data.mode) {
    throw new Error("录制目标或模式与来源不符");
  }
  const last = recording.events.at(-1);
  if (last?.type !== "run.finished" || !isDeepStrictEqual(last.payload, result)) {
    throw new Error("录制结果与终止事件不符");
  }
  return exportPublicTrace({
    schemaVersion: "1", id, title, lessonId, source, anchors,
    capture: { mode: capture.mode, recordedAt: capture.recordedAt, modelLabel: capture.modelLabel },
    events: recording.events, snapshots: recording.snapshots,
  }, options);
}

// 当前运行时只生成本地脚本草稿，历史标签须由对应版本的 CLI 录制。
export interface CaptureOptions {
  mode: "scripted";
  codeRef: Extract<PublicTrace["source"], { kind: "draft" }>;
  privateDir: string;
  model: ModelPort;
  approval: ApprovalPort;
  signal: AbortSignal;
}

interface CapturedCase {
  rawPath: string;
  workspace: string;
  stateDir: string;
  result: RunResult;
  receipt: Pick<RecordingMetadata, "rawSha256" | "lessonId" | "caseId" | "mode" | "source">;
}

export async function captureCase(caseId: string, options: CaptureOptions): Promise<CapturedCase> {
  const { model, approval, signal, mode, privateDir } = options;
  signal.throwIfAborted();
  const origin = RecordingMetadataSchema.shape.source.safeParse(options.codeRef);
  if (!origin.success || origin.data.kind !== "draft") throw new Error("需要本次运行的草稿来源");
  if ((caseId !== "hello-workspace" && caseId !== "repo-review") || mode !== "scripted") {
    throw new Error("当前只支持两个已登记案例的确定性草稿捕获");
  }
  const { lessonId, input, files } = caseId === "repo-review"
    ? { lessonId: "lesson-06", input: REPO_REVIEW_INPUT, files: Object.keys(REPO_REVIEW_FILES) }
    : { lessonId: "lesson-03", input: HELLO_WORKSPACE_INPUT, files: ["request.md"] };
  const [repo, parent] = await Promise.all([realpath(repository), realpath(privateDir)]);
  if (isWithinPath(repo, parent) || !(await stat(parent)).isDirectory()) throw new Error("需要仓库外的私有目录");
  // 核对宿主声明的当前文件，不借用历史标签的哈希。
  for (const file of origin.data.files) {
    signal.throwIfAborted();
    const filename = await resolveWorkspacePath(repo, file.path, "read");
    const digest = createHash("sha256").update(await readFile(filename)).digest("hex");
    if (digest !== file.sha256) throw new Error("草稿来源与当前源码不符");
  }
  signal.throwIfAborted();
  const root = await mkdtemp(path.join(parent, caseId + "-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  const rawPath = path.join(root, "raw.json");
  await mkdir(workspace);
  await mkdir(stateDir);
  // 只复制案例约定的样本，其他工作区内容和历史状态均不继承。
  for (const file of files) {
    const source = await resolveWorkspacePath(repo, `examples/${caseId}/${file}`, "read");
    const target = path.join(workspace, file);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target, constants.COPYFILE_EXCL);
  }

  const runtime = createRuntime({ workspace, stateDir, lessonId, model, approval, signal });
  const recordedAt = new Date().toISOString();
  const result = await runtime.run(input, "plan");
  const raw = RawRecordingSchema.parse({
    schemaVersion: "raw-1", lessonId, caseId,
    capture: { mode, recordedAt, modelLabel: "固定脚本模型" }, recording: runtime.recording(),
    result: { status: result.status, code: result.code, content: result.content },
  });
  const bytes = Buffer.from(JSON.stringify(raw, null, 2), "utf8");
  await writeFile(rawPath, bytes, { flag: "wx", mode: 0o600 });
  const rawSha256 = createHash("sha256").update(bytes).digest("hex");
  return { rawPath, workspace, stateDir, result, receipt: { lessonId, caseId, mode, rawSha256, source: origin.data } };
}
