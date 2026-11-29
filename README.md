# Harness Academy

> 状态：T07 第五课实现与验证完成，已获提交、`course-v1-05` 标签和同步 GitHub 私人仓库授权；保存核对后继续 T08。当前采用 main 直接保存课程里程碑，没有创建 PR 或执行 merge。
> 更新：2026-11-29；由当前 Codex 单执行者实施，未启动子 Agent 或其他模型。

## 项目定位

一套面向中文开发者的 Coding Agent / Harness 教学项目：**六课渐进代码 + 原创教程 + 可检查的运行轨迹**。

读者在浏览器直接阅读与回放，下载代码后可用确定性模型复现，无需先准备 API Key。网站采用 TypeScript strict、Next.js 静态导出，计划部署到 GitHub Project Pages 的 `/harness-academy/` 子路径。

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

当前可运行前五课：前两课只读，第三课分别确认计划与具体写入，第四课以只读样本演示上下文清理与摘要，第五课演示按需技能和宿主钩子。静态网站已有五课文章、六条确定性回放（第三课含成功和拒绝分支）。完整第一版的其他课程、固定版本内容包和真实模型案例仍按计划推进，尚未公开发布课程站。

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
- 前五课已有经过验证的静态页面与 scripted 轨迹；固定 SHA 的源码片段包、课程 Diff 和 release 内容验收仍待后续任务，文档测试样例不替代实际验证。

首版不做在线执行、浏览器 API Key、账号数据库、任意 shell 或生产级隔离平台。
