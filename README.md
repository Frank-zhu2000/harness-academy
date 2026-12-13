# Harness Academy

> **2026-12-13 · 课程站**　六课正文、首页总览、案例导读和术语已完成。六课的[历史脚本录制](docs/verification/2026-12-13-t12-historical-recordings.md)和[两个真实模型案例](docs/verification/2026-12-13-t12-live.md)已经审阅并登记。阅读和回放无需配置密钥。代码与课程内容获准公开展示，权利人保留其他权利。
>
> 接手请先读[交接入口](docs/handoff/START_HERE.md)。[详细交接](docs/handoff/2026-11-30-agent-handoff.md)与[恢复包](docs/handoff/packages/README.md)保存的是 11 月 30 日的历史检查点。

## 项目定位

一套面向中文开发者的 Coding Agent / Harness 教学项目：**六课渐进代码 + 原创教程 + 可检查的运行轨迹**。

读者在浏览器直接阅读与回放，下载代码后可用确定性模型复现，无需先准备 API Key。网站采用 TypeScript strict、Next.js 静态导出，构建目标为 GitHub Project Pages 的 `/harness-academy/` 子路径。

## 文档入口

| 文档 | 说明 |
| --- | --- |
| [Codex 交接入口](CODEX_HANDOFF.md) | 用户决策、当前状态、接手顺序与操作边界；Codex 先读此文件 |
| [第一版设计](docs/superpowers/specs/2026-11-28-harness-academy-v1-design.md) | 范围、六课、案例、架构、数据真实性、安全与验收 |
| [实施计划](docs/superpowers/plans/2026-11-28-harness-academy-v1-plan.md) | 14 个顺序任务、文件、Interface、测试与授权门槛 |
| [T01 验证记录](docs/verification/2026-11-28-t01.md) | 依赖版本、失败与修复、干净安装、80 项测试和待确认的 Git 检查点 |
| [T04 验证记录](docs/verification/2026-11-28-t04.md) | 工具注册表、第二课轨迹与静态页面验证 |
| [T05 验证记录](docs/verification/2026-11-28-t05.md) | 计划与单次写入审批、hello 案例、191 项测试与浏览器回归 |
| [T06 验证记录](docs/verification/2026-11-29-t06.md) | 上下文三层处理、摘要预算与取消、219 项测试与前后快照回放 |
| [T07 验证记录](docs/verification/2026-11-29-t07.md) | 按需技能、冻结钩子、238 项测试、第五课 CLI 与浏览器回放 |
| [T08 验证记录](docs/verification/2026-11-29-t08.md) | 只读委派、确认记忆、完整 repo-review 执行路径、266 项测试与 9 项浏览器回归 |
| [课程内容编写](docs/authoring.md) | 固定版本源码包、锚点、Diff、来源检查与历史版本独立复现 |
| [T09 验证记录](docs/verification/2026-11-29-t09.md) | PR #1 合并检查点、六课源码来源与历史运行验证 |
| [T10 验证记录](docs/verification/2026-11-30-t10.md) | 深链接、回放控制、独立快照、源码/Diff、317 项测试与双路径静态验收 |
| [T11 起步记录](docs/verification/2026-11-30-t11-start.md) | PR #3 合并回执、内容分级检查器、331 项测试与仍未完成的发布条件 |
| [T11 第一课样课](docs/verification/2026-12-12-t11-lesson-01.md) | 九节正文、逐步回放、源码精读、实验、双路径验收与待办 |
| [可见会话归档](docs/handoff/2026-11-28-session-conversation.md) | 从本地会话日志导出的用户与助手发言，不含内部推理或工具日志 |

## 本地开发

已核验环境为 Node.js `22.22.2`、npm `10.9.7`。五个 npm workspace 已建立，业务类型从 Zod Schema 推导，TypeScript 启用 `strict`、`noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes`。

```bash
npm ci --cache .npm-cache --registry https://registry.npmjs.org
npm run typecheck
npm run lint
npm test
npm run cli -- run --lesson lesson-01 --workspace ./examples/hello-workspace --model scripted
```

六课共收录 12 条确定性回放和 2 条真实模型回放。前两课只读，第三课确认计划与具体写入，第四课管理上下文，第五课加入技能与钩子，第六课加入只读委派、确认记忆和 repo-review 执行路径。六个课程标签均已同步远端；源码内容包和章节 Diff 由各自真实提交生成，课程清单使用 pinned 引用。回放页支持请求检查、固定源码与锚点定位，课程页可进入章节 Diff。两个案例导读都提供脚本演示的允许、拒绝分支与单独的真实模型回放。每份录制都标明模型、时间和对应版本。

### 静态构建与验收

```bash
npm run build:root
npm run test:e2e:root
npm run build:pages
npm run test:e2e:pages
```

每次构建先检查草稿和类型，再导出并检查本地资源。两套产物分别保存在 `.verification/exports`。浏览器验收使用本机 Edge，按顺序启动和关闭回环预览。严格检查运行 `npm run verify:release`。本地命令与发布边界见[发布核对表](docs/release-checklist.md)。

详见[课程内容编写](docs/authoring.md)、[本地运行边界](docs/security.md)和[发布核对表](docs/release-checklist.md)。以下前两条命令用于只读来源核对与独立复现。最后一条仅供作者在确认需要重新生成时使用，会写入课程包、Diff 与清单。

```bash
npm run content:provenance
npm run course:verify -- --all
npm run course:export -- --all
```

历史验证会在 `.verification/` 保留六份独立源码、依赖和运行日志，不自动清理，也不会切换当前分支。

第六课短演示不修改样本工作区，只单独提议记忆：

```bash
npm run cli -- run --lesson lesson-06 --workspace ./examples/repo-review --model scripted --demo-approval allow
```

跨次复用记忆时，额外指定 `--state-dir <仓库和工作区之外的已有目录>`。完整 `--case repo-review` 会修改文档，须先复制样本到新的演示目录，详见 [案例复现说明](examples/repo-review-demo.md) 与第六课文章。计划、两次文件写入和记忆分别确认；live 禁止使用演示审批，真实模型调用仍需另行授权。

第五课保持只读，载入登记的技能后读取 README，再观察宿主钩子拒绝替换请求：

```bash
npm run cli -- run --lesson lesson-05 --workspace ./examples/skills-workspace --model scripted
```

技能正文只作为资料注入，不能执行命令或提升权限；before 钩子拒绝优先，异常或 1 秒超时按拒绝处理；after 钩子只观察冻结的真实结果，失败只告警，不重放操作。运行后样本 README 保持原样。

第四课不需要写入审批或模型密钥，直接读取附带的公开样本：

```bash
npm run cli -- run --lesson lesson-04 --workspace ./examples/context-workspace --model scripted
```

固定响应会故意产生冗长的公开教学注记，以触发清理与摘要。完整历史与请求工作集分开保存，摘要共享模型调用预算，回放可检查处理前后快照。18,000 / 24,000 的阈值是包含工具定义的 UTF-16 JSON 字符数，不是 token 上限。详见 [第四课样本说明](examples/context-workspace/README.md)。

第三课请使用新的专用演示目录，只复制 `examples/hello-workspace/request.md`；详细步骤见 [hello 案例说明](examples/hello-workspace/README.md)。运行命令：

```bash
npm run cli -- run --case hello-workspace --workspace <新的演示目录> --model scripted --demo-approval allow
```

`--demo-approval allow` 明确允许本次确定性演示的计划与写入；`deny` 允许计划但拒绝写入。去掉该参数使用终端人工确认，非交互终端默认拒绝。所有模式都不执行生成的程序，成功结论仅为读回文件内容符合预期。

CLI 默认确定性演示，无需 API Key；只有显式 `--model live` 才读取 `MODEL_BASE_URL`、`MODEL_ID`、`MODEL_API_KEY`，真实模型调用仍需先确认。live 禁止使用 `--demo-approval`，只使用终端人工确认。

需要保留私有原始录制时，在 CLI 命令后加 `--record <仓库和工作区之外的新文件>`；父目录必须已存在，文件不能覆盖，公开使用前仍需脱敏和审阅。测试及验证见 [T02 验证记录](docs/verification/2026-11-28-t02.md)。

`packages/contracts` 提供 `parseTrace()`、`parseCurriculum()` 与对应的 Schema 和推导类型。`tests/helpers/trace.ts` 的数据仅用于测试，不是课程录制。完整课程验收仍按实施计划逐项推进。

## 六课

1. 最小 Agent Loop。
2. 工具系统与结构化事件。
3. 权限、写入与计划模式。
4. 上下文管理与不可变请求快照。
5. Skills 与 Hooks。
6. 只读子 Agent 与确认后的持久记忆。

两个案例：生成第一个文件；调查并修复演示仓库的文档链接。

## 实施顺序

1. **先闭环第一课：** CLI → 执行记录 → 静态网页回放。
2. **再逐课推进：** 固定每课真实代码里程碑，避免六套重复源码。
3. **最后完整验收：** 文章、Diff、案例、真实录制、移动端和 GitHub 子路径。
4. **获授权后发布：** 单独确认 Git 操作、真实模型调用、许可、CI/CD 与公开部署。

## 不混称

- `scripted`：固定模型响应，但真实执行教学循环、工具、审批和记录；界面标明“确定性演示”。
- `live`：用户授权后的真实模型运行录制，记录模型、时间与代码版本；不能保证重跑逐字相同。
- 六课内核已通过 PR #1 合并到 main。T09 的源码包与 Diff 固定完整 SHA，原始轨迹仍保留各自录制来源；不能把源码包固定版本冒充历史轨迹已经重新录制。release 内容验收仍待后续任务，文档测试样例不替代实际验证。

首版不做在线执行、浏览器 API Key、账号数据库、任意 shell 或生产级隔离平台。
