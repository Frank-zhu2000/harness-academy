# 三道开发挑战的课程站验收

从[首页六课目录](https://frank-zhu2000.github.io/harness-academy/#curriculum)或[毕业项目的最终验收](https://frank-zhu2000.github.io/harness-academy/first-harness/#verification)进入[开发挑战](https://frank-zhu2000.github.io/harness-academy/challenges/)。离线练习和七个 ZIP 来自 [#25](https://github.com/Frank-zhu2000/harness-academy/pull/25)，本次站点接入以 `8a70b836e629be076e0eaa975b185ed9bc33cdb2` 为基线。以下数据来自本机独立构建。

## 怎样验收一题

使用 Node.js 22.22.2。解压[连做包](../../exercises/first-harness/challenges/downloads/My-Harness-Starter.zip)后进入 `my-harness`，只编辑根目录的 `harness.ts`。先用起始代码重现故障，再改函数并检查。单题包从解压后的项目目录直接运行命令，去掉题号目录。完整规则见[分题任务书](../../exercises/first-harness/challenges/README.md)。

| 任务 | 修复后运行 | 要查的证据 | 课程对照 |
| --- | --- | --- | --- |
| 文件查询 · 7 项 | `node 01/demo.ts once` | 执行器已收到两条回执。请求预算只有一次。去掉 `once` 后，第二次请求才带上回执。 | [第一课第 6 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-01-scripted/?step=6) |
| 写入审批 · 8 项 | `node 02/demo.ts deny` | 计划获批、写入被拒。检查两次送审的内容、零次写入和第二次请求里的 `DENIED`。 | [第三课拒绝分支第 23 步](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-denied/?step=23) |
| 记忆加载 · 8 项 | `node 03/demo.ts blocked` | 准备阶段能看到约定，模型调用次数仍为零。换成 `save` 检查会话 B 的第一次实际请求。 | [第六课新会话第 2 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-next-session/?step=2) |

回放和开发挑战展示相同机制，任务内容、调用编号和步骤可能不同。完成后在连做包根目录执行 `node check.ts`。检查从第一道未通过的题目停下。参考实现应通过 23 项。模型与审批由脚本模拟，文件和记忆只在本次进程内存在。

## 验证范围

- `npm run typecheck`、`npm run lint`、`npm test`、`npm run verify:release` 均退出 0。59 个文件共 599 项单测通过，固定版本核对通过，严格内容检查 0 错误、0 提示。
- 分别执行 `npm run build:root` 和 `npm run build:pages`，退出 0。每套本机快照含 35 个读者页面、3 个框架错误页和 10 份下载。七个挑战包在静态构建末尾从练习目录复制。直接启动 Next 开发服务不会经过这一步，下载验收使用独立静态导出。
- 设置 `HARNESS_E2E_READER_SCOPE=integration`，串行执行 `npm run test:e2e:root` 与 `npm run test:e2e:pages`。Edge 159.0.4402.78 两套各 198/198，均退出 0，无跳过或重试。每套含 8 项挑战专测、35 个页面直达与刷新记录、预期 404、72 份 axe 结果。axe 未报告违规，每套有 50 份扫描的文字对比度需进一步判断。
- 对上面的对比度提示另做抽查。Pages 本机导出在 1440 和 390 像素下检查新页面、两个入口和相关进度，共 46 个页面状态。使用实际渲染与隐藏文字后的配对截图核对背景，三个图示函数名的文字对比度为 8.94∶1，抽测最低约 4.95∶1。原有页面中的其他提示仍保留。
- 两条路径各用 Edge 下载 7 个包，逐字节核对下载包与原件，并检查包内 71 个条目，每轮执行 47 条命令。起始代码的预期失败如实保留。逐题应用参考实现后通过挑战 23/23、原六步 32/32 和 117 个记忆场景。两套的下载验收均退出 0。
- 桌面与触控模拟分别从两个入口进入，三题逐题选错后点击课文和回放，核对标题、步骤、事件与快照。两条路径各 16/16，退出 0。手机可先看事件标题和步数，继续下滑检查详情。
- 首版在 320 像素宽度把 `startSession` 分成两行，回归测试退出 1。修复后 320、390 和 801 像素下均显示完整函数名。补充走查覆盖 320 至 1440 像素的 10 种宽度、90 次选项反馈和 50 次布局检查，退出 0。

选择题可立即改选，切题清除答案。仅手动标记保存在当前浏览器，独立清除三题不会改变六课和毕业项目的记录。站点不接收代码或终端结果。测试未调用真实模型，未做实体手机、人工读屏或真人学习效果测试。
