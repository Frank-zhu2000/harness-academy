# 从这里接手

**2026-12-12 最新进度**　T11 步骤 2 的六课正文已合并；步骤 3 的首页系统总览已通过双路径本地验收。先读[系统总览交付与接手说明](../verification/2026-12-12-t11-system-overview.md)，核对当前分支、工作区和授权。下一项是步骤 4；release 仍有 12 个缺项，不可发布。下方 11 月 30 日 ZIP 是历史检查点。

## 2026-11-30 交接包基线

1. 若要复原 11 月 30 日的检查点，请按打包说明检出包内的 `codex/t11-content-completeness`。要继续最新开发，先查 [PR #4](https://github.com/Frank-zhu2000/harness-academy/pull/4) 的合并状态，合并后从最新 `main` 建立开发分支。
2. 先读 [详细交接](2026-11-30-agent-handoff.md)。其中列出状态、代码地图、剩余任务、命令、授权边界和已知问题。
3. 再读 [第一版设计](../superpowers/specs/2026-11-28-harness-academy-v1-design.md) 与 [唯一实施计划](../superpowers/plans/2026-11-28-harness-academy-v1-plan.md)。从 T11 步骤 2 继续，步骤 5 的检查器也只完成首批规则。
4. 执行详细交接中的安装与验证命令。当时的开发基线为 **331 项测试**，draft 为 **0 错误 / 41 提示**，release 为 **43 错误**，不能发布。
5. 需要源码/历史恢复时看 [打包说明](packages/README.md)。外层 ZIP 含源码 ZIP、Git history.bundle 和 SHA-256 清单；依赖通过 package-lock 重装，密钥不在包中。

当时的恢复验收中，干净安装、类型、14 项内容回归、lint、来源与 25 页静态构建通过。浏览器整轮为 **15 通过 / 1 失败**，失败的第四课用例单独复核通过。见[历史待办](packages/RESTORE_ISSUES.md)与[恢复回执](packages/restore-verification.json)。12 月 12 日的样课改动已经修正刷新时序，两种路径均重新完成整轮浏览器验证。

## T11 步骤 4：案例导读、术语表和关于页

独立分支已完成双路径本地验收。见[详细验证和接手说明](../verification/2026-12-12-t11-case-intros.md)：四个页面、各案例实际回放、构建与测试证据、12 项既有发布缺口，以及后续授权边界。此记录不改变并行的步骤 3 状态。

重要入口：

| 内容 | 文件 |
| --- | --- |
| 当前项目规则 | 根 `AGENTS.md` |
| 原始用户决策与历次进度 | 根 `CODEX_HANDOFF.md` |
| T11 当前实现 | `scripts/check-content.ts`、`tests/content/curriculum.test.ts` |
| T11 步骤 5–6 验证与接手 | [内容门槛与静态逐页验收](../verification/2026-12-12-t11-content-qa.md) |
| 当前验证范围与待办 | [T11 第一课样课](../verification/2026-12-12-t11-lesson-01.md) |
| 可上传的历史验证证据 | [evidence/README.md](evidence/README.md) |
| 静态预览与 E2E 辅助脚本 | `docs/handoff/tools/` |
| PR #1 R1 原审阅报告副本 | [reviews/pr1-review-original.md](reviews/pr1-review-original.md) |

11 月 30 日的授权仅覆盖交接上传。12 月 12 日用户进一步授权本次样课经检查后更新并合并 PR #4。后续 Git 操作、公开发布与真实模型调用仍需各自的授权。保留用户本地未跟踪的原审阅报告。

可直接复制给下一位 agent：

```text
请先核对当前 SHA、分支、工作区和验证结果，保护未提交的改动。阅读 AGENTS.md、docs/handoff/START_HERE.md 和最新验证记录。按唯一设计与计划，在获准后继续 T11 步骤 4。不重做已验收的步骤，不另建计划。没有新授权，不开启 Work 或 Codex 任务、不额外启动子代理或使用其他模型。不移动课程标签或伪造录制，不放宽 release 检查。后续提交、推送、合并、真实模型、CI/CD 和发布按我的新授权执行。
```
