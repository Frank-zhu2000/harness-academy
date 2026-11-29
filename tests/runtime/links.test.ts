import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import type { Message, ToolCall } from "@harness/contracts";
import { prepareContext } from "@harness/core";
import type { RunScope } from "@harness/core";
import { checkMarkdownLinks, createLinkTool, createPolicyExecutor, createRecorder, createToolRegistry } from "@harness/runtime";

async function linkWorkspace(markdown: string, target = "ok.md"): Promise<string> {
  const root = await mkdtemp(path.resolve(".verification/link-output-"));
  await writeFile(path.join(root, target), "# 有效文档\n");
  await writeFile(path.join(root, "README.md"), markdown);
  return root;
}

async function checkInContext(workspace: string) {
  const call: ToolCall = { id: "check-links", name: "check_links", arguments: { files: ["README.md"] } };
  const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } };
  const executor = createPolicyExecutor(createToolRegistry([createLinkTool(workspace)]), {
    workspace, recorder: createRecorder(), approval: { decide: () => Promise.resolve({ decision: "deny", reason: "只读检查不需要审批" }) },
  });
  const result = await executor.execute(call, scope, new AbortController().signal);
  const messages: Message[] = [
    { id: "system", role: "system", source: "instruction", content: "只检查文档链接。" },
    { id: "user", role: "user", source: "user", content: "检查 README.md。" },
    { id: "assistant", role: "assistant", source: "model", content: "", toolCalls: [call] },
    { id: "tool", role: "tool", source: "tool", toolCallId: call.id, content: result.content },
  ];
  const changes: string[] = [];
  const prepared = await prepareContext(messages, {
    tools: executor.definitions(), softLimit: 18_000, hardLimit: 24_000, keepTurns: 2,
    summarize: () => Promise.reject(new Error("本轮链接结果不应触发摘要")), onChange: strategy => { changes.push(strategy); },
  });
  return { result, delivered: prepared.find(message => message.toolCallId === call.id)?.content, changes };
}

it("只检查工作区内相对文件链接，忽略外部、锚点和图片", async () => {
  const root = await mkdtemp(path.resolve(".verification/links-"));
  await mkdir(path.join(root, "docs"));
  await writeFile(path.join(root, "docs/guide.md"), "# 指南");
  await writeFile(path.join(root, "README.md"), "[指南](docs/guide.md#步骤) [缺失](missing.md) [编码](docs%2Fguide.md) [外部](https://example.invalid/no-fetch) [锚点](#title) ![图片](absent.png)");
  expect(await checkMarkdownLinks(root, ["README.md"])).toEqual([
    { file: "README.md", target: "docs/guide.md#步骤", exists: true },
    { file: "README.md", target: "missing.md", exists: false },
    { file: "README.md", target: "docs%2Fguide.md", exists: true },
  ]);
});

it.each(["../private.md", "%2e%2e/private.md", "%252e%252e/private.md", "C:/private.md"])("越界或二次编码目标拒绝而非访问：%s", async target => {
  const root = await mkdtemp(path.resolve(".verification/link-boundary-"));
  await writeFile(path.join(root, "README.md"), `[目标](${target})`);
  if (target.startsWith("C:")) expect(await checkMarkdownLinks(root, ["README.md"])).toEqual([]);
  else await expect(checkMarkdownLinks(root, ["README.md"])).rejects.toThrow(/PATH|LINK/u);
});

it("少量链接经实际执行器和请求上下文后仍是完整 JSON 数组", async () => {
  const root = await linkWorkspace("[有效](ok.md)\n[缺失](last-missing.md)\n");
  const { result, delivered, changes } = await checkInContext(root);
  const parsed: unknown = JSON.parse(result.content);
  expect(result).toMatchObject({ isError: false, denied: false });
  expect(parsed).toEqual([
    { file: "README.md", target: "ok.md", exists: true },
    { file: "README.md", target: "last-missing.md", exists: false },
  ]);
  expect(delivered).toBe(result.content);
  expect(changes).toEqual([]);
});

it("合法 Markdown 没有文件链接时继续完整返回空数组", async () => {
  const root = await linkWorkspace("# 文档\n[章节](#title) [外部](https://example.invalid) ![图片](absent.png)\n");
  const { result, delivered, changes } = await checkInContext(root);
  expect(result).toMatchObject({ isError: false, content: "[]" });
  expect(delivered).toBe("[]");
  expect(changes).toEqual([]);
});

it.each([400, 180])("%i 条链接超出完整交付容量时返回明确错误，尾部坏链不被截成成功结果", async count => {
  const root = await linkWorkspace("[有效](ok.md)\n".repeat(count - 1) + "[缺失](last-missing.md)\n");
  const direct = await checkMarkdownLinks(root, ["README.md"]);
  expect(direct).toHaveLength(count);
  expect(direct.at(-1)).toEqual({ file: "README.md", target: "last-missing.md", exists: false });
  const serialized = JSON.stringify(direct);
  expect(serialized.length).toBeGreaterThan(8192);
  if (count === 180) expect(Buffer.byteLength(serialized, "utf8")).toBeLessThan(16_384);
  else expect(Buffer.byteLength(serialized, "utf8")).toBeGreaterThan(16_384);
  const { result, delivered, changes } = await checkInContext(root);
  expect(result).toMatchObject({ isError: true, denied: false });
  expect(result.content).toContain("LINK_OUTPUT_LIMIT：");
  expect(delivered).toBe(result.content);
  expect(changes).toEqual([]);
});

it("多字节文件名的结果字符数未超限但 UTF-8 字节超限时明确失败", async () => {
  const target = `${"文".repeat(70)}.md`;
  const root = await linkWorkspace(`[有效](${target})\n`.repeat(64) + "[缺失](last-missing.md)\n", target);
  const direct = await checkMarkdownLinks(root, ["README.md"]);
  expect(direct).toHaveLength(65);
  expect(direct[0]).toEqual({ file: "README.md", target, exists: true });
  expect(direct.at(-1)).toEqual({ file: "README.md", target: "last-missing.md", exists: false });
  const serialized = JSON.stringify(direct);
  expect(serialized.length).toBeLessThan(8192);
  expect(Buffer.byteLength(serialized, "utf8")).toBeGreaterThan(16_384);
  const { result, delivered, changes } = await checkInContext(root);
  expect(result).toMatchObject({ isError: true, denied: false });
  expect(result.content).toContain("LINK_OUTPUT_LIMIT：");
  expect(delivered).toBe(result.content);
  expect(changes).toEqual([]);
});

it.each([{ characters: 8192, allowed: true }, { characters: 8193, allowed: false }])("JSON 结果字符边界 $characters：等于上限可返回，超过上限明确失败", async ({ characters, allowed }) => {
  const base = '[{"file":"README.md","target":"ok.md#","exists":true}]';
  const target = `ok.md#${"x".repeat(characters - base.length)}`;
  const expected = JSON.stringify([{ file: "README.md", target, exists: true }]);
  expect(expected.length).toBe(characters);
  const root = await linkWorkspace(`[有效](${target})\n`);
  const { result, delivered, changes } = await checkInContext(root);
  expect(result.isError).toBe(!allowed);
  if (allowed) expect(result.content).toBe(expected);
  else expect(result.content).toContain("LINK_OUTPUT_LIMIT：");
  expect(delivered).toBe(result.content);
  expect(changes).toEqual([]);
});

it.each([{ bytes: 16_384, allowed: true }, { bytes: 16_385, allowed: false }])("JSON 结果 UTF-8 字节边界 $bytes：等于上限可返回，超过上限明确失败", async ({ bytes, allowed }) => {
  const base = '[{"file":"README.md","target":"ok.md#","exists":true}]';
  const target = `ok.md#${"文".repeat(5400)}${"x".repeat(bytes - Buffer.byteLength(base, "utf8") - 16_200)}`;
  const expected = JSON.stringify([{ file: "README.md", target, exists: true }]);
  expect(Buffer.byteLength(expected, "utf8")).toBe(bytes);
  expect(expected.length).toBeLessThan(8192);
  const root = await linkWorkspace(`[有效](${target})\n`);
  const { result, delivered, changes } = await checkInContext(root);
  expect(result.isError).toBe(!allowed);
  if (allowed) expect(result.content).toBe(expected);
  else expect(result.content).toContain("LINK_OUTPUT_LIMIT：");
  expect(delivered).toBe(result.content);
  expect(changes).toEqual([]);
});
