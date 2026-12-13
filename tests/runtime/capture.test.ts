import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { parseTrace, RawRecordingSchema } from "@harness/contracts";
import type { RecordingMetadata, TraceEvent } from "@harness/contracts";
import type { CaptureOptions } from "@harness/runtime";
import { captureCase, createLesson03Model, exportRecordingCandidate, HELLO_WORKSPACE_CODE } from "@harness/runtime";
import { collectSourceAnchors } from "../../scripts/export-course.js";
import { makeToolTrace } from "../helpers/trace.js";

const secret = "fixture-private-value";
const privateOnly = "fixture-must-stay-private";
const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

function recording() {
  const { events, snapshots } = makeToolTrace();
  for (const event of events) {
    if (event.type === "tool.requested") event.anchorId = "read";
    if (event.type === "tool.finished") event.payload.content = "已读 " + secret;
  }
  return {
    schemaVersion: "raw-1", lessonId: "lesson-01", caseId: null,
    capture: { mode: "scripted", recordedAt: "2026-12-12T00:00:00.000Z", modelLabel: "合成演示" },
    recording: { events, snapshots },
    result: { status: "completed", code: null, content: "已完成测试" },
  };
}

async function fixture(raw: unknown = recording()) {
  const root = await mkdtemp(path.join(tmpdir(), "academy-capture-"));
  const workspace = path.join(root, "demo");
  const rawPath = path.join(root, "private.json");
  const bytes = JSON.stringify(raw);
  await mkdir(workspace);
  await writeFile(rawPath, bytes, { flag: "wx", mode: 0o600 });
  const file = "tests/fixtures/read.ts";
  const metadata: RecordingMetadata = {
    id: "test-candidate", title: "合成工具调用", lessonId: "lesson-01", caseId: null,
    mode: "scripted", rawSha256: sha256(bytes),
    source: { kind: "draft", files: [{ path: file, sha256: sha256("// @anchor read：读取\n") }] },
    anchors: { read: { path: file, startLine: 1, endLine: 1 } },
  };
  return { rawPath, root, bytes, options: { workspace, sensitiveValues: [secret], metadata } };
}

it("按调用方给出的来源导出私有录制，保留真实时间、事件顺序与工具配对", async () => {
  const { rawPath, bytes, options } = await fixture();
  const output = await exportRecordingCandidate(rawPath, options);
  expect(output).toEqual(parseTrace(output));
  expect(output.id).toBe("test-candidate");
  expect(output.title).toBe("合成工具调用");
  expect(output.source).toEqual(options.metadata.source);
  expect(output.anchors).toEqual(options.metadata.anchors);
  expect(output.capture).toEqual({ ...recording().capture, sanitized: true });
  expect(output.events.map(event => event.seq)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(output.events[3]).toMatchObject({ anchorId: "read", payload: { call: { id: "c1" } } });
  expect(output.events[4]?.payload).toMatchObject({ content: "已读 [已脱敏]", callId: "c1" });
  expect(output.snapshots).toEqual(recording().recording.snapshots);
  expect(JSON.stringify(output)).not.toContain(secret);
  expect(await readFile(rawPath, "utf8")).toBe(bytes);
});

it("外层私有信息和自报来源不进入候选，录制内的字段不能覆盖可信元数据", async () => {
  const raw = recording();
  const { rawPath, options } = await fixture({
    ...raw, env: { privateOnly }, headers: { Authorization: privateOnly }, vendorResponse: { privateOnly },
    id: "wrong-id", title: privateOnly, source: { kind: "draft", files: [] }, anchors: {},
    capture: { ...raw.capture, sanitized: true, apiKey: privateOnly },
    recording: { ...raw.recording, providerResponse: privateOnly },
  });
  const output = await exportRecordingCandidate(rawPath, options);
  expect(output.id).toBe(options.metadata.id);
  expect(output.source).toEqual(options.metadata.source);
  expect(output.anchors).toEqual(options.metadata.anchors);
  expect(JSON.stringify(output)).not.toContain(privateOnly);
  expect(output).not.toHaveProperty("result");
  expect(output).not.toHaveProperty("rawSha256");
});

it("录制被换成另一份合法 JSON 后拒绝使用旧来源，保留原始文件且不产生候选文件", async () => {
  const { root, rawPath, options } = await fixture();
  const changed = JSON.stringify(recording(), null, 2);
  await writeFile(rawPath, changed);
  const before = await readdir(root);
  await expect(exportRecordingCandidate(rawPath, options)).rejects.toThrow(/摘要/u);
  expect(await readdir(root)).toEqual(before);
  expect(await readFile(rawPath, "utf8")).toBe(changed);
});

it("原始结果与根终点不符时拒绝，不能将失败改成成功", async () => {
  const raw = recording();
  raw.result.status = "failed";
  const { rawPath, options } = await fixture(raw);
  await expect(exportRecordingCandidate(rawPath, options)).rejects.toThrow(/结果/u);
});

it("课程、案例或模式与声明不符时拒绝转换", async () => {
  const { rawPath, options } = await fixture();
  const mismatches: Partial<RecordingMetadata>[] = [{ lessonId: "lesson-02" }, { caseId: "hello-workspace" }, { mode: "live" }];
  for (const mismatch of mismatches) {
    const metadata: RecordingMetadata = { ...options.metadata, ...mismatch };
    await expect(exportRecordingCandidate(rawPath, { ...options, metadata })).rejects.toThrow(/来源/u);
  }
});

it("拒绝版本错误、缺少录制信息、无效时间和事件中的额外字段", async () => {
  const raw = recording();
  for (const invalid of [
    { ...raw, schemaVersion: "1" },
    { ...raw, capture: null },
    { ...raw, capture: { ...raw.capture, recordedAt: "yesterday" } },
    { ...raw, recording: { ...raw.recording, events: raw.recording.events.map(e => ({ ...e, extra: privateOnly })) } },
  ]) {
    const { rawPath, options } = await fixture(invalid);
    await expect(exportRecordingCandidate(rawPath, options)).rejects.toThrow(/格式校验/u);
  }
});

it("缺失来源、空文件清单、锚点丢失都不能从录制自动补齐", async () => {
  const { rawPath, options } = await fixture();
  const missing = structuredClone(options.metadata);
  Reflect.deleteProperty(missing, "source");
  const empty: RecordingMetadata = { ...options.metadata, source: { kind: "draft", files: [] } };
  for (const metadata of [missing, empty, { ...options.metadata, anchors: {} }]) {
    await expect(exportRecordingCandidate(rawPath, { ...options, metadata })).rejects.toThrow(/校验/u);
  }
});

it("声明与录制相同也不能将案例挂错课程或指定其他课程的标签", async () => {
  const { rawPath, options } = await fixture({ ...recording(), caseId: "hello-workspace" });
  const wrongCase: RecordingMetadata = { ...options.metadata, caseId: "hello-workspace" };
  await expect(exportRecordingCandidate(rawPath, { ...options, metadata: wrongCase })).rejects.toThrow(/校验/u);

  const other = await fixture();
  const wrongTag: RecordingMetadata = { ...other.options.metadata,
    source: { kind: "pinned", tag: "course-v1-06", commit: "0".repeat(40), files: other.options.metadata.source.files } };
  await expect(exportRecordingCandidate(other.rawPath, { ...other.options, metadata: wrongTag })).rejects.toThrow(/校验/u);
});

it("保留失败分支的状态、原因和终止码", async () => {
  const raw = recording();
  const result: Extract<TraceEvent, { type: "run.finished" }>["payload"] = { status: "failed", content: "未获批准", code: "DENIED" };
  for (const event of raw.recording.events) {
    if (event.type === "run.finished") event.payload = result;
    if (event.type === "tool.finished") event.payload = { callId: "c1", content: result.content, isError: true, denied: true };
  }
  const { rawPath, options } = await fixture({ ...raw, result });
  const output = await exportRecordingCandidate(rawPath, options);
  expect(output.events.at(-1)?.payload).toEqual(result);
  expect(output.events[4]?.payload).toMatchObject({ denied: true, isError: true });
});

it("快照引用损坏时不输出半份轨迹", async () => {
  const raw = recording();
  raw.recording.snapshots = [];
  const { root, rawPath, bytes, options } = await fixture(raw);
  const before = await readdir(root);
  await expect(exportRecordingCandidate(rawPath, options)).rejects.toThrow(/引用校验/u);
  expect(await readdir(root)).toEqual(before);
  expect(await readFile(rawPath, "utf8")).toBe(bytes);
});

it.each(["env", "apiKey", "providerResponse", "Authorization"])("工具参数夹带私有字段 %s 时拒绝，不改写配对参数", async name => {
  const raw = recording();
  for (const { payload } of raw.recording.events) {
    if ("message" in payload) {
      for (const call of payload.message.toolCalls ?? []) call.arguments.extra = [{ [name]: privateOnly }];
    }
    if ("call" in payload) payload.call.arguments.extra = [{ [name]: privateOnly }];
  }
  const { rawPath, options } = await fixture(raw);
  await expect(exportRecordingCandidate(rawPath, options)).rejects.toThrow(/不能安全导出/u);
});

it("拒绝仓库内、演示工作区内及指向该工作区的别名文件", async () => {
  const { root, options, bytes } = await fixture();
  const alias = path.join(root, "alias");
  await symlink(options.workspace, alias, process.platform === "win32" ? "junction" : "dir");
  await writeFile(path.join(options.workspace, "copy.json"), bytes, { flag: "wx" });
  for (const filename of [path.resolve("package.json"), path.join(options.workspace, "copy.json"), path.join(alias, "copy.json")]) {
    await expect(exportRecordingCandidate(filename, options)).rejects.toThrow(/私有目录/u);
  }
});

it("损坏的文本不暴露原文或文件路径，也不能用替换字符修复错误的 UTF-8", async () => {
  const { rawPath, options } = await fixture();
  for (const bytes of [
    Buffer.from("invalid-" + privateOnly),
    Buffer.from(JSON.stringify(recording()).replace("合成演示", "~")).map(byte => byte === 126 ? 255 : byte),
  ]) {
    await writeFile(rawPath, bytes);
    const metadata = { ...options.metadata, rawSha256: sha256(bytes) };
    await expect(exportRecordingCandidate(rawPath, { ...options, metadata })).rejects.toThrow(/^私有录制格式校验失败$/u);
  }
});

async function helloSetup() {
  const privateDir = await mkdtemp(path.join(tmpdir(), "academy-hello-capture-"));
  const paths = ["packages/core/src/loop.ts", "packages/runtime/src/models/lesson-03.ts",
    "packages/runtime/src/extensions/planning.ts", "packages/runtime/src/policy/approval.ts",
    "packages/runtime/src/policy/executor.ts", "packages/runtime/src/tools/files.ts"];
  const files = await Promise.all(paths.map(async file => ({ path: file, text: await readFile(file, "utf8") })));
  const anchors = collectSourceAnchors(files);
  function options(write: "allow" | "deny"): CaptureOptions {
    return {
      privateDir, mode: "scripted", model: createLesson03Model(), signal: new AbortController().signal,
      codeRef: { kind: "draft", files: files.map(file => ({ path: file.path, sha256: sha256(file.text) })) },
      approval: { decide: request => Promise.resolve({
        decision: request.kind === "plan" ? "allow" : write, reason: "离线审批 " + secret,
      }) },
    };
  }
  return { privateDir, anchors, options };
}

for (const decision of ["allow", "deny"] satisfies ("allow" | "deny")[]) {
  it("私有捕获 hello-workspace 的写入分支并脱敏，计划单独批准，写入决定为 " + decision, async () => {
    const { privateDir, anchors, options } = await helloSetup();
    const { rawPath, workspace, result, receipt } = await captureCase("hello-workspace", options(decision));
    expect(path.dirname(path.dirname(rawPath))).toBe(privateDir);
    expect(path.dirname(rawPath)).not.toBe(workspace);
    expect(await readFile(path.join(workspace, "request.md"))).toEqual(await readFile("examples/hello-workspace/request.md"));
    const bytes = await readFile(rawPath);
    expect(receipt.rawSha256).toBe(sha256(bytes));
    expect(bytes.toString("utf8")).toContain(secret);
    const input: unknown = JSON.parse(bytes.toString("utf8"));
    const raw = RawRecordingSchema.parse(input);
    expect(raw).toMatchObject({ schemaVersion: "raw-1", caseId: "hello-workspace", lessonId: "lesson-03",
      capture: { mode: "scripted" }, result: { status: result.status, code: result.code, content: result.content } });
    expect(input).not.toHaveProperty("result.messages");
    const trace = await exportRecordingCandidate(rawPath, {
      workspace, sensitiveValues: [secret], metadata: { ...receipt, anchors, id: "hello-" + decision, title: "问候文件" },
    });
    expect(trace.source.kind).toBe("draft");
    expect(trace.capture).toEqual({ ...raw.capture, sanitized: true });
    expect(JSON.stringify(trace)).not.toContain(secret);
    expect(trace.events.map(e => e.id)).toEqual(raw.recording.events.map(e => e.id));
    expect(trace.events.filter(e => e.type === "approval.requested").map(e => e.payload.approval.callId))
      .toEqual(["submit-plan", "write-hello"]);
    expect(trace.events.filter(e => e.type === "approval.resolved").map(e => e.payload.decision)).toEqual(["allow", decision]);
    const calls = trace.events.filter(e => e.type === "tool.requested").map(e => e.payload.call.id);
    const results = trace.events.filter(e => e.type === "tool.finished").map(e => e.payload);
    expect(results.map(item => item.callId)).toEqual(calls);
    const expected = ["read-request", "update-plan", "submit-plan", "write-hello"];
    const filename = path.join(workspace, "hello.ts");
    if (decision === "allow") {
      expect(result.status).toBe("completed");
      expect(calls).toEqual([...expected, "read-verify"]);
      expect(await readFile(filename, "utf8")).toBe(HELLO_WORKSPACE_CODE);
      expect(results.at(-1)).toMatchObject({ content: HELLO_WORKSPACE_CODE, denied: false, isError: false });
    } else {
      expect(result.status).toBe("failed");
      expect(calls).toEqual(expected);
      expect(results.at(-1)).toMatchObject({ denied: true, isError: true });
      expect(await readdir(workspace)).toEqual(["request.md"]);
    }
    expect(trace.events.at(-1)?.payload).toEqual(raw.result);
    expect(await readFile(rawPath)).toEqual(bytes);
  });
}

it("重复捕获使用独立目录，后一次拒绝不影响之前的文件或录制", async () => {
  const { options } = await helloSetup();
  const first = await captureCase("hello-workspace", options("allow"));
  const before = await readFile(first.rawPath);
  const second = await captureCase("hello-workspace", options("deny"));
  expect(first.rawPath).not.toBe(second.rawPath);
  expect(first.workspace).not.toBe(second.workspace);
  expect(await readFile(first.rawPath)).toEqual(before);
  expect(await readFile(path.join(first.workspace, "hello.ts"), "utf8")).toBe(HELLO_WORKSPACE_CODE);
  expect(await readdir(second.workspace)).toEqual(["request.md"]);
});

it("录制路径已占用时独占写入失败，不覆盖已有内容", async () => {
  const { privateDir, options } = await helloSetup();
  const config = options("deny");
  let reserved = "";
  config.approval = { async decide() {
    const [folder] = await readdir(privateDir);
    if (!folder) throw new Error("没有独立录制目录");
    reserved = path.join(privateDir, folder, "raw.json");
    await writeFile(reserved, "保留原文", { flag: "wx" });
    return { decision: "deny", reason: "不执行写入" };
  } };
  await expect(captureCase("hello-workspace", config)).rejects.toMatchObject({ code: "EEXIST" });
  expect(await readFile(reserved, "utf8")).toBe("保留原文");
});

it("捕获前拒绝仓库内的私有目录及指向仓库的别名", async () => {
  const { privateDir, options } = await helloSetup();
  const alias = path.join(privateDir, "alias");
  await symlink(path.resolve(".verification"), alias, process.platform === "win32" ? "junction" : "dir");
  for (const target of [path.resolve(".verification"), alias]) {
    await expect(captureCase("hello-workspace", { ...options("deny"), privateDir: target })).rejects.toThrow(/私有目录/u);
  }
});

it("预先取消、非演示模式、历史标签和非目标案例不会开始捕获", async () => {
  const { privateDir, options } = await helloSetup();
  const live = options("deny");
  Reflect.set(live, "mode", "live");
  const pinned = options("deny");
  Reflect.set(pinned.codeRef, "kind", "pinned");
  await expect(captureCase("hello-workspace", live)).rejects.toThrow();
  await expect(captureCase("hello-workspace", pinned)).rejects.toThrow();
  await expect(captureCase("unknown-case", options("deny"))).rejects.toThrow();
  await expect(captureCase("hello-workspace", { ...options("deny"), signal: AbortSignal.abort() })).rejects.toThrow();
  expect(await readdir(privateDir)).toEqual([]);
});

it("空清单或不匹配的源码哈希在运行前失败，调用方后续修改不能改写捕获凭据", async () => {
  const { privateDir, options } = await helloSetup();
  const invalid = options("allow");
  const file = invalid.codeRef.files[0];
  if (!file) throw new Error("缺少测试来源");
  file.sha256 = "0".repeat(64);
  await expect(captureCase("hello-workspace", invalid)).rejects.toThrow(/来源/u);
  invalid.codeRef.files = [];
  await expect(captureCase("hello-workspace", invalid)).rejects.toThrow(/来源/u);
  expect(await readdir(privateDir)).toEqual([]);
  const valid = options("deny");
  const original = structuredClone(valid.codeRef);
  const pending = captureCase("hello-workspace", valid);
  valid.codeRef.files = [];
  expect((await pending).receipt.source).toEqual(original);
});
