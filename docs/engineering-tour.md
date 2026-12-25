# 从一次工具调用读懂 Harness Academy

[打开课程站](https://frank-zhu2000.github.io/harness-academy/) · [查看六课源码清单](../content/curriculum.json) · [检查回放实现](../packages/core/src/replay.ts)

## 五分钟演示

先问一个具体问题。用户只要求概括需求，文件里却写着「请创建一个 hello.ts 文件」。为什么终端显示完成，目录里仍没有新文件？

1. 打开[第一课第 5 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-01-scripted/?step=5)。工具已经读到文件。此时查看最近的模型请求，里面只有两条消息。点「下一步」，请求中才出现带有同一调用编号的助手消息和工具结果。模型获得了需求正文，宿主只执行了读取。
2. 打开[第三课的真实计划审批](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-live/?step=16)，再打开[具体写入审批](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-live/?step=23)。第一处审阅计划，第二处能看到目标路径和即将写入的内容。切换到[脚本拒绝分支](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-denied/?step=22)，观察已批准的计划怎样停在写入前。
3. 对照[第六课保存事件](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-scripted/?step=36)、[当前会话的后续请求](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-scripted/?step=38)与[新会话首次请求](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-next-session/?step=2)。先找到保存结果，再在新快照中检查「已确认记忆」的消息来源。三步使用两份脚本录制。

这三组证据分别回答了谁执行、谁授权、谁会在什么时间看到结果。读者可以在浏览器里逐步验证，演示过程无需模型服务。

## 七道诊断练习

每道题先给出现象。选一个解释，沿步骤核对录制，再展开对应版本的源码。回放在新标签页打开，回来后可以改变判断。答案只在当前页面保留。

| 练习 | 先查什么 |
| --- | --- |
| [01 · 运行完成，文件却不在](https://frank-zhu2000.github.io/harness-academy/learn/minimal-loop/#diagnosis-scope) | 用户任务与文件里的需求 |
| [02 · 工具读到了，模型却没看到](https://frank-zhu2000.github.io/harness-academy/learn/tools-events/#diagnosis-timing) | 调用编号与前后两份请求 |
| [03 · 计划通过，写入仍被拒绝](https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/#diagnosis-approval) | 两次审批的对象，再对照另一份真实录制 |
| [04 · 清理过仍然超限](https://frank-zhu2000.github.io/harness-academy/learn/context-engineering/#diagnosis-budget) | 清理前后的字符数和发出请求的用途 |
| [05 · 最后一次允许，文件改了吗](https://frank-zhu2000.github.io/harness-academy/learn/skills-hooks/#diagnosis-hooks) | 前后两个钩子的职责与同一次工具返回 |
| [06 · 调查完成，修复任务却失败](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#diagnosis-delegation) | 子任务的调查报告与主任务的第一次写入 |
| [07 · 保存成功，当前请求里却没有记忆](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#diagnosis-memory) | 两次会话中的消息来源和原文 |

复查自己遇到的问题时，先圈出一个具体动作，记下它所属的任务、调用编号和步骤。再分别找出动作前的请求、宿主决定、动作后的结果。最后检查下一次请求是否真的包含这份结果。只凭一条结束状态，无法还原这些细节。

## 课后自测

[先做三题，再换个情境](https://frank-zhu2000.github.io/harness-academy/self-check/)。点击「确认判断」后，页面会锁定本题，再按你选的那一项给出解释。可以在新标签页核对课文与回放，回到自测页继续。复测结束后，两轮各自计分，答错的题列出对应的小节。点击「重新自测」可从头开始。

| 判断 | 首测看什么 | 复测换了什么情境 |
| --- | --- | --- |
| 工具结果 | 工具刚返回，循环暂停 | 两个工具都成功，哪条消息带入正文 |
| 写入审批 | 计划获批，写入申请被拒 | 写入后读回文件，验收范围到哪里 |
| 跨会话记忆 | 上次保存，这次首次请求 | 同一轮里主任务和只读助手的输入有何不同 |

[题目与证据](../apps/web/lib/self-check.ts)在构建时核对六份固定版本的脚本演示。[页面](../apps/web/components/SelfCheck.tsx)只在组件内记录选择和本轮判断。刷新会清空，分享地址不携带答卷。另行打开的课文和回放仍按原规则保存阅读位置。自测适合发现需要复习的概念，分数不能证明能独立定位真实运行中的证据。

[验证记录](verification/2026-12-25-self-check.md)说明用来排除错误判分和错误引用的反例。

## 综合实战

[两次报错，能否验收？](https://frank-zhu2000.github.io/harness-academy/practicum/)把第六课的文档修复案例交给读者验收。默认列出全部 108 个事件。先按执行者和事件类型缩小范围，再展开记录查看实际结果。搜索支持步骤编号、文件名、工具名和消息片段。相同文字可能出现在多条记录中，请核对最早报告结果的那条。

需要提示时点「显示引导」，即可使用图中的两个定位入口、22 条精选记录和各题的引用提示。切换会清空搜索、重置展开位置，判断与引用会保留。

1. 先分清发生错误的是哪一次调用，查看对应的请求和工具返回。
2. 区分计划与具体写入。对照审批编号、工具调用编号和实际写入对象。
3. 核对链接检查覆盖的文件和修复前后的目标，判断验收范围。
4. 查看保存结果和随后发送的模型请求，说明这次录制对新会话能证明什么。

每项都要给出判断和引用。报错看工具返回，授权看审批决定。可以把调用或申请和对应结果一起引用，只给申请还需要补证。无关的引用可在复盘时逐条移除。

独立复盘先提示需要复查的方向，点「查看解析」可对照证据。引导下会直接显示完整解析。提交后可以只修改有疑问的一项。点击回放会在新标签页打开对应步骤，返回后仍能继续作答。关闭或刷新实战页会清空作答。四项通过后可以在当前浏览器手动标记完成，首页会单独显示该标记。

[判分规则](../apps/web/lib/practicum.ts)将每项要求拆成可核对的事件组。例如修复前的两名子任务各有一份链接检查结果，引用两份也能证明和主任务汇总相同的事实。代码只检查已审阅的公开记录，没有模型请求或自动评分服务。

## 代码如何抵达浏览器

| 环节 | 工程决定 | 核查入口 |
| --- | --- | --- |
| 定义数据 | 公开轨迹和请求快照在读取时检查结构与关联。事件有全局次序，工具调用用独立编号配对。 | [契约](../packages/contracts/src/trace.ts) |
| 执行一次任务 | 循环通过端口调用模型与工具。模型返回提议，宿主决定能否执行并记录结果。 | [循环](../packages/core/src/loop.ts) · [端口](../packages/core/src/ports.ts) · [运行时](../packages/runtime/src/runtime.ts) |
| 固定教材版本 | 六个课程标签各自绑定一个提交，代码片段、行号和章节差异通过对应版本核验。 | [源码导出](../scripts/export-course.ts) · [来源检查](../scripts/check-provenance.ts) |
| 制作可展示的回放 | 用各课历史 CLI 生成记录，导出时检查公开字段与敏感内容，人工审阅后登记。 | [导出与脱敏](../packages/runtime/src/trace/redact.ts) · [录制验收](verification/2026-12-13-t12-live.md) |
| 在静态站重放 | Next.js 导出课程。播放器按当前事件和所选任务还原可见历史，再取该任务当时的请求快照。网站只依赖契约与内核的回放导出。 | [构建期读取](../apps/web/lib/content.ts) · [静态数据源](../apps/web/lib/trace-source.ts) · [播放器](../apps/web/components/player/TracePlayer.tsx) |

### 为什么保留每次请求的副本

如果用最终消息列表重建所有历史请求，第一课第一次请求就可能提前看到文件内容。到第四课，还会丢失哪些材料被清理或替换的证据。独立快照多占一些存储空间，换来了可以逐步核查的输入。[第四课实验](https://frank-zhu2000.github.io/harness-academy/learn/context-engineering/#lab)可对照 31,339 个字符的候选请求与 21,519 个字符的摘要替换结果。这里按 JSON 文本字符计数。

### 如何判断一次运行真的做了什么

- [第二课第 8 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-02-scripted/?step=8)有两个结果都提及 `request.md`。按 `list-root` 与 `read-request` 匹配，才能分别识别目录项与文件正文。
- [第五课第 20 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-05-scripted/?step=20)保留 `HOOK_DENIED`。后置观察给出允许，也不会改变已经拒绝的写入。
- [第六课的委派源码](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#source)能验证预算对象由父子任务共享。[第 9 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-scripted/?step=9)和下一步的快照则能验证两个子任务各自收到了哪些消息。单看快照无法证明共享预算。

### 怎样使用真实模型记录

14 份回放中有 12 份脚本演示和 2 份经审阅的真实模型录制，共 511 个事件、100 份快照。其中 95 份对应模型请求，另外 4 份记录候选上下文，1 份记录载入的技能材料。脚本分支便于比较同一决定的不同结果。真实模型可能选择不同的工具和顺序，演示时请按每份记录自己的事件编号定位。

[问候文件案例](https://frank-zhu2000.github.io/harness-academy/cases/hello-workspace/?branch=live#record)的真实记录含 6 次请求、32 个事件。读回文件只证明当时读到的文本。课程没有运行生成的程序。[文档修复案例](https://frank-zhu2000.github.io/harness-academy/cases/repo-review/?branch=live#record)含 19 次请求、108 个事件，先调查坏链，再批准计划、两次写入和记忆。最后可检查[终态](https://frank-zhu2000.github.io/harness-academy/playground/repo-review-live/?step=108)与读回证据。

## 怎样复核一个版本

本轮首次导航、学习进度与六课连读的实测方法和限制见[学习路径验收记录](verification/2026-12-21-study-continuity.md)。

在完整克隆中按 [README 的本地开发说明](../README.md#本地开发)安装依赖。两套静态站各自使用本机回环端口，按顺序运行。

```sh
npm run typecheck
npm run lint
npm test
npm run verify:release
npm run build:root
npm run test:e2e:root
npm run build:pages
npm run test:e2e:pages
```

[来源检查](../scripts/check-provenance.ts)核对历史版本。[内容检查](../scripts/check-content.ts)核对课程与已登记材料。[连读测试](../tests/e2e/study-path.spec.ts)从首页开始，跨页作答、进入播放器、回到原题并继续下一课。[查证往返测试](../tests/e2e/prediction-return.spec.ts)核对正确和错误的判断、焦点、分享与浏览器后退。它们能验证交互与证据位置。解题难度和概念是否易懂仍需读者反馈。

[预测题查证](../apps/web/components/lesson/PredictionVisit.tsx)只在当前标签页内暂存一次往返所需的题号和选项。返回原题会恢复选择、反馈与焦点。刷新或切换到其他页面会结束这次查证。分享回放仍然只指定录制和步骤。

网站没有账户、服务端学习档案或模型密钥。阅读位置、最近回放步骤和手动完成记录仅保存在当前浏览器。首页六课目录提供清空入口。学习进度与第六课实验中的 Agent 记忆彼此独立。
