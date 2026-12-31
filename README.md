# Harness Academy

[![课程站验收](https://github.com/Frank-zhu2000/harness-academy/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Frank-zhu2000/harness-academy/actions/workflows/pages.yml)

**[进入课程站](https://frank-zhu2000.github.io/harness-academy/)**　·　[从第一课开始](https://frank-zhu2000.github.io/harness-academy/learn/minimal-loop/)　·　[先看一次运行](https://frank-zhu2000.github.io/harness-academy/playground/lesson-01-scripted/?step=2)

文件里写着「请创建一个 hello.ts 文件」，终端显示完成，目录里为什么没有新文件？打开[第一课第 5 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-01-scripted/?step=5)，对照下一步的请求，看看工具结果何时到达模型。浏览器可直接回放，无需 API Key。

**[五分钟工程导读](docs/engineering-tour.md)**　用三组可以直接打开的事件讲清工具执行、写入审批和跨会话记忆。导读列出内核、运行时和静态站的分工，附六课固定版本、真实录制与验证代码的入口。

| 案例 | 可以检查什么 |
| --- | --- |
| [写出第一个问候文件](https://frank-zhu2000.github.io/harness-academy/cases/hello-workspace/) | 计划获准后，为什么写入还要再确认一次？ |
| [修复仓库里的文档链接](https://frank-zhu2000.github.io/harness-academy/cases/repo-review/) | 两个只读子任务如何交回证据，主任务怎样修复并验证链接？ |

在课程中对照工具结果、写入审批、上下文清理、钩子拦截和跨会话记忆。点击关键步骤可检查请求快照和固定版本源码。[改版验收记录](docs/verification/2026-12-18-reader-edition.md)列出交互路径与验证范围。

六课的 12 道预测题都能带着选择去查回放。点「返回原题」可继续看刚才的判断和反馈。试试[第六课记忆题](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#exercise-memory)，对照本次保存和新会话加载。选择只在当前标签页查证期间暂存，分享链接中没有答案。

想练习排查故障，可以从[七道诊断练习](docs/engineering-tour.md#七道诊断练习)开始。例如[两个子任务都完成了，主任务为什么仍然失败](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#diagnosis-delegation)？先选一个解释，再对照调用、审批、工具返回和固定版本源码。每道题都可以重新判断，答案不写入学习进度。

也可以对照[第四课与第六课的脚本实验](docs/verification/2026-12-25-comparison.md)，先预测预算和记忆的变化，再逐项验证。

学完六课，可以做一次[课后自测](https://frank-zhu2000.github.io/harness-academy/self-check/)。先判断工具结果何时进入模型请求、计划获批能说明什么、记忆是否随新会话加载。每个选项都有解释，可打开课文和回放核对。再换三个情境复测，查看两轮结果与复习建议。刷新会清空答卷。

想亲手实现一次，可以从[第一个 Harness 练习](exercises/first-harness/README.md)开始。用 Node.js 22.22.2 运行固定脚本，补完一个 TypeScript 文件，逐步让问候助手读需求、申请写入、核对交付并跨会话带入约定。六步共 32 项检查，无需安装依赖或配置密钥。

已经跑通过六步，可以试试[三道开发挑战](https://frank-zhu2000.github.io/harness-academy/challenges/)。在[连做起始包](exercises/first-harness/challenges/downloads/My-Harness-Starter.zip)的同一份 `harness.ts` 中修复文件查询、写入审批和记忆加载。每题都有渐进提示、错因解释和回放入口，也可以[单独练习](exercises/first-harness/challenges/README.md)。网页只保存手动标记，23 项检查在本机运行。[查看验收记录](docs/verification/2026-12-27-challenge-site.md)。

三道题做完后，试试[独立构建挑战](https://frank-zhu2000.github.io/harness-academy/handoff/)。交班前，如何把服务记录和告警整理成经人批准、可读回核对的交接单？[下载起始包](apps/web/public/downloads/Shift-Handoff-Starter.zip)，阅读[任务书](exercises/shift-handoff/README.md)，在 `harness.ts` 里独立实现 `runShift`。用 `node check.ts` 检查 20 个场景，模型、审批和工作区均在本机模拟。网页不接收代码或终端成绩。

前一个助手能交班了，写入后却没有收到回执。该再写一次吗？进入[故障注入实验室](https://frank-zhu2000.github.io/harness-academy/fault-lab/)，先预测再对照三种模拟记录。[下载起始包](apps/web/public/downloads/Fault-Lab-Starter.zip)后，按[实验说明](exercises/fault-lab/README.md)在解压目录运行 `node lab-cli.ts lost-ack`。只改 `policy.ts` 的六处判断，把一次正常交班和 23 个故障与边界场景一起跑通。

故障修好了，总分上升，能放行吗？在[离线评测练习](exercises/evaluation/README.md)对同一组场景运行两个版本，找出总分掩盖的审批回归。只改 `gate.ts`，通过 8 项门槛检查，再给评测集补一条组合场景。仓库内也提供[评测起始包](apps/web/public/downloads/Harness-Evaluation-Starter.zip)。

一次运行明明花了 41 秒，报告怎么会加出 63 秒？在[可观测性与运行分析](exercises/observability/README.md)中，先运行 `node observe.ts report`，再修正并行时间、重复工具和输入增长的统计。用两份已审核的录制完成 12 项离线检查，无需模型密钥。从评测页末尾进入运行分析实验室，切换计时方式、核对同参调用，再对照请求快照。仓库内也提供[运行分析起始包](apps/web/public/downloads/Harness-Observability-Starter.zip)。

同一笔预算能同时答应两个子任务吗？从运行分析页末尾进入「资源预算与成本控制」，先判断 36 点够不够，再切换排程逐笔查账。[下载预算起始包](apps/web/public/downloads/Harness-Resource-Budget-Starter.zip)，按[练习说明](exercises/resource-budget/README.md)运行 `node budget.ts check`。只改 `policy.ts` 的三个函数，完成 18 项自检。点数和回执均为离线模拟。

预算撞线后，哪些成果能先交付？在[降级与恢复练习](exercises/budget-recovery/README.md)中，对照同一排程的两个时点，区分正文核对、回执结算和新的批准。[恢复起始包](apps/web/public/downloads/Harness-Budget-Recovery-Starter.zip)无需安装依赖，只改两个判断函数，完成 17 项自检。

做完后可以选做[接入真实模型](exercises/first-harness/adapter/README.md)。[进阶包](apps/web/public/downloads/First-Harness-Adapter.zip)带有六步参考实现，也可以换入自己的 `harness.ts`。先修好调用编号与结果的配对，再把请求预算降到一次，比较执行器和模型分别看到了什么。离线检查无需密钥，真实调用需本机手动开启，可能收费。

从第六课或文档修复案例进入[综合实战「两次报错，能否验收？」](https://frank-zhu2000.github.io/harness-academy/practicum/)。先在 108 个真实事件中独立找证据，为四项判断分别引用记录。需要帮助时点「显示引导」，已有判断和引用都会保留。提交后可逐项查看解析、补证，通过后可单独标记完成。判断与引用只保留在当前页面，实战不计入六课完成数。

每个案例都有脚本允许、脚本拒绝和真实模型录制三条入口。[首次发布验收](docs/verification/2026-12-13-t14-pages.md)记录了实际部署与线上检查。

回到首页的六课目录，可以从上次读到的小节或最近的回放步骤继续。每课末尾可手动标记或撤销完成。记录只保存在当前浏览器，清空前会再确认一次。打开别人分享的回放时始终按链接定位。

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
| [T11 主线复验](docs/verification/2026-12-12-t11-main.md) | 合并后主线的两套独立构建与浏览器复验 |
| [T12 真实录制与审阅](docs/verification/2026-12-13-t12-live.md) | 原版 CLI、逐项确认和回放来源 |
| [T13 本地验收](docs/verification/2026-12-13-t13-static.md) | 根路径、项目子路径、键盘与移动端 |
| [T14 首次公开发布](docs/verification/2026-12-13-t14-pages.md) | 线上验收、产物摘要与回滚准备 |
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

`packages/contracts` 提供 `parseTrace()`、`parseCurriculum()` 与对应的 Schema 和推导类型。`tests/helpers/trace.ts` 的数据仅用于测试，不是课程录制。正式记录见[唯一实施计划](docs/superpowers/plans/2026-11-28-harness-academy-v1-plan.md)。

## 回放来源与许可

- **确定性演示**（`scripted`）使用预设模型响应，真实执行教学内核、工具和审批流程。六课和两个案例可用同版本的 CLI 离线复现。
- **真实模型录制**（`live`）保存用户授权后的实际运行。播放器标明模型、时间与课程版本。重跑时回答和工具调用顺序可能变化。
- 课程站获准公开展示原创文章、图解、脱敏回放、教学源码、版本差异（Diff）及回放中的代码，权利人保留其他权利。第三方资料按各自许可使用。

网站只读取静态数据，不在浏览器里调用模型、执行样例或保存模型密钥。详见[运行与审阅边界](docs/security.md)。

## 维护与交接

维护者请先读[交接入口](docs/handoff/START_HERE.md)和[发布核对表](docs/release-checklist.md)。[旧交接记录](docs/handoff/2026-11-30-agent-handoff.md)与[恢复包](docs/handoff/packages/README.md)仅用于复原历史检查点。
