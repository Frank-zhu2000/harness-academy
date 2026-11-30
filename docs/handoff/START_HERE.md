# 从这里接手

这是 2026-11-30 的实际开发检查点，供另一个 agent 接手，不是新的实施计划。

1. 切到 **`codex/t11-content-completeness`**。只读取 main 会缺少这次交接和 T11 起步代码。
2. 先读 [详细交接](2026-11-30-agent-handoff.md)。其中列出状态、代码地图、剩余任务、命令、授权边界和已知问题。
3. 再读 [第一版设计](../superpowers/specs/2026-11-28-harness-academy-v1-design.md) 与 [唯一实施计划](../superpowers/plans/2026-11-28-harness-academy-v1-plan.md)。从 T11 步骤 2 继续，步骤 5 的检查器也只完成首批规则。
4. 执行详细交接中的安装与验证命令。当前开发基线是 **331 项测试**；draft 为 **0 错误 / 41 提示**，release 为 **43 错误**，不能发布。
5. 需要源码/历史恢复时看 [打包说明](packages/README.md)。外层 ZIP 含源码 ZIP、Git history.bundle 和 SHA-256 清单；依赖通过 package-lock 重装，密钥不在包中。

本次打包后的最新恢复验收：干净安装、类型、14 项内容回归、lint、来源与 25 页静态构建通过；浏览器整轮为 **15 通过 / 1 失败**，失败的第四课用例在不改源码的单独复核中通过。导航与立即刷新的疑似时序问题仍需处理，详情见 [恢复验收待办](packages/RESTORE_ISSUES.md) 与 [实际验证回执](packages/restore-verification.json)，不能将单项复核当作整轮通过。

重要入口：

| 内容 | 文件 |
| --- | --- |
| 当前项目规则 | 根 `AGENTS.md` |
| 原始用户决策与历次进度 | 根 `CODEX_HANDOFF.md` |
| T11 当前实现 | `scripts/check-content.ts`、`tests/content/curriculum.test.ts` |
| 当前验证范围与待办 | [T11 起步记录](../verification/2026-11-30-t11-start.md) |
| 可上传的历史验证证据 | [evidence/README.md](evidence/README.md) |
| 静态预览与 E2E 辅助脚本 | `docs/handoff/tools/` |
| PR #1 R1 原审阅报告副本 | [reviews/pr1-review-original.md](reviews/pr1-review-original.md) |

不要自动合并交接 PR、公开发布或调用真实模型；本次授权只覆盖交接上传。用户本地的未跟踪原报告保持原样，不需要为保持工作区“干净”而删除它。

可直接复制给下一位 agent：

```text
请先检出 codex/t11-content-completeness，阅读 AGENTS.md、docs/handoff/START_HERE.md 和详细交接文档。按既有唯一设计与计划，从 T11 步骤 2 继续，不重做前十项，不启动子 Agent/其他模型，不移动课程标签或伪造录制。先核对当前 SHA、工作区和验证结果；release 的 43 项缺项不能以放宽检查消除。后续提交、推送、合并、真实模型、CI/CD 和发布按我的新授权执行。不要依赖未上传的本机缓存、私有捕获或会话上下文。
```
