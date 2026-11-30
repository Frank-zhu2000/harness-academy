# PR #1 代码审查与修复交接报告

日期：2026-11-29（Asia/Shanghai）  
审查对象：https://github.com/Frank-zhu2000/harness-academy/pull/1  
用途：交给另一个会话实施修复。本报告记录已验证的问题、复现方法、建议修改范围与验收标准；本会话没有修改业务代码。

## 1. 基线、范围与结论

| 项目 | 值 |
| --- | --- |
| 仓库 | `Frank-zhu2000/harness-academy` |
| 本地目录 | `F:\面试\项目研发专家团\harness_learning_doc` |
| PR 标题 | `feat: add lesson 06 subagents and memory` |
| 目标分支 / base | `main` / `5430a7f1cabc4e8b88b49f122c96cdd8ded58773` |
| 来源分支 / head | `codex/t08-subagents-memory` / `15dd75db9b3178773976874f17cd10b311993e46` |
| 变更规模 | 42 个文件，重点审查实现；四份新增大型回放做结构、哈希与关键路径校验 |

**结论：发现 1 个 P2 问题 R1：`check_links` 的结构化结果可能在传给模型前被截断。未发现 P0/P1 问题；当前固定教学样例及既有测试通过。建议在本 PR 内补齐 R1 的容量处理及回归测试。**

审查覆盖委派深度、并发、共享预算、失败与取消收尾、子任务只读边界、记忆审批与加载、CLI 参数、链接检查、课程与播放器集成、前五课回归。

**交接时的分支注意事项：**整理报告期间，共享 checkout 被其他操作切回了 `main`，当时 HEAD 为 `5430a7f`。本报告的 PR 验证结果针对 `15dd75d`，不代表当前 checkout 或未来修复提交已经通过。接手会话应先读取 PR 当前 head、检查工作区，再在对应 PR 分支或合适的隔离 checkout 上修改；保留其他会话的改动。

## 2. R1 — P2：链接检查结果被截断，尾部坏链无法送达模型

### 代码位置

以下行号均对应被审查的 `15dd75d`：

| 位置 | 相关行为 |
| --- | --- |
| `packages/runtime/src/tools/links.ts:37` | 允许累计最多 1,000 条链接结果 |
| `packages/runtime/src/tools/links.ts:55-57` | 将完整结果直接序列化为 JSON 字符串返回 |
| `packages/runtime/src/tools/registry.ts:23-30` | 工具输出最多 16,384 个 UTF-8 字节，超出后保留前缀并追加截断标记 |
| `packages/runtime/src/tools/registry.ts:64-70` | 截断后的内容仍以 `isError: false` 返回 |
| `packages/core/src/context.ts:4,74-75` | 下一轮请求准备时，单条工具正文还会截到 8,192 个 JavaScript 字符 |

### 根因与影响

`check_links` 返回一个结构化 JSON 数组，但没有在返回前处理两层通用文本截断限制。输入文件和链接数可以合法，输出却已经超出完整返回的容量。

结果包括：尾部链接状态缺失、原本有效的 JSON 被截成不可解析的文本、工具执行事件仍标为成功。工具参数只有 `files`，没有获取同一文件剩余结果的分页入口，因此只把多个文件拆成单文件调用也不能解决问题。

两层截断都有明确标记，本报告不将它描述为静默漏报，也不声称模型必然会错误宣布全部通过。问题是调用方无法可靠获得一次完整的结构化检查结果。当前两条链接的固定教学样例不受影响。

### 已验证证据 A：实际工具执行路径

在 PR head 上，通过真实的 `checkMarkdownLinks`、`createLinkTool`、`createPolicyExecutor` 和工具注册表复现：

| 指标 | 实际观察 |
| --- | --- |
| Markdown 输入 | 6,011 字节，399 条有效链接，最后一条为坏链 |
| 底层检查结果 | 400 条，正确发现 `last-missing.md` |
| 传回的工具正文 | 16,384 字节，包含 `[输出已截断：仅展示工具结果开头。]` |
| 最后一条坏链是否送达 | 否 |
| 工具结果的 `isError` | `false` |
| 工具正文能否被 `JSON.parse` | 否 |

保留的复现样本目录：`.verification/review-link-output-mhpPHQ/`。该目录是忽略的本地验证产物，其他机器上可重新生成。

### 补充证据 B：只修 16 KiB 上限仍不够

另用 `prepareContext` 对 180 条同形链接结果做独立复现：序列化结果为 9,372 个字符 / 字节，低于 16,384 字节，但下一轮工作集将工具正文截到 8,192 字符；最后一条坏链仍缺失，JSON 仍无法解析。

这项补充验证调用的是实际上下文处理函数，不是重新运行完整第六课 runtime。验证时 checkout 已回到 `main`；通过 `git diff 5430a7f..15dd75d -- packages/core/src/context.ts` 确认，本 PR 对该文件只新增 memory 来源的保留逻辑，两条基线的单条正文截断逻辑相同。

**因此，修复必须同时覆盖 UTF-8 字节上限和下一轮上下文的字符上限。仅避免注册表截断，会留下第二层同类故障。**

### 可重新运行的复现命令

在 PR 对应 checkout 的仓库根目录运行以下 PowerShell 命令。它只在 `.verification/` 创建样本，不修改课程样例或源文件，不访问网络，不调用真实模型。

```powershell
$repro = @'
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRecorder } from "./packages/runtime/src/trace/recorder.ts";
import { checkMarkdownLinks, createLinkTool } from "./packages/runtime/src/tools/links.ts";
import { createToolRegistry } from "./packages/runtime/src/tools/registry.ts";
import { createPolicyExecutor } from "./packages/runtime/src/policy/executor.ts";
import { prepareContext } from "./packages/core/src/context.ts";

await mkdir(".verification", { recursive: true });
const workspace = await mkdtemp(path.resolve(".verification/pr1-links-repro-"));
await writeFile(path.join(workspace, "ok.md"), "# OK\n");
const scope = {
  agentId: "main", parentAgentId: null, depth: 0,
  mode: "readonly", budget: { remaining: 40 },
};
const signal = new AbortController().signal;
const executor = createPolicyExecutor(createToolRegistry([createLinkTool(workspace)]), {
  workspace, recorder: createRecorder(),
  approval: { decide: async () => ({ decision: "deny", reason: "read only" }) },
});
const parseable = text => { try { JSON.parse(text); return true; } catch { return false; } };

for (const count of [400, 180]) {
  const markdown = "[valid](ok.md)\n".repeat(count - 1) + "[broken](last-missing.md)\n";
  await writeFile(path.join(workspace, "README.md"), markdown);
  const direct = await checkMarkdownLinks(workspace, ["README.md"]);
  const call = { id: `check-${count}`, name: "check_links", arguments: { files: ["README.md"] } };
  const result = await executor.execute(call, scope, signal);
  const changes = [];
  const messages = [
    { id: "system", role: "system", source: "instruction", content: "Only inspect links." },
    { id: "user", role: "user", source: "user", content: "Check README.md." },
    { id: "assistant", role: "assistant", source: "model", content: "", toolCalls: [call] },
    { id: "tool", role: "tool", source: "tool", toolCallId: call.id, content: result.content },
  ];
  const prepared = await prepareContext(messages, {
    tools: [], softLimit: 18000, hardLimit: 24000, keepTurns: 2,
    summarize: async () => "unused", onChange: strategy => changes.push(strategy),
  });
  const delivered = prepared.find(message => message.role === "tool").content;
  console.log(JSON.stringify({
    count, inputBytes: Buffer.byteLength(markdown), actualResults: direct.length,
    actualBroken: direct.filter(row => !row.exists).map(row => row.target),
    isError: result.isError, toolBytes: Buffer.byteLength(result.content),
    toolJsonValid: parseable(result.content), contextCharacters: delivered.length,
    contextJsonValid: parseable(delivered), lastBrokenDelivered: delivered.includes("last-missing.md"),
    changes, workspace,
  }));
}
'@
$repro | node --import tsx --input-type=module
```

修复前：400 条场景在注册表阶段截断；180 条场景的工具正文仍是完整 JSON，但上下文阶段截断。两者最终都无法完整交付结果。

## 3. 建议的最小修复范围

本次推荐采用**明确拒绝过大结构化结果**的最小方案，保留小结果的现有数组接口。分页可以作为未来功能，但不是修复本问题的必要条件。

1. 在 `createLinkTool().run()` 序列化结果后、返回给公共执行器前检查完整正文容量：UTF-8 字节数不得超过 `MAX_TOOL_OUTPUT_BYTES`，JavaScript 字符数不得超过 `MAX_TOOL_CONTENT_CHARACTERS`。等于上限可以返回，超过上限明确失败。
2. 超限时用现有 `ToolInputError` 路径返回简短错误，例如 `LINK_OUTPUT_LIMIT：链接检查结果超出完整返回上限，本次未返回完整结果。`，使工具结果为 `isError: true`。不得继续返回 JSON 前缀并标为成功。
3. 复用现有常量。`MAX_TOOL_CONTENT_CHARACTERS` 目前未由 `@harness/core` 的包入口导出；如运行时需要引用，增加对应 re-export，保持 runtime → core 的现有依赖方向。
4. 保留 `checkMarkdownLinks()` 的直接调用接口及小结果行为；保留全局 16 KiB / 8,192 字符限制、工作区边界与只读权限规则，不以放大全局限制来解决单个工具的结果问题。

主要修改点是 `packages/runtime/src/tools/links.ts` 和 `tests/runtime/links.test.ts`；共享常量可能涉及 `packages/core/src/index.ts`。测试使用真实临时 Markdown、工具执行器和上下文处理，不只单测新增判断表达式。

### 修复验收标准

- [ ] 普通少量链接继续返回可解析 JSON 数组，字段仍为 `file`、`target`、`exists`，坏链状态正确。
- [ ] 合法但无文件链接的 Markdown 继续返回 `[]`。
- [ ] 400 条复现不再以成功状态返回截断 JSON；按推荐方案应返回明确的超限错误。
- [ ] 180 条复现也被覆盖：不能在注册表阶段成功，随后在请求上下文中才破坏结果。
- [ ] 用多字节文件名覆盖“字符数未超限，但 UTF-8 字节数超限”，避免把字符数误当字节数。
- [ ] 小结果经过实际 `prepareContext` 后仍能解析，保留完整链接条目。
- [ ] 现有越界、编码、外部链接跳过、子任务只读、共享预算、成功/拒绝案例与前五课回归继续通过。

### 回放和哈希必须随源码同步

新增四份公开轨迹和第六课清单引用了 `links.ts` 等文件的 SHA-256。修改被引用源码后，应运行 `npm run capture:lesson-06`，更新以下四份轨迹及 `content/curriculum.json` 中的第六课来源；重新校验 Schema 和每项来源哈希。

- `lesson-06-scripted.json`
- `lesson-06-next-session.json`
- `repo-review-scripted.json`
- `repo-review-denied.json`

前五课的历史轨迹和课程标签保持原有内容。生成脚本使用 scripted 响应，不需要真实模型调用。

建议验证顺序：目标链接测试 → 全量测试、类型检查、lint → 重新捕获第六课回放并核对哈希 → 静态构建 → 浏览器回归。E2E 配置不自动启动服务器，需要先把本轮 `apps/web/out` 静态产物提供在 `http://127.0.0.1:4173/`。

```powershell
npm test -- tests/runtime/links.test.ts
npm test
npm run typecheck
npm run lint
npm run capture:lesson-06
npm run build:web
# 启动本轮静态产物的本地预览后：
npm run test:e2e -- tests/e2e/first-lesson.spec.ts
git diff --check
```

## 4. 原 PR 的实际验证结果

这些检查已在被审查的 `15dd75d` 上执行；它们不是未来修复提交的验收结果。

| 检查 | 结果 |
| --- | --- |
| `npm test` | 26 个测试文件、266 项通过 |
| `npm run typecheck` | 退出码 0 |
| `npm run lint` | 退出码 0 |
| `npm run build:web` | 构建和静态导出通过 |
| `npm run test:e2e -- tests/e2e/first-lesson.spec.ts` | 9 项通过，含第六课、前五课回归和 390px 移动端 |
| 课程清单和公开轨迹 | 6 课清单、10 份轨迹通过 Schema 与归属关系校验 |
| 新增轨迹来源 | 四份轨迹各 18 项源码哈希，共 72 项，匹配 |
| `vibe_audit` | 无机械审计 findings |
| `git diff --check 5430a7f..15dd75d` | 通过 |

构建与 E2E 首次遇到 Windows 沙箱 `spawn EPERM`，允许同一验证启动 worker 后通过。E2E 还曾因未启动 4173 预览服务而连接失败；使用刚构建的静态产物启动服务后，9 项全部通过。以上环境和准备步骤的失败没有列为 PR 业务缺陷。

## 5. 已声明限制：不纳入本次修复

以下行为经过检查或复现，但已有明确的课程范围说明，不作为 R1 以外的新缺陷要求接手会话修改：

- 同一状态目录的并发保存可能互相覆盖；课程明确说明这是本地教学存储，不是多进程数据库。
- 保存取消或失败后可能留下含记忆原文的 `.memory-*.tmp`；验证记录明确说明失败临时文件保留。
- 默认临时状态目录的分配早于本 PR，不能归类为本次引入的回归。
- 播放器右侧展示最近一次全局模型请求；检查某个子任务应选择该子任务的请求事件，课程已有说明。
- 固定源码版本、课程 Diff、完整内容包和发布验收属于后续任务；本次不扩展这些交付范围。

参考范围文件：`content/lessons/06-subagents-memory.mdx`、`docs/verification/2026-11-29-t08.md` 和已有实施计划的 T08/T09 分界。

## 6. 接手会话的交付要求

完成后给用户展示：R1 的源码差异、实际新增回归测试、两个容量限制的处理方式、四份回放及来源哈希的同步结果，以及每项验证命令的真实结果。说明任何未完成检查或环境限制。

本报告仅交接修复事实和验收要求；提交、推送、合并、部署及真实模型调用继续依用户在接手会话中的原始授权处理。

本轮审查使用了 `requesting-code-review` 的独立复核、`typescript-best-practices`、`systematic-debugging` 与 `verification-before-completion`；PR 数据和差异来自 `gh` / Git，机械差异审计使用 `vibecoding_kit.vibe_audit`，浏览器验证使用仓库 Playwright 用例。没有新增第三方审查插件。
