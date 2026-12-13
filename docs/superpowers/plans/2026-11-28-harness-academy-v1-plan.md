# Harness Academy V1 Implementation Plan

> **For agentic workers:** 用户已指定后续由 Codex 读取并执行；先阅读根目录 `CODEX_HANDOFF.md`。如当前环境提供 `executing-plans`，使用该技能；否则直接遵守本计划的测试、检查点与授权规则，不因缺少技能阻塞。由一个主执行者按任务顺序推进，不启动子 Agent、外部军师或多模型工作流。步骤使用 `- [ ]` 记录；只有取得验证证据后才能勾选。

**Goal:** 交付六课渐进式 Coding Agent 教程、两个完整案例与可静态部署到 GitHub Pages 的中文轨迹回放网站。

**Architecture:** 本地教学内核负责执行和录制，静态网站只读取经过校验的公开数据。模型、工具执行和回放分别测试；课程提交、文章、源码片段、Diff 与轨迹通过内容清单关联。

**Tech Stack:** TypeScript strict、npm workspaces、Next.js App Router 静态导出、React、MDX、Zod、Vitest、Playwright；真实模型使用可替换的 OpenAI 兼容 Adapter，不把其 SDK 类型泄漏到教学内核。

**Spec:** [第一版设计](../specs/2026-11-28-harness-academy-v1-design.md)。设计与本计划均为规划，不代表软件已完成。

## Global Constraints

- TypeScript 配置必须为 `"strict": true`，不得以 `any`、`@ts-ignore` 或关闭检查绕过类型错误。
- 用户可见文案与代码注释使用中文，标识符、命令和路径使用英文。
- 工具链基线为 Node.js `22.22.2`、npm `10.9.7`；实施时核实依赖兼容性并精确锁定版本，生成 `package-lock.json`。
- 网站只消费公开静态数据，不得导入本地执行运行时、模型 SDK 或密钥读取逻辑。
- 真实模型录制与确定性演示必须在界面和元数据中区分，不伪造运行、测试、计费或发布结果。
- 不自动提交、推送、删除、修改密钥或 CI/CD、公开发布；对应操作必须另获明确确认。
- 本次交付为设计、计划与会话交接；后续由用户指定的 Codex 单执行者按计划推进，不启动子 Agent、外部军师或多模型工作流。

---

## 0. 执行规则与拆分

本计划只维护一个任务序列，不额外初始化 OpenSpec 或再生成一份竞争计划。

整个项目分为三个可验收交付段，但必须按顺序推进：

| 交付段 | 任务 | 独立可验收结果 |
| --- | --- | --- |
| A：第一课纵向闭环 | T01—T03 | CLI 能运行、产生轨迹，静态网页能回放第一课 |
| B：六课渐进内核 | T04—T08 | 其余五课按顺序实现并保留独立代码里程碑 |
| C：完整内容与发布准备 | T09—T14 | 版本化内容、完整播放器、案例、静态与发布验收 |

### 授权门槛

- 实施开始前：用户审阅设计和计划，并明确要求实现。
- **课程历史门槛：** T01 结束需要保存基础提交；T03、T04、T05、T06、T07、T08 分别需要课程提交和标签。先展示摘要并请求本地 Git 授权；未授权则停在该点。可以一次获得限定为这些里程碑的授权，不包含推送。
- **真实模型门槛：** T12 真实录制需要用户自行提供环境变量和明确允许调用；不得读取或修改 `.env`，不默认使用当前助手的模型凭证。
- **发布门槛：** T14 的 CI/CD 修改、创建远程仓库、推送、公开部署各自需要明确授权。选择 GitHub Pages 不等于已经授权执行这些操作。
- 每个任务结束先验证，再列变更摘要；只有授权范围内才提交，英文提交信息附会话要求的署名。计划不包含自动提交命令。

### 检查顺序

每个任务均遵循：写失败测试 → 确认因目标行为未实现而失败 → 最小实现 → 目标测试通过 → 相关回归通过。依赖未装导致的模块错误只能作为引导工具链的失败，不能冒充行为测试红灯。

## 1. 目标文件结构

以下均是实施阶段拟创建的路径，目前不存在应用源码。

```text
apps/
  cli/src/main.ts                     # 参数、运行与录制入口
  web/
    app/layout.tsx
    app/page.tsx
    app/learn/[slug]/page.tsx
    app/playground/[traceId]/page.tsx
    app/cases/[caseId]/page.tsx
    app/diff/[lessonId]/page.tsx
    app/glossary/page.tsx
    app/about/page.tsx
    app/not-found.tsx
    components/player/                 # 事件、源码、上下文与控制
    lib/content.ts                     # 构建期本地内容读取
    lib/paths.ts                       # 原生静态资源前缀
    lib/trace-source.ts                 # 仅静态数据读取
    styles/globals.css
    next.config.ts
    mdx-components.tsx
    public/academy/                    # 已校验公开数据，不放原始录制
packages/
  contracts/src/{model,trace,curriculum,index}.ts
  core/src/{loop,context,replay,ports}.ts
  runtime/src/
    models/{scripted,openai-compatible}.ts
    tools/{files,registry,links}.ts
    policy/{workspace,approval,executor}.ts
    extensions/{planning,skills,hooks,delegate,memory}.ts
    trace/{recorder,redact,capture}.ts
    index.ts
content/
  curriculum.json
  cases.json
  glossary.json
  lessons/{01-minimal-loop,02-tools-events,03-permissions-planning,
           04-context-engineering,05-skills-hooks,06-subagents-memory}.mdx
  notes/                             # 作者讲解，不冒充模型输出
  skills/                            # 受审阅只读技能
examples/{hello-workspace,repo-review}/
scripts/{export-course,check-content,check-provenance,verify-course,
         serve-static,check-static}.ts
tests/{contracts,core,runtime,content,web,e2e,helpers}/
docs/{authoring,security,release-checklist}.md
```

各 workspace 使用 `@harness/contracts`、`@harness/core`、`@harness/runtime`、`@harness/cli`、`@harness/web`。源码通过明确 `exports` 暴露，回放纯函数单独从 `@harness/core/replay` 导出，网站不能导入 core 内部文件。

## 2. T01：建立工具链与可校验轨迹契约

**Files**
- Create: `package.json`、`package-lock.json`、`tsconfig.base.json`、`eslint.config.mjs`、`vitest.config.ts`、`.gitignore`。
- Create: 五个 workspace 的 `package.json`、`tsconfig.json`。
- Create: `packages/contracts/src/model.ts`、`trace.ts`、`curriculum.ts`、`index.ts`。
- Test: `tests/contracts/trace.test.ts`、`tests/helpers/trace.ts`。

**Interfaces**
- Consumes: 无业务前提。
- Produces: `parseTrace(input: unknown): PublicTrace`、`parseCurriculum(input: unknown): Curriculum`；本节所列全部 Zod 推导类型。
- Produces: `makeTrace(patch?: Partial<PublicTrace>): PublicTrace`，仅供测试使用，不作为发布轨迹。

- [x] **步骤 1：核实并安装兼容工具链。** 先执行以下只读命令，确认 `engines` 和 React peer 约束，再选择兼容稳定版本；不编造版本号。

```bash
node --version
npm --version
npm view next version engines peerDependencies --json
npm view @next/mdx version peerDependencies --json
npm view vitest version engines --json
npm view typescript version --json
```

创建 workspace 清单。安装时使用 `--save-exact`，将解析出的确切版本写入清单和锁文件；Next.js 与 `@next/mdx` 版本配套。根脚本必须包括：

```json
{
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc -b",
    "lint": "eslint .",
    "cli": "tsx apps/cli/src/main.ts",
    "test:e2e": "playwright test"
  }
}
```

`tsconfig.base.json` 使用 `strict: true`、`noUncheckedIndexedAccess: true`、`exactOptionalPropertyTypes: true`；各 workspace 通过 references 明确编译顺序。跨 package 不依赖只在编辑器生效的路径别名。

- [x] **步骤 2：固定模型与工具 Schema。** 以 Zod 为唯一类型来源，先写结构与解析测试。递归 JSON 的 TypeScript 类型用于约束 Zod，不允许任意函数进入工具参数。

```typescript
import { z } from "zod";

export type JsonValue = null | boolean | number | string | JsonValue[] |
  { [key: string]: JsonValue };
export const JsonSchema: z.ZodType<JsonValue> = z.lazy(() => z.union([
  z.null(), z.boolean(), z.number().finite(), z.string(),
  z.array(JsonSchema), z.record(z.string(), JsonSchema),
]));
export const JsonObjectSchema = z.record(z.string(), JsonSchema);
export const RunModeSchema = z.enum(["normal", "plan", "readonly"]);
export const RunStatusSchema = z.enum(["completed", "failed", "cancelled", "step-limit"]);
export const ToolCallSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), arguments: JsonObjectSchema,
}).strict();
export const MessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["system", "user", "assistant", "tool"]),
  content: z.string(),
  source: z.enum(["instruction", "user", "model", "tool", "skill", "memory", "summary"]),
  toolCalls: z.array(ToolCallSchema).optional(),
  toolCallId: z.string().optional(),
}).strict();
export const ToolDefinitionSchema = z.object({
  name: z.string().min(1), description: z.string(), inputSchema: JsonObjectSchema,
}).strict();
export const UsageSchema = z.object({
  source: z.enum(["reported", "estimated", "unknown"]),
  inputTokens: z.number().int().nonnegative().nullable(),
  outputTokens: z.number().int().nonnegative().nullable(),
}).strict();
export const SnapshotSchema = z.object({
  id: z.string().min(1), messages: z.array(MessageSchema),
  tools: z.array(ToolDefinitionSchema),
}).strict();
export const ApprovalSchema = z.object({
  id: z.string(), callId: z.string(), digest: z.string(),
  kind: z.enum(["tool", "plan", "memory"]), summary: z.string(),
}).strict();

export type ToolCall = z.infer<typeof ToolCallSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;
export type Usage = z.infer<typeof UsageSchema>;
export type Snapshot = z.infer<typeof SnapshotSchema>;
export type ApprovalRequest = z.infer<typeof ApprovalSchema>;
export type RunMode = z.infer<typeof RunModeSchema>;
export type RunStatus = z.infer<typeof RunStatusSchema>;
```

- [x] **步骤 3：定义事件判别联合与轨迹。** 每种 payload 使用严格对象；不能用一个 `Record<string, unknown>` 承载所有事件。事件名与字段如下，后续任务不得另起同义名称。

| `type` | payload 字段及类型 |
| --- | --- |
| `run.started` | `input: string; mode: RunMode` |
| `model.requested` | `requestId: string; snapshotId: string; purpose: "task" \| "summary"` |
| `model.responded` | `requestId: string; message: Message; usage: Usage; finish: "complete" \| "tools" \| "refusal" \| "limit"` |
| `tool.requested` | `call: ToolCall` |
| `approval.requested` | `approval: ApprovalRequest` |
| `approval.resolved` | `approvalId: string; digest: string; decision: "allow" \| "deny"; reason: string` |
| `tool.finished` | `callId: string; content: string; isError: boolean; denied: boolean` |
| `plan.updated` | `planId: string; items: string[]; status: "draft" \| "approved" \| "rejected"` |
| `context.changed` | `strategy: "truncate" \| "clear" \| "summarize"; beforeSnapshotId: string; afterSnapshotId: string` |
| `skill.loaded` | `name: string; messageId: string` |
| `hook.resolved` | `hookId: string; callId: string; decision: "allow" \| "deny"; reason: string` |
| `agent.started` | `childId: string; task: string` |
| `agent.finished` | `childId: string; status: RunStatus; content: string` |
| `memory.updated` | `proposalId: string; status: "proposed" \| "accepted" \| "rejected"; text: string` |
| `run.finished` | `status: RunStatus; content: string; code: string \| null` |

共用 envelope：`id: string`、`seq: 正整数`、`agentId: string`、`parentAgentId: string | null`、`atMs: 非负整数`、`anchorId: string | null`。采用 `z.discriminatedUnion("type", [...])`，各分支 `EnvelopeSchema.extend({ type: z.literal(...), payload: ... })`。

`PublicTrace` 结构固定为：

```typescript
export interface PublicTraceShape {
  schemaVersion: "1";
  id: string;
  lessonId: string;
  title: string;
  capture: {
    mode: "scripted" | "live";
    recordedAt: string;
    modelLabel: string;
    sanitized: true;
  };
  source:
    | { kind: "draft"; files: { path: string; sha256: string }[] }
    | { kind: "pinned"; tag: string; commit: string; files: { path: string; sha256: string }[] };
  snapshots: Snapshot[];
  anchors: Record<string, { path: string; startLine: number; endLine: number }>;
  events: TraceEvent[];
}
```

上述结构用 Schema 实现，实际导出 `PublicTrace = z.infer<typeof PublicTraceSchema>`；`TraceEvent` 同理从事件 Schema 推导。`draft` 只用于开发，不伪造 SHA；发布检查拒绝所有 draft。

`parseTrace()` 除结构外检查：seq 连续、ID 唯一、时间非递减、快照引用存在、请求/响应关联、工具调用/结果一一对应、审批关联、Agent 父子关系和根运行终止。中断运行也必须有终止状态；不完整录制不作为可播放公共数据。

- [x] **步骤 4：写下并运行行为测试。** `makeTrace()` 构造一个仅含主 Agent 开始/结束事件的合法测试轨迹，`source.kind = "draft"`、空快照与锚点；其余字段填合法固定值，不访问 Git。

```typescript
import { describe, expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import { makeTrace } from "../helpers/trace";

describe("轨迹契约", () => {
  it("拒绝未知版本", () => {
    expect(() => parseTrace({ ...makeTrace(), schemaVersion: "999" })).toThrow();
  });
  it("拒绝重复事件编号", () => {
    const trace = makeTrace();
    const first = trace.events[0];
    const second = trace.events[1];
    if (!first || !second) throw new Error("测试轨迹缺失");
    expect(() => parseTrace({ ...trace, events: [first, { ...second, seq: first.seq }] })).toThrow();
  });
});
```

Run: `npm test -- tests/contracts/trace.test.ts`。先确认失败来自解析行为缺失，再补齐验证。另加悬空快照、悬空工具结果、非法父 Agent、非终止轨迹测试。

- [x] **步骤 5：建立内容清单 Schema。** `Curriculum` 为 `{ version: "1", lessons: Lesson[], cases: CaseEntry[] }`。`Lesson` 包含 `id, slug, title, description, order, prerequisites: string[], articlePath, codeRef: PublicTrace["source"], traceIds: string[], diffPath`；`CaseEntry` 包含 `id,title,description,lessonId,liveTraceId: string | null,scriptedTraceId`。校验唯一 ID/slug、前置引用和路径不含 `..`。
- [x] **步骤 6：运行 `npm run typecheck && npm run lint && npm test`。** 记录输出并停止请求基础 Git 里程碑授权；获授权后基础标签为 `course-v1-base`。

**完成条件：** 契约可运行验证、工具链可从锁文件安装；尚未出现模型网络调用或发布配置。

**执行记录（2026-11-28）：** 本地实现与验证完成。根目录 typecheck、lint、80 项测试通过；干净目录离线 `npm ci` 安装 276 个包后，同一份源码的 typecheck、lint 与 80 项测试再次全部通过。锁文件 SHA-256 与验证副本一致。依赖版本、红绿验证与环境修复见 [T01 验证记录](../../verification/2026-11-28-t01.md)。

- [x] **基础 Git 里程碑：已获授权并验证。** 本地 Git 初始化完成，基础提交为 `5bf5a03ff394e9ae4e0acf6019a54337c2dc0760`，`course-v1-base` 指向同一提交；提交前 typecheck、lint、80 项测试通过，提交后工作区干净。此后开始 T02。

## 3. T02：第一课——本地循环、只读工具与模型 seam

**Files**
- Create: `packages/core/src/ports.ts`、`loop.ts`、`index.ts`（明确导出对外 Interface）。
- Create: `packages/runtime/src/models/scripted.ts`、`openai-compatible.ts`、`tools/files.ts`、`policy/workspace.ts`、`trace/recorder.ts`、`index.ts`。
- Create: `apps/cli/src/main.ts`、`examples/hello-workspace/request.md`。
- Test: `tests/core/loop.test.ts`、`tests/runtime/workspace.test.ts`、`models.test.ts`。

**Interfaces**

```typescript
export interface ModelRequest {
  messages: readonly Message[];
  tools: readonly ToolDefinition[];
  purpose: "task" | "summary";
}
export interface ModelResponse {
  message: Message;
  usage: Usage;
  finish: "complete" | "tools" | "refusal" | "limit";
}
export interface ModelPort {
  complete(request: ModelRequest, signal: AbortSignal): Promise<ModelResponse>;
}
export interface RunScope {
  agentId: string;
  parentAgentId: string | null;
  depth: number;
  mode: RunMode;
  budget: { remaining: number };
}
export interface ToolResult {
  callId: string; content: string; isError: boolean; denied: boolean;
}
export interface ToolExecutor {
  definitions(): readonly ToolDefinition[];
  execute(call: ToolCall, scope: RunScope, signal: AbortSignal): Promise<ToolResult>;
}
export interface EventContext {
  agentId: string; parentAgentId: string | null; anchorId: string | null;
}
export interface RecordedRun { events: TraceEvent[]; snapshots: Snapshot[] }
export interface TraceRecorder {
  emit<T extends TraceEvent["type"]>(
    type: T,
    payload: Extract<TraceEvent, { type: T }>["payload"],
    context: EventContext,
  ): void;
  snapshot(snapshot: Snapshot): void;
  read(): RecordedRun;
}
export interface ApprovalPort {
  decide(request: ApprovalRequest, signal: AbortSignal): Promise<{
    decision: "allow" | "deny"; reason: string;
  }>;
}
export interface RunDependencies {
  model: ModelPort;
  tools: ToolExecutor;
  recorder: TraceRecorder;
  scope: RunScope;
  signal: AbortSignal;
  maxSteps: number;
  prepare?: (messages: readonly Message[]) => Promise<readonly Message[]>;
}
export interface RunResult {
  status: RunStatus; content: string; code: string | null; messages: Message[];
}
export function runAgent(input: string, deps: RunDependencies): Promise<RunResult>;
```

其他输出：
- `createScriptedModel(responses: readonly ModelResponse[]): ModelPort`，按调用顺序消费，不自动产生假成功回答。
- `createRecorder(clock?: () => number): TraceRecorder`，内部 ID 工厂与单调 seq；`read()` 深拷贝，不泄漏可变引用。
- `createRuntime(options: RuntimeOptions): Runtime`，其中 `RuntimeOptions = {workspace: string; stateDir: string; lessonId: string; model: ModelPort; approval?: ApprovalPort; signal?: AbortSignal}`，`Runtime = {run(input: string, mode?: RunMode): Promise<RunResult>; recording(): RecordedRun}`。`ApprovalPort` 在本节先定义，T05 接入实际审批；此前不提供写工具。
- `createLiveModel(config: LiveModelConfig): ModelPort`，`LiveModelConfig = {baseURL: string; model: string; apiKey: string; fetch?: typeof globalThis.fetch}`。

- [x] **步骤 1：写循环行为测试。** 用内联模型与执行器，不依赖尚未实现的磁盘工具。

```typescript
import { expect, it } from "vitest";
import { runAgent } from "@harness/core";
import { createRecorder } from "@harness/runtime";
import type { ModelPort } from "@harness/core";

it("把工具结果传回下一轮请求", async () => {
  let calls = 0;
  const model: ModelPort = {
    async complete(request) {
      calls += 1;
      if (calls === 1) return {
        message: { id: "m1", role: "assistant", source: "model", content: "",
          toolCalls: [{ id: "c1", name: "read_file", arguments: { path: "request.md" } }] },
        usage: { source: "unknown", inputTokens: null, outputTokens: null }, finish: "tools",
      };
      expect(request.messages).toContainEqual(expect.objectContaining({
        role: "tool", toolCallId: "c1", content: "请生成问候文件",
      }));
      return {
        message: { id: "m2", role: "assistant", source: "model", content: "已读需求" },
        usage: { source: "unknown", inputTokens: null, outputTokens: null }, finish: "complete",
      };
    },
  };
  const result = await runAgent("读取需求", {
    model, recorder: createRecorder(), maxSteps: 20,
    signal: new AbortController().signal,
    scope: { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } },
    tools: {
      definitions: () => [{ name: "read_file", description: "读文件", inputSchema: { type: "object" } }],
      execute: async call => ({ callId: call.id, content: "请生成问候文件", isError: false, denied: false }),
    },
  });
  expect(result.status).toBe("completed");
  expect(calls).toBe(2);
});
```

Run: `npm test -- tests/core/loop.test.ts`，确认目标行为红灯。

- [x] **步骤 2：实现循环与最小记录。** 每次请求前克隆快照，记录请求和响应；工具逐个执行，写回正确 `toolCallId`；`refusal`、`limit`、异常、取消、预算耗尽均写终止事件。`scope.budget.remaining` 在每次模型请求前减一。`prepare` 从本课起保留默认恒等行为，T06 才启用压缩。

```typescript
if (deps.signal.aborted) {
  return finish("cancelled", "任务已取消", "CANCELLED");
}
if (deps.scope.budget.remaining <= 0) {
  return finish("step-limit", "达到模型调用预算", "REQUEST_BUDGET");
}
deps.scope.budget.remaining -= 1;
```

`finish` 是 `loop.ts` 内部函数，统一记录 `run.finished` 并返回 `RunResult`，不能让某个异常分支漏终止事件。模型超时由 Adapter 处理；同一个工具调用 ID 只执行一次。

从本任务起在源码加入 `// @anchor model-request：发出模型请求` 与 `// @anchor tool-execute：执行受控工具` 等稳定标记，供 T09 从旧版本提取；不能到最终版本才补标记并假定旧标签也有。

- [x] **步骤 3：实现工作区读工具。** `resolveWorkspacePath(root: string, relative: string, access: "read" | "write"): Promise<string>` 只接受相对路径，校验 `realpath` 后仍位于真实 root。`write` 参数先用于路径测试，写工具到 T05 才登记。文件超过 256 KiB 返回 `FILE_TOO_LARGE`，输出超过 16 KiB 明确截断。创建测试专用临时目录，不读用户真实文档。

- [x] **步骤 4：实现真实模型 Adapter，但只用 stub 测试。** Node 侧使用官方 `openai` SDK，可配置 OpenAI 兼容 endpoint；SDK 类型留在 Adapter 文件。将标准化消息映射为 SDK 消息，`tool` 保留 `tool_call_id`，assistant 工具调用保留 ID 与 JSON 参数，完整映射拒绝、长度终止和缺失 usage。工具参数必须先 `JSON.parse` 再按工具 Schema 检查，不能匹配原始字符串。

初始化固定 `timeout: 30_000`、`maxRetries: 2`，传入 `AbortSignal`。只从 CLI 读取 `MODEL_BASE_URL`、`MODEL_ID`、`MODEL_API_KEY`；任一缺失时拒绝 `--model live`，不回退到测试凭证或默认收费模型。`LiveModelConfig.fetch` 注入本地 HTTP stub，测试超时、429、拒绝、错误 JSON 与多工具结果配对，测试不访问外网。

官方依据：[SDK README](https://github.com/openai/openai-node#readme)、[Chat Completions](https://platform.openai.com/docs/api-reference/chat)。不把 OpenAI 兼容等同于所有供应商能力一致。

- [x] **步骤 5：实现 CLI 与脚本模型。** `main(argv: readonly string[]): Promise<number>` 解析 `run --lesson --workspace --model scripted|live`，缺少参数显示中文帮助。默认 scripted，只有显式 live 才创建 SDK Client。例：

```bash
npm run cli -- run --lesson lesson-01 --workspace ./examples/hello-workspace --model scripted
npm test -- tests/core/loop.test.ts tests/runtime/workspace.test.ts tests/runtime/models.test.ts
npm run typecheck
```

输出需显示模型模式、读取路径、工具结果与完成状态。第一课不能出现写入工具。

从第一课就提供 `run --record <new-private-file>`，将 `Runtime.recording()`、模式、时间和案例 ID 写到仓库外的新文件，使用独占创建，拒绝覆盖。后续每课都保留该参数；T12 必须通过对应标签自己的 CLI 录制，不能用最终运行时伪装旧版。`--case <caseId>` 随案例落地逐步加入：T05 加 `hello-workspace`，T08 加 `repo-review`。

**完成条件：** 离线运行可见完整循环，拒绝/超时/越界可测；无真实模型调用。

**执行记录（2026-11-28）：** 134 项测试、typecheck、lint 及实际离线 CLI 全部通过，见 [T02 验证记录](../../verification/2026-11-28-t02.md)。继续 T03，尚未创建课程提交或标签。

## 4. T03：第一课静态网页纵向闭环

**Files**
- Create: `apps/web/next.config.ts`、`app/layout.tsx`、`app/page.tsx`、`app/learn/[slug]/page.tsx`、`app/playground/[traceId]/page.tsx`、`styles/globals.css`。
- Create: `apps/web/lib/paths.ts`、`content.ts`、`trace-source.ts`。
- Create: `packages/core/src/replay.ts`、`apps/web/components/player/TracePlayer.tsx`。
- Create: `content/curriculum.json`、`content/lessons/01-minimal-loop.mdx`。
- Test: `tests/core/replay.test.ts`、`tests/web/paths.test.ts`、`tests/e2e/first-lesson.spec.ts`。

**Interfaces**
- `assetPath(path: string, basePath?: string): string`，只接受 `/` 开头的本地资源路径；缺省读取构建期前缀。
- `TraceSource = {load(traceId: string, signal: AbortSignal): Promise<PublicTrace>}`，`createStaticTraceSource(basePath: string): TraceSource`。
- `projectTrace(trace: PublicTrace, step: number): ReplayState`，step 为内部 0-based；`ReplayState = {step:number; activeAgentId:string; visibleEvents:TraceEvent[]; snapshotId:string|null; lastContent:string; status:"idle"|RunStatus}`。
- `loadCurriculum(): Promise<Curriculum>` 与 `loadLesson(slug: string): Promise<{lesson: Lesson; body: string}>` 仅在构建期读取本地文件。

- [x] **步骤 1：先测路径与投影，不连接模型。**

```typescript
import { expect, it } from "vitest";
import { assetPath } from "../../apps/web/lib/paths";
import { projectTrace } from "@harness/core/replay";
import { makeTrace } from "../helpers/trace";

it("只添加一次静态资源子路径", () => {
  expect(assetPath("/academy/traces/a.json", "/harness-academy"))
    .toBe("/harness-academy/academy/traces/a.json");
  expect(assetPath("/academy/traces/a.json", "")).toBe("/academy/traces/a.json");
});
it("回退的状态不受先前快进影响", () => {
  const trace = makeTrace();
  const before = projectTrace(trace, 0);
  projectTrace(trace, 1);
  expect(projectTrace(trace, 0)).toEqual(before);
});
```

Run: `npm test -- tests/core/replay.test.ts tests/web/paths.test.ts`，确认红灯。

- [x] **步骤 2：实现静态配置和第一课路由。** 使用设计中的 `output: "export"`、`trailingSlash: true`、`basePath` 和无服务器图片优化。课程/回放路径 `generateStaticParams()` 从清单枚举。所有 `Link href` 使用不含 basePath 的页面路径；只有原生资源使用 `assetPath`。

```typescript
export const dynamicParams = false;
export async function generateStaticParams() {
  const curriculum = await loadCurriculum();
  return curriculum.lessons.map(lesson => ({ slug: lesson.slug }));
}
```

- [x] **步骤 3：将 T02 的实际记录导出成 draft 演示。** 先人工确认演示数据不含宿主路径和秘密，再写入 `public/academy/traces/lesson-01-scripted.json`。元数据用 `source.kind = "draft"`，页面显示“开发预览”。不手工补不存在的模型行为或 SHA。
- [x] **步骤 4：实现最小可用播放器。** 本任务提供事件列表、前后一步、播放/暂停、当前模型请求上下文；React 只管理本地索引，核心状态由 `projectTrace` 重算。原始文本用 JSX 文本节点展示，禁止 `dangerouslySetInnerHTML`。
- [x] **步骤 5：通过静态浏览器测试。** T13 将完善通用静态服务器；本任务先使用只读静态预览工具挂载 `out/`。测试从首页进入第一课与回放、观察工具结果、后退状态一致；不使用 Next dev 通过就替代静态验收。

```typescript
import { test, expect } from "@playwright/test";

test("第一课可以打开并单步回放", async ({ page }) => {
  await page.goto("/learn/minimal-loop/");
  await expect(page.getByRole("heading", { name: /最小/ }).first()).toBeVisible();
  await page.getByRole("link", { name: "查看运行回放" }).click();
  await expect(page.getByText("确定性演示", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page.getByTestId("step-position")).toHaveText(/^2\s*\//);
});
```

- [x] **步骤 6：检查第一课源码、文章、CLI、draft 轨迹并展示摘要。** 用户已授权并保存 `course-v1-01 → 4922e79`。标签保存可运行代码，最终固定 SHA 的网站包由 T09 生成。

**执行记录（2026-11-28）：** T03 的静态网站构建、第一课真实 scripted 轨迹、播放器和本地浏览器验收完成；根目录 157 项测试、typecheck、lint 通过，静态页面与动态 RSC 分段资源返回 200。最初 Playwright worker 受 Windows 沙箱进程权限限制，使用同一静态构建的浏览器逐项验收，详见 [T03 验证记录](../../verification/2026-11-28-t03.md)。后续在受控权限下已跑通第一课 Playwright 回归；用户已授权保存本地 `course-v1-01`。

**完成条件：** 第一课已经是一条真实可验收纵向链路，不是只有视觉壳。

## 5. T04：第二课——工具注册表与稳定记录器

**Files**
- Create: `packages/runtime/src/tools/registry.ts`、`tests/runtime/registry.test.ts`。
- Modify: `packages/runtime/src/trace/recorder.ts`、`tools/files.ts`、`index.ts`。
- Create: `content/lessons/02-tools-events.mdx`、第二课脚本响应数据。

**Interfaces**
- `RuntimeTool = {definition: ToolDefinition; effect:"read"|"write"; parse(input: unknown): Record<string,JsonValue>; run(args: Record<string,JsonValue>, scope: RunScope, signal: AbortSignal): Promise<string>}`。
- `createToolRegistry(tools: readonly RuntimeTool[]): {definitions(): ToolDefinition[]; get(name: string): RuntimeTool | undefined}`。
- 受控 `ToolExecutor.execute` 的 Interface 不变；本课仅登记 `read_file`、`list_dir`。

- [x] **步骤 1：写注册与参数失败测试。**

```typescript
import { expect, it } from "vitest";
import { createToolRegistry } from "@harness/runtime";

it("拒绝同名工具，避免后注册者覆盖", () => {
  const tool = {
    definition: { name: "read_file", description: "读取", inputSchema: { type: "object" } },
    effect: "read" as const,
    parse: () => ({}), run: async () => "内容",
  };
  expect(() => createToolRegistry([tool, tool])).toThrow(/重复/);
});
```

Run: `npm test -- tests/runtime/registry.test.ts`。另测执行器接到未知工具、参数类型错误、工具抛异常后，均返回原 callId 的 `isError:true` 结果。

- [x] **步骤 2：实现注册表和唯一执行入口。** 按 Schema 解析参数，再运行 handler；不从模型参数中获取任意 handler 名称或动态 import。记录 `tool.requested` 与一次 `tool.finished`，工具输出最大 16 KiB。
- [x] **步骤 3：验证快照深拷贝。** 给记录器存入一个快照后修改原数组，`recorder.read()` 中的原请求必须不变；记录器 `emit` 内部生成全局 seq，外部不能自报 seq。

```typescript
const recorder = createRecorder(() => 0);
const snapshot = { id: "s1", messages: [{ id: "u1", role: "user" as const,
  source: "user" as const, content: "原文" }], tools: [] };
recorder.snapshot(snapshot);
snapshot.messages[0]!.content = "修改后";
expect(recorder.read().snapshots[0]?.messages[0]?.content).toBe("原文");
```

本例的非空断言仅用于明确构造的测试输入；生产实现不依赖断言掩盖缺失数据。

- [x] **步骤 4：完成第二课文章、短演示与第一课回归。** 在网页解释标准化事件和供应商响应的差异，源码锚点为语义位置，不声称逐行调试。
- [x] **步骤 5：运行目标测试、CLI 和网页测试，展示课程增量。** 验证已通过并获用户授权；本地保存 `course-v1-02` 后继续下一课，不推送。

**执行记录（2026-11-28）：** T04 实现与验证已完成：注册表拒绝重复名称，工具参数与 handler 错误均保留调用 ID，未知工具返回配对错误，输出上限为 16 KiB；记录器的全局序号、快照隔离与读取副本由既有实现及回归测试验证。第二课仅开放 `read_file`、`list_dir`，生成的 scripted 轨迹通过 Schema 并在静态页面回放。全量 163 项测试、typecheck、lint、Next 静态构建、5 项 Playwright 测试及实际 lesson-02 CLI 均通过，详见 [T04 验证记录](../../verification/2026-11-28-t04.md)。用户已授权本地保存课程版本；`course-v1-01` 指向 T03 提交，T04 提交保存为 `course-v1-02`。没有推送；此检查点之后继续 T05。

**完成条件：** 工具与结果严格关联，错误不丢失，记录器不受后续 mutation 影响。

## 6. T05：第三课——权限、写文件与计划

**Files**
- Create: `packages/runtime/src/policy/approval.ts`、`executor.ts`、`extensions/planning.ts`。
- Modify: `tools/files.ts`、`index.ts`、`apps/cli/src/main.ts`。
- Create: `content/lessons/03-permissions-planning.mdx`。
- Test: `tests/runtime/permissions.test.ts`、`planning.test.ts`。

**Interfaces**
- `ApprovalPort = {decide(request: ApprovalRequest, signal: AbortSignal): Promise<{decision:"allow"|"deny"; reason:string}>}`。
- `createPolicyExecutor(registry, options): ToolExecutor`，options 为 `{workspace:string; approval:ApprovalPort; recorder:TraceRecorder}`，registry 使用 T04 输出类型。
- `approvalDigest(call: ToolCall, scope: RunScope, workspace: string): string`，深度排序 JSON 键后计算 SHA-256。
- `createPlanningTools(scope: RunScope, approval: ApprovalPort, recorder: TraceRecorder, workspace: string): RuntimeTool[]`，提供 `update_plan` 与 `submit_plan`。实施时补充工作区参数，将计划审批同样绑定真实工作区；`RuntimeTool.run` 增加第四个 `Readonly<ToolCall>` 参数，使计划审批关联真实调用 ID，既有三参数 handler 仍可使用。

- [x] **步骤 1：先测试计划模式禁止写入，审批也不能越过。**

```typescript
import { expect, it, vi } from "vitest";
import { mkdtemp, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRuntime, createScriptedModel } from "@harness/runtime";

it("计划模式不执行写文件且不询问放行", async () => {
  const root = await mkdtemp(join(tmpdir(), "academy-policy-"));
  const decide = vi.fn(async () => ({ decision: "allow" as const, reason: "测试允许" }));
  const runtime = createRuntime({
    workspace: root, stateDir: `${root}-state`, lessonId: "lesson-03", approval: { decide },
    model: createScriptedModel([
      { message: { id: "m1", role: "assistant", source: "model", content: "",
          toolCalls: [{ id: "c1", name: "write_file", arguments: { path: "x.txt", content: "x" } }] },
        usage: { source: "unknown", inputTokens: null, outputTokens: null }, finish: "tools" },
      { message: { id: "m2", role: "assistant", source: "model", content: "当前只读" },
        usage: { source: "unknown", inputTokens: null, outputTokens: null }, finish: "complete" },
    ]),
  });
  await runtime.run("先调查", "plan");
  await expect(access(join(root, "x.txt"))).rejects.toThrow();
  expect(decide).not.toHaveBeenCalled();
});
```

Run: `npm test -- tests/runtime/permissions.test.ts`，确认预期行为失败后再接写工具。

- [x] **步骤 2：实现策略顺序。** 输入校验 → 工作区与只读硬限制 → 受控 before hook（T07 接入）→ 需要时审批 → 再检查绑定摘要及路径 → 执行 → 记录结果。审批记录不能被第二个调用 ID 或变更后的参数使用。拒绝缓存另按“不含 callId 的工具名、规范化参数、模式、工作区”指纹记录，防止模型换调用 ID 自动重试；新的用户任务才重置缓存。
- [x] **步骤 3：实现计划工具与写入。** 计划审批展示完整条目；批准后 scope.mode 改为 normal，但写文件仍询问。拒绝计划保留 plan 模式。写入前展示相对路径和内容，不以模型自述代替真实参数。
- [x] **步骤 4：扩展拒绝与路径测试。** 覆盖 `../`、绝对路径、符号链接/Windows junction、写入父路径越界、读写文件大小上限、审批超时、非交互拒绝、取消与同调用重放。临时测试目录保留并输出位置，不自动删除。
- [x] **步骤 5：CLI 接入终端确认。** 非 TTY 不读 stdin，默认 deny；允许 scripted 案例提供显式测试审批 Adapter，真实模型运行不能偷偷复用它。
- [x] **步骤 6：完成第三课、hello 案例确定性流程与 `--case hello-workspace` CLI 路径。** 实现、文章、成功/拒绝回放及验证已完成；用户于 2026-11-29 明确授权本地提交和 `course-v1-03` 标签。案例输入、脚本响应、演示审批和固定预期已具备，`--model live` 使用交互审批而非脚本审批；保存并核对里程碑后继续 T06，不推送。

**执行记录（2026-11-28）：** 全量 191 项测试、typecheck、lint、最终 Next 静态构建和 6 项 Playwright 用例通过。真实 CLI 允许分支写入并读回固定文件、退出 0；拒绝分支退出 1 且未创建 `hello.ts`。公开轨迹记录了 30 个成功事件和 26 个拒绝事件，仍为 scripted / draft 来源。修复了 Windows 追加句柄无法截断、审批取消后事件顺序及工具拒绝标记、修改需求后固定脚本错误完成等问题，并由测试覆盖。没有调用真实模型、推送或发布，预览服务已停止。详见 [T05 验证记录](../../verification/2026-11-28-t05.md)。

**完成条件：** 计划与具体工具审批清楚分开，拒绝不会产生写入或自动同操作重试。

## 7. T06：第四课——上下文工程

**Files**
- Create: `packages/core/src/context.ts`、`tests/core/context.test.ts`。
- Modify: `packages/runtime/src/index.ts`、`packages/core/src/loop.ts`。
- Create: `content/lessons/04-context-engineering.mdx`。

**Interfaces**
- `measureCharacters(messages: readonly Message[], tools: readonly ToolDefinition[]): number`。
- `truncateToolContent(content: string, limit: number): string`。
- `prepareContext(messages: readonly Message[], options: ContextOptions): Promise<Message[]>`。
- `ContextOptions = {tools:readonly ToolDefinition[]; softLimit:number; hardLimit:number; keepTurns:number; summarize:(messages:readonly Message[])=>Promise<string>; onChange:(strategy:"truncate"|"clear"|"summarize", before:readonly Message[], after:readonly Message[])=>void}`。

- [x] **步骤 1：先测不变性与配对。**

```typescript
import { expect, it } from "vitest";
import { prepareContext } from "@harness/core";
import type { Message } from "@harness/contracts";

it("摘要不修改原历史且保留最近调用结果组", async () => {
  const messages: Message[] = [
    { id: "s", role: "system", source: "instruction", content: "工作区规则" },
    { id: "u0", role: "user", source: "user", content: "旧任务".repeat(3000) },
    { id: "a0", role: "assistant", source: "model", content: "旧回答" },
    { id: "u1", role: "user", source: "user", content: "新任务" },
    { id: "a1", role: "assistant", source: "model", content: "",
      toolCalls: [{ id: "c1", name: "read_file", arguments: { path: "x" } }] },
    { id: "t1", role: "tool", source: "tool", toolCallId: "c1", content: "结果" },
  ];
  const original = structuredClone(messages);
  const after = await prepareContext(messages, {
    tools: [], softLimit: 2000, hardLimit: 2500, keepTurns: 1,
    summarize: async () => "此前已完成旧任务", onChange: () => {},
  });
  expect(messages).toEqual(original);
  expect(after).toContainEqual(expect.objectContaining({ id: "a1" }));
  expect(after).toContainEqual(expect.objectContaining({ toolCallId: "c1" }));
  expect(after.some(message => message.source === "summary")).toBe(true);
});
```

Run: `npm test -- tests/core/context.test.ts`。本例旧消息明显超过 2,500 字符，保留消息和摘要低于该值；另写测试验证“必要上下文本身已超限”返回 `CONTEXT_LIMIT`，不能为让本例通过而删除必要内容。

- [x] **步骤 2：实现三层处理。** 先限制单条工具结果，再在 18,000 字符后清理最近两轮以外的旧结果，24,000 字符后对旧完整轮次摘要；保留 system、skill 来源和最近两轮完整消息组。`measureCharacters` 将工具定义也计入预算。
- [x] **步骤 3：处理不可压缩情况。** 无旧轮次可摘要或保留部分仍超限时返回 `CONTEXT_LIMIT`，只做一次摘要，不循环烧模型。生产默认 `keepTurns:2`，测试可用 1。
- [x] **步骤 4：把摘要作为有预算的模型请求。** 共享 T02 的 budget 和取消信号，记录 `purpose:"summary"`。before/after 各存不可变快照，`context.changed` 指向它们；真实模型请求快照不被回写。
- [x] **步骤 5：加入大工具输出、摘要失败、取消、工具配对和技能保留测试。** 更新第四课，运行核心与 CLI 回归，授权后记录 `course-v1-04`。

  实现与验证已于 2026-11-29 完成：219 项测试、typecheck、lint、静态导出、实际只读 CLI 与 7 项浏览器回归通过。T06 已按授权保存为 `6c3802d` / `course-v1-04`，main 与课程标签已同步私人仓库并核对远端 SHA。完整证据见 [T06 验证记录](../../verification/2026-11-29-t06.md)。随后开始 T07。

**完成条件：** 能解释历史与请求的区别；char 预算不伪装为 token 数字。

## 8. T07：第五课——Skills 与 Hooks

**Files**
- Create: `packages/runtime/src/extensions/skills.ts`、`hooks.ts`。
- Create: `content/skills/document-review.md`、`content/lessons/05-skills-hooks.mdx`。
- Modify: `packages/runtime/src/policy/executor.ts`、`index.ts`。
- Test: `tests/runtime/extensions.test.ts`。

**Interfaces**
- `loadSkill(name: string, catalog: ReadonlyMap<string,string>): Promise<{name:string;content:string}>`，catalog 的值为可信只读文件路径。
- `BeforeToolHook = (call: ToolCall, scope: Readonly<RunScope>) => Promise<{decision:"allow"|"deny";reason:string}>`。
- `AfterToolHook = (call: ToolCall, result: Readonly<ToolResult>) => Promise<void>`。
- `runBeforeHooks(hooks: readonly BeforeToolHook[], call: ToolCall, scope: RunScope): Promise<{decision:"allow"|"deny";reason:string}>`。

- [x] **步骤 1：先测试任一钩子拒绝时停止，不让后续 allow 覆盖 deny。**

```typescript
import { expect, it, vi } from "vitest";
import { runBeforeHooks } from "@harness/runtime";

it("拒绝优先，后续钩子不能重新放行", async () => {
  const late = vi.fn(async () => ({ decision: "allow" as const, reason: "" }));
  const decision = await runBeforeHooks([
    async () => ({ decision: "deny", reason: "禁止修改说明文件" }), late,
  ], { id: "c1", name: "write_file", arguments: { path: "AGENTS.md", content: "x" } }, {
    agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget: { remaining: 40 },
  });
  expect(decision.decision).toBe("deny");
  expect(late).not.toHaveBeenCalled();
});
```

Run: `npm test -- tests/runtime/extensions.test.ts`。

- [x] **步骤 2：实现只读技能加载。** 启动只列技能名和摘要，`load_skill` 读取正文后以 `source:"skill"` 写入消息；未知名称、相对越界、超大技能均拒绝。不从 Markdown 启动命令或动态 import。
- [x] **步骤 3：接入类型化钩子。** 将调用与 scope 的只读副本传给 hook；hook 超时或异常保守拒绝。after hook 失败只记录告警，不能声称已完成工具没执行，也不能重放写入。
- [x] **步骤 4：验证钩子不能改已批准参数或扩大计划权限。** 给输入深度冻结，测试尝试修改参数时工具不以被修改内容执行；所有行为通过受控执行器。
- [x] **步骤 5：完成第五课与短演示、回归前四课。** 展示“资料注入”和“宿主钩子”的区别，授权后记录 `course-v1-05`。

  实现与验证已于 2026-11-29 完成：238 项测试、typecheck、lint、静态构建和 8 项浏览器用例通过。T07 已按授权保存为 `5430a7f` / `course-v1-05` 并同步私人仓库，远端 SHA 已核对。用户随后明确后续改为分支 → PR → 确认后合并；T08 在 `codex/t08-subagents-memory` 开发，课程标签在合并后的 main 上建立。见 [T07 验证记录](../../verification/2026-11-29-t07.md)。

**完成条件：** 扩展透明可解释，权限仍在宿主代码里生效。

## 9. T08：第六课——只读子 Agent 与确认记忆

**Files**
- Create: `packages/runtime/src/extensions/delegate.ts`、`memory.ts`、`tools/links.ts`。
- Create: `content/lessons/06-subagents-memory.mdx`、`examples/repo-review/` 的固定文本样例。
- Modify: `packages/runtime/src/index.ts`、`apps/cli/src/main.ts`。
- Test: `tests/runtime/delegate.test.ts`、`memory.test.ts`。

**Interfaces**
- `delegateTasks(tasks: readonly {id:string;input:string}[], options: DelegateOptions): Promise<RunResult[]>`；`DelegateOptions = {parent:RunScope;runChild:(scope:RunScope,input:string)=>Promise<RunResult>;recorder:TraceRecorder;signal:AbortSignal}`。
- `createMemoryStore(stateDir: string): MemoryStore`；`MemoryStore = {load(): Promise<string[]>;save(entries: readonly string[]): Promise<void>}`。
- `proposeMemory(text:string, store:MemoryStore, approval:ApprovalPort, signal:AbortSignal): Promise<"accepted"|"rejected">`。
- `checkMarkdownLinks(workspace:string, files:readonly string[]): Promise<{file:string;target:string;exists:boolean}[]>`，只检查同工作区相对文件链接，跳过带 scheme、纯锚点与图片链接；去掉锚点后解码一次，越界链接报告错误，不访问网络。

- [x] **步骤 1：测试子 Agent 不可递归且共享预算对象。**

```typescript
import { expect, it } from "vitest";
import { delegateTasks, createRecorder } from "@harness/runtime";
import type { RunScope } from "@harness/core";

it("只读子任务共享主任务预算", async () => {
  const budget = { remaining: 2 };
  const scopes: RunScope[] = [];
  await delegateTasks([{ id: "a", input: "查目录" }, { id: "b", input: "查文档" }], {
    parent: { agentId: "main", parentAgentId: null, depth: 0, mode: "normal", budget },
    recorder: createRecorder(), signal: new AbortController().signal,
    runChild: async scope => {
      scopes.push(scope);
      scope.budget.remaining -= 1;
      return { status: "completed", content: "已调查", code: null, messages: [] };
    },
  });
  expect(scopes).toHaveLength(2);
  expect(scopes.every(scope => scope.mode === "readonly" && scope.depth === 1)).toBe(true);
  expect(scopes.every(scope => scope.budget === budget)).toBe(true);
  expect(budget.remaining).toBe(0);
});
```

Run: `npm test -- tests/runtime/delegate.test.ts`。

- [x] **步骤 2：实现深度 1、并行 2 的委派。** 主子 Agent 共用 recorder，结果按输入任务顺序返回；事件按实际发生顺序记录。子任务工具白名单只允许读，不因父 Agent normal 模式获得写工具。再次委派返回 `DELEGATION_DEPTH`。
- [x] **步骤 3：测试拒绝记忆不落盘、确认后新会话才加载。** 使用独立临时 stateDir；当前会话的 system 快照不能被新记忆回写。长度限制按字符：单条 300，总量 2,000。
- [x] **步骤 4：实现原子写入。** 对 stateDir 中专用记忆文件写入新的临时文件后 rename，不能让模型指定记忆路径。`proposeMemory` 展示原文、绑定审批摘要；损坏记忆文件返回中文错误，不覆盖原文件。
- [x] **步骤 5：验证取消、一个子任务失败、预算耗尽和只读副作用拒绝。** 主任务汇总不能把失败任务包装成成功。
- [x] **步骤 6：完成第六课两个独立小节、短演示与 `--case repo-review` CLI 路径。** 本课同时加入可信 Markdown 链接检查工具 `tools/links.ts` 和样例内容；案例必须在本课标签自己就能运行，不能等 T12 才补上执行所需代码。回归全部内核行为，授权后记录 `course-v1-06`。

  2026-11-29 初版通过 266 项测试；PR #1 审阅后的 R1 增补容量回归并重录四份回放，合并前 275 项测试、typecheck、lint、静态构建与 9 项浏览器用例通过。用户授权后 PR #1 squash 合并到 `ef88e053e7a4b03c4a928aed82158afbc1abd345`，本地 `course-v1-06` 已固定该提交，尚未推送标签。随后在 `codex/t09-course-provenance` 开始 T09。原始 T08 证据见 [T08 验证记录](../../verification/2026-11-29-t08.md)，后续检查点见 [T09 验证记录](../../verification/2026-11-29-t09.md)。

**完成条件：** 六个课程里程碑真实存在；若 Git 未授权则停止，不虚构最终标签。

## 10. T09：固定版本的源码、Diff 与内容包

**Files**
- Create: `scripts/export-course.ts`、`check-provenance.ts`、`verify-course.ts`。
- Create: `docs/authoring.md`。
- Modify: `content/curriculum.json`。
- Test: `tests/content/provenance.test.ts`。

**Interfaces**
- `readSourceAtRef(repo: string, commit: string, path: string): Promise<string>`。
- `buildCourseDiff(repo:string, fromCommit:string, toCommit:string, paths:readonly string[]): Promise<string>`。
- `exportCourse(repo:string, tag:string, destination:string): Promise<CourseBundle>`。
- `CourseBundle = {lessonId:string;source:Extract<PublicTrace["source"],{kind:"pinned"}>;files:{path:string;text:string;sha256:string}[];anchors:PublicTrace["anchors"];diff:string}`。
- `checkProvenance(repo:string, curriculum:Curriculum): Promise<void>` 与 `verifyCourse(repo:string, tag:string): Promise<void>`。

- [x] **步骤 1：用授权后建立的课程仓库测试，不动当前工作树。** 将导出前后 `git status --short` 保存为字符串，断言相等；读取不允许使用 `git checkout` 切换用户分支。

```typescript
import { expect, it } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSourceAtRef, exportCourse } from "../../scripts/export-course";

const git = promisify(execFile);
it("固定版本导出不切换分支或修改工作树", async () => {
  const repo = process.cwd();
  const status = async () => (await git("git", ["-C", repo, "status", "--short"])).stdout;
  const before = await status();
  const resolved = await git("git", ["-C", repo, "rev-parse", "course-v1-01^{commit}"]);
  const lessonCommit = resolved.stdout.trim();
  const destination = await mkdtemp(join(tmpdir(), "academy-export-"));
  const text = await readSourceAtRef(repo, lessonCommit, "packages/core/src/loop.ts");
  const bundle = await exportCourse(repo, "course-v1-01", destination);
  expect(text).toContain("runAgent");
  expect(bundle.source.commit).toBe(lessonCommit);
  expect(await status()).toBe(before);
});
```

该集成测试在取得课程 Git 授权且真实标签已建立后运行；不在测试里偷偷创建或提交另一个仓库。

- [x] **步骤 2：实现固定版本读取与 Diff。** 用 `execFile` 参数数组运行 `git rev-parse tag^{commit}`、`git show SHA:path`、`git diff from to -- paths`；参数预先验证，不能拼接 shell 字符串。记录完整 SHA，文件 hash 使用 SHA-256，统一路径为 `/`。
- [x] **步骤 3：生成源码锚点。** 课程实现从 T02 起在稳定位置标注中文注释，例如 `// @anchor model-request：发出模型请求`。导出器读取对应 SHA 定位标记，缺失或重复即报错；不靠最终工作区行号解释旧版源码。
- [x] **步骤 4：独立验证历史版本。** 将每个标签导出到新建临时目录，安装该标签锁定依赖，运行其已存在的测试和 scripted CLI。输出每份目录供人工清理，不自动删除。六个标签不能全部解析到同一个 SHA。
- [x] **步骤 5：生成公开课程包。** 写入 `apps/web/public/academy/courses/<lessonId>.json`、`diffs/<lessonId>.diff`，更新清单 pinned 引用。已有目标文件先读再更新；生成失败不覆盖上一个完整包。

Run: `npm run course:verify -- --all`、`npm run content:provenance`、`npm test -- tests/content/provenance.test.ts`。在根 scripts 中登记相应 `tsx scripts/...` 命令。

2026-11-29 本地完成：六个真实 SHA 的源码包、独立 Diff、61 份文件引用与 63 个锚点核验通过；历史副本分别通过 157、163、191、219、238、275 项原版测试和各自 scripted CLI。首次 `--all` 在第二课安装触及 300 秒上限，保留现场后补充安装诊断并以 600 秒有界上限从第二课逐课继续，未重复第一课。T09 定向 13 项、全量回归 287 项、typecheck、lint、静态构建与 9 项 E2E 通过。证据和各次命令结果见 [T09 验证记录](../../verification/2026-11-29-t09.md)。T09 尚未提交、推送或创建 PR；第六课标签尚未推送，T10 未开始。

**完成条件：** Git 用于作者生成和追溯，网站展示不依赖 Git API 或浏览器中的执行权限。

## 11. T10：完整回放、上下文检查与代码 Diff

**Files**
- Create: `apps/web/components/player/{Controls,EventTimeline,ContextInspector,CodeInspector,AgentTabs}.tsx`。
- Modify: `TracePlayer.tsx`、`packages/core/src/replay.ts`。
- Create: `apps/web/app/diff/[lessonId]/page.tsx`、`tests/web/player.test.tsx`。
- Test: `tests/e2e/player.spec.ts`。

**Interfaces**
- `TracePlayer({trace:PublicTrace,notes:Readonly<Record<string,string>>})`，notes 的 key 为事件 ID，属于作者讲解。
- `selectSnapshot(trace:PublicTrace, requestId:string): Snapshot`，缺失时返回可展示的错误，不替换为最后一次快照。
- `readPlayerLocation(url:URL, trace:PublicTrace): {step:number;agentId:string}`，内部 step 0-based。
- `writePlayerLocation(url:URL, state:{step:number;agentId:string}): string`，对外 query step 从 1 开始。

- [x] **步骤 1：写深链接、跳步和注入测试。**

```typescript
import { test, expect } from "@playwright/test";

test("深链接刷新保持步骤，暂停后不会继续跳动", async ({ page }) => {
  await page.goto("/playground/lesson-01-scripted/?step=2&agent=main");
  await expect(page.getByTestId("step-position")).toHaveText(/^2\s*\//);
  await page.reload();
  await expect(page.getByTestId("step-position")).toHaveText(/^2\s*\//);
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  const position = await page.getByTestId("step-position").textContent();
  await page.waitForTimeout(2200);
  expect(await page.getByTestId("step-position").textContent()).toBe(position);
});
```

固定 1× 间隔 1,000ms；测试等待覆盖两个 tick。计时器的精确行为主要用 Vitest fake timers 检查，E2E 只验证用户可见结果。

- [x] **步骤 2：实现控制、URL 和生命周期。** `useEffect` 管理计时器，组件卸载或案例切换时清理；客户端 effect 读取浏览器 URL，避免静态构建时访问 window。非法 step/agent 使用明确回退。筛选子 Agent 不重排全局事件、不重新执行任务。
- [x] **步骤 3：实现上下文检查器。** 按请求 ID 展示独立快照，消息标注 system/user/model/tool/skill/memory/summary 来源；显示工具定义，区别“本次请求”与“全部历史”。缺少 usage 显示“未知”，估算显示“估算”。
- [x] **步骤 4：实现代码与 Diff 检查。** 读取 T09 的固定版本文本，显示代码版本、文件与锚点行范围。Diff 可先使用带增删行样式的纯文本渲染，不引入重型编辑器。片段和工具文本即使含 `<script>` 也只能显示为字面文本。
- [x] **步骤 5：加入加载/损坏数据错误、重试、最后一步自动暂停、重置、倍速测试。** 仅在播放器区域有焦点且不是输入框时处理键盘左右键与空格。

Run: `npm test -- tests/core/replay.test.ts tests/web/player.test.tsx`；`npm run test:e2e -- tests/e2e/player.spec.ts`。

**完成条件：** 页面完整解释执行而不是模拟执行；前后跳步结果一致。

## 12. T11：六课内容、首页、案例介绍与术语

**Files**
- Modify: 六篇 `content/lessons/*.mdx`、`content/curriculum.json`。
- Create: `content/cases.json`、`content/glossary.json`、`content/notes/*.json`。
- Create: `apps/web/app/cases/[caseId]/page.tsx`、`glossary/page.tsx`、`about/page.tsx`、`not-found.tsx`。
- Create: `apps/web/components/SystemOverview.tsx`、`scripts/check-content.ts`。
- Test: `tests/content/curriculum.test.ts`、`tests/e2e/content.spec.ts`。

**Interfaces**
- `checkContent(root:string, mode:"draft"|"release"): Promise<{errors:string[];warnings:string[]}>`。
- `loadCases(): Promise<CaseEntry[]>`，引用 T01 定义；`loadGlossary(): Promise<{term:string;definition:string;lessonIds:string[]}[]>`。
- MDX 组件仅开放受控 `CodeExcerpt`、`TraceLink`、`Callout`、`Exercise`，源码从课程包读取，不能再复制一份手写展示版本。

- [x] **步骤 1：测试 draft 与 release 不是一回事。**

```typescript
import { expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkContent } from "../../scripts/check-content";
import { makeTrace } from "../helpers/trace";

it("草稿可缺课程，发布不能缺课程", async () => {
  const root = await mkdtemp(join(tmpdir(), "academy-content-"));
  const publicRoot = join(root, "apps/web/public");
  await Promise.all([
    mkdir(join(root, "content/lessons"), { recursive: true }),
    mkdir(join(publicRoot, "academy/traces"), { recursive: true }),
    mkdir(join(publicRoot, "academy/diffs"), { recursive: true }),
  ]);
  const trace = makeTrace({ id: "lesson-01-scripted", lessonId: "lesson-01" });
  await writeFile(join(publicRoot, "academy/traces/lesson-01-scripted.json"), JSON.stringify(trace));
  await writeFile(join(publicRoot, "academy/diffs/lesson-01.diff"), "开发预览，尚未固定版本");
  await writeFile(join(root, "content/lessons/01.mdx"), [
    "# 最小循环", "## 本课目标\n理解循环。", "## 新增机制\n读文件后继续回答。",
    "## 源码定位\n开发预览。", "## 运行回放\n[查看回放](/playground/lesson-01-scripted/)",
    "## 本地复现\n`npm run cli -- run --lesson lesson-01 --model scripted`",
    "## 失败与边界\n没有写权限。", "## 练习\n限制调用次数。", "## 答案要点\n检查循环上限。",
  ].join("\n\n"));
  await writeFile(join(root, "content/curriculum.json"), JSON.stringify({
    version: "1", cases: [], lessons: [{
      id: "lesson-01", slug: "minimal-loop", title: "最小循环", description: "理解循环",
      order: 1, prerequisites: [], articlePath: "content/lessons/01.mdx",
      codeRef: { kind: "draft", files: [] }, traceIds: ["lesson-01-scripted"],
      diffPath: "academy/diffs/lesson-01.diff",
    }],
  }));
  const draft = await checkContent(root, "draft");
  expect(draft.errors).toEqual([]);
  const release = await checkContent(root, "release");
  expect(release.errors).toContain("发布需要六篇完整课程");
});
```

测试仅在独立首课 fixture 上运行，不依赖真实课程当前写到第几篇；`draft` 允许缺少正式页，但已登记的回放和资源必须存在。运行方法的工作区安全要求由完整课程验证覆盖，此 fixture 只测试内容完整性级别。

- [x] **步骤 2：完成每篇正文。** 固定顺序：本课目标 → 对上一课新增什么 → 最小机制 → 固定版本源码 → 逐步回放 → 本地复现 → 失败与边界 → 练习 → 答案要点。每课运行指令在该课标签验证过后才写“已验证”。
- [x] **步骤 3：建立首页与系统总览。** 展示任务输入、模型、工具请求、权限、执行、结果回填和上下文管理的关系；配等价文字说明。视觉实现阶段再调用相应设计/可视化技能，本计划不生成图形资产。
- [x] **步骤 4：完成两个案例介绍、术语和关于页。** 明示真实/脚本录制区别、安全边界、参考来源。许可尚未决定时只写“发布前确认授权范围”，不得擅自写某个已生效开源许可。
- [x] **步骤 5：内容检查器验证完整性。** release 要求六课、两个案例、至少十份轨迹（六课短演示、两份案例 live 与两份 scripted）、六个 Diff、有效文章内部链接、无 draft 源码、无缺失练习与运行指令。轨迹数量可超过十，不限制合理的成功/拒绝分支。

  **步骤 5 验收（2026-12-13）**　[复验主线](../../verification/2026-12-12-t11-main.md)时仍有 12 项缺口。T12 的[人工审阅和登记](../../verification/2026-12-13-t12-live.md)完成后，隔离开发副本的 `npm run verify:release` 首次退出 0。六课均有固定源码和短演示，两例各有独立的脚本与真实回放，另含三条拒绝分支及一次后续会话。14 条轨迹均为 pinned。draft 与 release 均为 0 错误、0 提示。主线原始结果保留。

- [x] **步骤 6：浏览器逐页检查中文内容与移动端。** `content.spec.ts` 从清单遍历所有页面，断言一级标题、回放入口和上下课导航存在；未知路由有返回入口。

**验收记录（2026-12-12）：** 步骤 2 的六课正文见[样课验证](../../verification/2026-12-12-t11-lesson-01.md)和[第 2–6 课验证](../../verification/2026-12-12-t11-lessons-02-06.md)，已随 PR #4 和 PR #5 合并。步骤 3 的本地双路径验收及后续任务见[系统总览交付](../../verification/2026-12-12-t11-system-overview.md)。

**主线复验（2026-12-12）**　在私库 `main` 的 `bcf89313a835a9c6414eb02921f3841c020ab592` 上独立构建 `/` 与 `/harness-academy/`，各生成 29 页。Edge 以 `HARNESS_E2E_READER_SCOPE=integration` 串行验收，两轮各 39/39 通过，构建和浏览器命令均退出 0。[案例用例](../../../tests/e2e/case-intros.spec.ts)核对两篇导读的四条回放分支、术语和关于页。[逐页用例](../../../tests/e2e/content.spec.ts)覆盖 27 个读者路由的中文标题、课程导航和回放入口、1440px 与 390px 布局，另验 404 返回入口。步骤 4、6 达标。步骤 5 保持未完成，`release` 退出 1，十份回放来源未固定，正式案例登记和独立双模式录制集合仍缺。

Run: `npm run content:check -- --mode draft`、`npm test -- tests/content/curriculum.test.ts`、`npm run test:e2e -- tests/e2e/content.spec.ts`。release 检查暂时因 T12 真实录制未完成而失败是正常未完成状态，不跳过检查。

**完成条件：** 内容不是目录占位；所有引用可定位。

## 13. T12：两个案例、真实录制与公开导出

**Files**
- Create: `packages/runtime/src/trace/capture.ts`、`redact.ts`。
- Modify: `packages/runtime/src/tools/links.ts`、T08 已创建的 `examples/repo-review/README.md`、`guide.md`、`docs/overview.md`，仅在当前版本补充测试说明，不修改已固定课程标签。
- Modify: `apps/cli/src/main.ts`、`content/cases.json`。
- Test: `tests/runtime/capture.test.ts`、`redact.test.ts`、`links.test.ts`。

**Interfaces**
- `captureCase(caseId:string, options:CaptureOptions): Promise<{rawPath:string;result:RunResult}>`。
- `CaptureOptions = {mode:"scripted"|"live";codeRef:Extract<PublicTrace["source"],{kind:"pinned"}>;privateDir:string;model:ModelPort;approval:ApprovalPort;signal:AbortSignal}`。
- `exportPublicTrace(raw:unknown, options:{workspace:string;sensitiveValues:readonly string[]}): PublicTrace`。
- `scanPublicData(input:unknown): {path:string;reason:string}[]`。
- `checkMarkdownLinks(workspace:string, files:readonly string[]): Promise<{file:string;target:string;exists:boolean}[]>`。

- [x] **步骤 1：先测敏感值不进公开包。**

```typescript
import { expect, it } from "vitest";
import { exportPublicTrace, scanPublicData } from "@harness/runtime";
import { makeTrace } from "../helpers/trace";

it("替换敏感值但保留工具结构与事件关系", () => {
  const raw = makeTrace();
  raw.events[0] = { ...raw.events[0]!, type: "run.started",
    payload: { input: "测试凭证 secret-for-test-123", mode: "readonly" } };
  const output = exportPublicTrace(raw, {
    workspace: "C:/private/demo", sensitiveValues: ["secret-for-test-123"],
  });
  expect(JSON.stringify(output)).not.toContain("secret-for-test-123");
  expect(output.events.map(event => event.seq)).toEqual(raw.events.map(event => event.seq));
  expect(scanPublicData(output)).toEqual([]);
});
```

Run: `npm test -- tests/runtime/redact.test.ts`。另测 Windows/POSIX 宿主路径、认证头、疑似 token、无效引用和工具参数 JSON；任何验证失败阻断导出。

**步骤 1 验收（2026-12-12）**　在 `bcf89313` 的隔离副本中，[导出与扫描](../../../packages/runtime/src/trace/redact.ts)在替换显式敏感值前后分别校验工具调用和事件关系，保留调用 ID、参数类型与来源。遇到残留认证头、疑似令牌、未处理的宿主路径或无法安全改写的标识时拒绝导出。[定向测试](../../../tests/runtime/redact.test.ts) 19/19 通过，全量 388/388 通过，类型、Lint 和课程来源检查均退出 0。十份已登记草稿仅在内存中比对，内容与 `scripted/draft` 状态保持不变。当前入口要求元数据完整的候选轨迹，CLI 的 `raw-1` 尚待步骤 2 处理。扫描不能替代人工审阅，`release` 仍有 12 项错误，退出 1。

- [x] **步骤 2：实现捕获和字段白名单。** 先在新建私有目录写 raw，公开导出只包含契约字段，剔除环境、认证与供应商原始响应。替换敏感字符串时只处理字段值，不改变事件/调用 ID。

  **步骤 2 离线转换验收（2026-12-12）**　[私有录制转换](../../../packages/runtime/src/trace/capture.ts)和[字段白名单](../../../packages/contracts/src/recording.ts)已接入 `exportPublicTrace`。在新建私有目录用当前 CLI 运行第一课 `scripted --record`，8 个事件、2 份快照和工具配对均通过核对。候选保留 `draft`，错误摘要没有产生输出。见[使用说明](../../authoring.md)、[转换用例](../../../tests/runtime/capture.test.ts)与 [CLI 回归](../../../tests/cli/main.test.ts)。捕获转换、脱敏和链接测试 49/49，CLI 测试 16/16，全量 405/405，类型、Lint、来源和 draft 均退出 0。release 仍有 12 项错误，退出 1。本次使用现有 CLI 写入私有录制，独立的 `captureCase` 捕获入口尚未完成。

  **步骤 2 私有捕获验收（2026-12-12）**　[`captureCase`](../../../packages/runtime/src/trace/capture.ts) 已与字段白名单、脱敏和读回校验连通。当前离线入口只接受 `hello-workspace` 的 `scripted` 模式和 `draft` 文件清单，捕获前核验声明的源码哈希。每次新建隔离目录，原始录制独占写入。两次计划都单独批准。允许写入时记录 30 个事件、6 份快照，`hello.ts` 与样例预期和读回文本一致。拒绝写入时记录 26 个事件、5 份快照，没有生成文件或重试写入。两份候选均通过脱敏、审批与工具配对和读回校验。见[使用说明](../../authoring.md)和[捕获回归](../../../tests/runtime/capture.test.ts)。T12 定向 56/56，全量 412/412，类型、Lint、课程来源和 draft 退出 0。release 退出 1，12 项缺口不变。案例 B、历史标签录制、真实模型和人工审阅分别留在步骤 3–6。

- [x] **步骤 3：完成确定性案例。** hello-workspace 验证成功与拒绝两条分支；repo-review 修复 `guide.md` 中的错误相对路径，内置链接工具只读 Markdown，不运行工作区脚本。输出产物按固定期望比较。

  **步骤 3 确定性案例验收（2026-12-12）**　当前隔离副本通过 [`captureCase`](../../../packages/runtime/src/trace/capture.ts) 独立捕获两例的允许和拒绝分支，四份私有候选均为 `scripted/draft`。问候文件两分支再次通过文本核对和拒绝不写入检查。仓库审阅在两个只读调查完成后加载 `document-review`，核对下一次请求中的技能正文。允许分支记录 77 个事件、14 份快照，分别批准两处文档修订后逐份读回，两个相对链接均有效，另行批准并保存一条记忆。首次拒绝分支记录 55 个事件、11 份快照，原文未变，没有重试或写入记忆。另验第二次写入被拒和仅拒绝记忆。见[捕获测试](../../../tests/runtime/repo-review-capture.test.ts)与[编写手册](../../authoring.md)。T12 定向 60/60，全量 416/416，类型、Lint、来源与 draft 退出 0。release 退出 1，仍有 12 项缺口。上述数量只适用于当前实现，未更新历史标签或公开回放。

- [x] **步骤 4：课程短演示从对应六个固定版本录制。** 为首版提供六份短 scripted 轨迹。两个完整案例分别提供 scripted 流程，方便无密钥复现。运行 T09 导出的对应标签 CLI 的 `run --record`，由当前导出器附加标签来源和公开元数据；不能把当前运行时的结果贴上旧版 SHA。捕获前验证源标签和工作区样例，hello 固定对应 `course-v1-03`，repo-review 固定对应 `course-v1-06`。

  **步骤 4 进度（2026-12-13）**　第一课已用 `course-v1-01` 的原版 CLI 离线生成一份私有 `pinned/scripted` 候选。原版 157/157 项测试通过，八个新事件与作者讲解已配对。仅替换回放会使旧讲解失效，人工审阅时须同时检查配套讲解。见[第一课历史录制验收](../../verification/2026-12-13-t12-lesson-01.md)。未改网站回放，实际 release 仍有 12 项错误。其余五课和两个独立案例的历史录制仍待完成。

  **步骤 4 验收（2026-12-13）**　[六课历史录制与案例验收](../../verification/2026-12-13-t12-historical-recordings.md)覆盖六次独立安装、1,243 项次原版测试及 12 份私有 `pinned/scripted` 候选。新录制与六课 131 步讲解均已配对。私有组合 release 尚缺 3 项，实际工程仍有 12 项错误。真实录制和人工审阅留在步骤 5、6。

- [x] **步骤 5：到真实模型授权门槛停止。** 展示将录制的任务、模型 endpoint（不显示密钥）、预期最多请求数与将公开的数据。用户自行设置三个模型环境变量，并授权调用后，才录制两个 live 案例。出现失败可以保留失败轨迹，不能修改输出冒充成功。

  **步骤 5 验收（2026-12-13）**　[两例真实录制](../../verification/2026-12-13-t12-live.md)由用户授权并逐项审批。第三课和第六课原版 CLI 分别记录 6 和 19 次模型请求，均退出 0。已核验 140 个事件、25 份快照、六次审批和最终产物。保留两次缺失文件读取和真实调度次序。未重复录制。

- [x] **步骤 6：人工审阅再写公开目录。** 显示两份完整轨迹、短轨迹与产物，确认没有私密信息后更新案例清单和 notes；公共数据 `capture.sanitized = true` 只能由成功导出器设置。

  **步骤 6 验收（2026-12-13）**　用户已审阅并允许隔离克隆登记。逐一核对 14 份录制和 6 份讲解的审阅摘要，再同步[课程清单](../../../content/curriculum.json)、[案例导读](../../../content/cases.json)和正文。511 个事件、100 份快照与 131 步讲解核对通过。两例分别提供脚本允许、脚本拒绝和真实模型入口。登记后的来源、draft 与 release 均退出 0。详见[登记记录](../../verification/2026-12-13-t12-live.md)。授权范围不含公开部署。

Run: `npm test -- tests/runtime/capture.test.ts tests/runtime/redact.test.ts tests/runtime/links.test.ts`；授权录制后运行 `npm run content:check -- --mode release`。

**完成条件：** 不需读者 API Key 的静态浏览与复现成立，真实模型录制来源真实可追溯。

## 14. T13：静态、路径、安全与可访问性验收

**Files**
- Create: `scripts/serve-static.ts`、`check-static.ts`、`playwright.config.ts`。
- Create: `tests/e2e/{static-pages,mobile,accessibility,security}.spec.ts`。
- Create: `docs/security.md`、`docs/release-checklist.md`。
- Modify: `apps/web/app/layout.tsx`、`styles/globals.css`、根 `package.json`。

**Interfaces**
- `serveStatic({root:string,basePath:string,port:number}): Promise<{close():Promise<void>}>`，只允许真实 root 内的文件；目录映射 index，未命中返回 404，不能 SPA fallback 成 200。
- `checkStatic(root:string, basePath:string): Promise<{errors:string[]}>`，检查导出 HTML 的同站资源与静态数据引用，不加载 SDK。
- `npm run build` 先做 draft 内容校验再静态构建；`npm run verify:release` 另做严格 release 与来源校验，不掩盖未授权真实录制。

- [x] **步骤 1：测试真实子路径，不只测 dev server。** 预览服务器将 `out/` 挂载到 `/harness-academy`；已知课程路径要 200，未知路径要 404。静态服务器自身也测试 URL 编码路径穿越、无效 URI 与 MIME。

```typescript
import { test, expect } from "@playwright/test";

test("手机下正文和播放器不导致页面横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/harness-academy/playground/lesson-01-scripted/");
  const width = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(width.scroll).toBeLessThanOrEqual(width.client + 1);
});
```

Playwright `baseURL` 只含 origin；测试中的路径显式包含部署前缀。根路径与子路径使用不同构建输出和测试配置，不重复添加前缀。

- [x] **步骤 2：增加包依赖与数据安全检查。** ESLint 禁止 web 导入 runtime/SDK；构建后扫描公开目录与 JS，确认不含样例秘密、宿主绝对路径和原始捕获文件。工具文本包含 HTML/脚本时不执行。
- [x] **步骤 3：执行键盘、降低动态效果和自动可访问性检查。** Tab 可达控制、焦点可见、图形有文字说明；使用 axe 检查 serious/critical 问题。手机和桌面都检查，错误不能通过隐藏交互解决。
- [x] **步骤 4：记录控制台和网络。** 监听 `pageerror`、console error、请求失败和非预期 4xx/5xx。不存在路径测试的预期 404 单独断言，不能用“忽略全部 404”掩盖静态资源问题。
- [x] **步骤 5：执行两次构建并各自验证。** 通过 Node 脚本设置构建环境变量，兼容 Windows，不要求 PowerShell/Linux 特定赋值语法。不要依赖被手工修改的 `.env`。

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run course:verify -- --all
npm run content:provenance
npm run content:check -- --mode release
npm run build:root
npm run check:static -- --base-path ""
npm run test:e2e:root
npm run build:pages
npm run check:static -- --base-path /harness-academy
npm run test:e2e:pages
```

根脚本的实现统一为受版本控制的 Node/tsx 入口：`build:root` 设空前缀，`build:pages` 设 `/harness-academy` 后运行同一 `next build`。两次构建保留不同验证报告；不能只展示第一套成功。

- [x] **步骤 6：输出验收记录。** 记录命令、时间、结果、静态产物位置与尚未获得授权的事项。任何失败如实保留，不写“基本通过”。

**完成条件：** 通过 AC-01—AC-09；若真实录制或课程历史仍缺，明确“不具备正式发布条件”。

**验收（2026-12-13）**　[双路径静态验收](../../verification/2026-12-13-t13-static.md)记录了两次独立构建、命令时间、静态产物、初次失败和复查结论。已在登记后通过 442 项测试、严格来源及内容检查。两套各 33 页、31 个读者路由，Edge 各 109/109，未重试或跳过。两种宽度均无 axe 违规。对比度未定项另按实际样式复核。尚未公开发布。

## 15. T14：GitHub Pages 发布准备与授权发布

**Files（只有授权后才创建/修改）**
- Create: `.github/workflows/pages.yml`。
- Modify: 发布文档、仓库 README 的真实地址和徽章。
- 不创建虚假 LICENSE、Pages 状态或线上截图。

**Interfaces**
- 输入：T13 通过的 `apps/web/out/`、已确认 owner/repository、许可、CI/CD 与公开部署授权。
- 输出：实际 Pages 地址、部署 ID/提交信息、线上检查和可回滚产物记录。

- [x] **步骤 1：发布前确认。** 展示将公开的代码、文章、轨迹和图解，确定代码/内容许可、仓库可见性、owner、repo 名；确认 Git 初始化/提交、CI/CD、远程创建、推送、Pages 启用与部署的授权范围。不把其中一个许可推导为另一个。

  **早期私库阶段（2026-12-13）**　仓库为现有的私有 `Frank-zhu2000/harness-academy`，默认分支 `main`。用户已授权在本轮检查通过后提交、推送、开 PR 和合并，并允许增加 CI。文章、原创图解、14 份审阅过的脱敏回放可公开展示，其他权利保留。代码许可待定。静态站包含教学源码和 Diff，故尚未满足公开条件。用户要求保持私库，在代码授权完整、套餐支持且验收成功时才启用并部署 Pages。当前不更改仓库可见性、Pages 设置或公开地址，不公开历史交接包、会话、原始录制或私有配置。
  **步骤 1 验收（2026-12-13）**　私库启用 Pages 收到 HTTP 422 后停止了原方案。用户确认公开原库及历史，并仅授权公开展示代码和课程内容，其他权利保留。已检查分支、标签、PR、恢复包及已有 Actions 日志，未发现真实密钥或原始模型录制。仓库已改为公开，Pages 启用工作流模式。Git 操作、CI 与静态站部署均已单独确认，范围见[发布核对表](../../release-checklist.md)。

- [x] **步骤 2：授权后创建最小 workflow。** 构建 job 做 `npm ci`、lint、typecheck、test、release 内容校验、build:pages；部署 job 只消费成功构建产物，`needs: build`、`environment: github-pages`，部署权限 `pages: write` 与 `id-token: write`，源码读取 `contents: read`。不将模型密钥写入 Actions；真实录制不在 CI 中运行。

  **步骤 2–3 私库阶段（2026-12-13）**　[私有 CI](../../../.github/workflows/pages.yml)仅包含构建与检查。两项构建 Action 已按[官方版本记录](../../release-checklist.md)固定到完整提交。代码公开条件未齐，工作流不含产物上传、部署任务或部署写权限。步骤 2、3 保持未完成。

- [x] **步骤 3：按实施时官方文档选择并固定 Actions 版本。** 上传目录只选 `apps/web/out/`，不上传整个仓库或 `.next/`。产物无链接类型文件，保留上一份已验证 artifact。不要在纯文档阶段提前写 workflow。
- [x] **步骤 4：获得对应授权后推送并部署。** 未授权或 CI 失败停止；不得强推、rebase、清历史或绕过 release 检查。
- [x] **步骤 5：线上验收。** 打开真实 Project Pages 地址，检查首页、课程深链接刷新、轨迹 JSON、Diff、手机布局、404 和控制台。线上通过后才写“已上线”。
- [x] **步骤 6：回滚预案。** 通过重新部署上一份已验证静态产物回退；在当前主线保存修复，不用 `reset --hard` 或改写标签。

**首次发布验收（2026-12-13）**　[课程站已上线](https://frank-zhu2000.github.io/harness-academy/)。[PR #10](https://github.com/Frank-zhu2000/harness-academy/pull/10) 合并后，PR 和主线构建均已验证，部署仅在手动触发时执行。构建产物已按内容摘要核验并留存。首次发布提交 `73dd8c73dcccafae0e3eb872d0aa422ba926d867`，部署编号 `8514545672`。Edge 在线核验 31 个桌面页面、26 份数据、6 个手机入口及未知路径 404。上一版快照的本地恢复演练和回滚预案已完成，未实际回滚线上站点。详见[首次上线回执](../../verification/2026-12-13-t14-pages.md)与[发布核对表](../../release-checklist.md)。

## 16. 验收覆盖表

| 设计标准 | 主要任务 | 证据 |
| --- | --- | --- |
| AC-01 内容完整 | T09、T11 | release 内容检查、逐页测试 |
| AC-02 真录制与无密钥复现 | T02、T12 | live 元数据、scripted 产物与事件验证 |
| AC-03 回放交互 | T03、T10 | 单元计时器与浏览器测试 |
| AC-04 不可变上下文 | T01、T04、T06、T10 | 配对与 snapshot 不变性测试 |
| AC-05 课程版本一致 | T03—T09 | 六个 SHA、课程测试、片段 hash 与 Diff |
| AC-06 权限与秘密 | T05、T07、T08、T12、T13 | 越界/重放/只读/脱敏测试 |
| AC-07 GitHub 子路径 | T03、T13、T14 | 两种静态构建与真实部署检查 |
| AC-08 移动与可访问性 | T10、T11、T13 | 390/1440px、键盘、axe 结果 |
| AC-09 工程验证 | 每个任务、T13 | 真实命令输出，不以文档自检冒充软件测试 |
| AC-10 授权边界 | 全部、T14 | 每个操作门槛的确认记录 |

## 17. 文档自检与交付状态

已完成文档自检（不代表应用实现或软件测试通过）：

- [x] 设计的每项验收条件均对应任务和待取得的证据。
- [x] 事件名、模式名、路径与函数 Interface 在各任务中一致。
- [x] 草稿与正式发布检查分离，不以发布完整性要求阻塞第一课开发。
- [x] 六个标签需要不同实现时点，不允许最终一次提交冒充六课历史。
- [x] 真实模型录制与确定性测试模式没有被混称。
- [x] 没有把模型调用、Git 操作、CI/CD 或公开发布当作当前已授权动作。

**交接更新（2026-11-28）：用户准备让 Codex 读取会话后开始任务。后续由 Codex 单执行者按计划推进，不再要求使用编写本文时的模型，也不启动子 Agent。保存本次交接不等于当前助手已开始实施；业务实现、软件测试和线上发布均尚未执行。**
