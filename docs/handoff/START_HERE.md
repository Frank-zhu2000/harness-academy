# 从这里接手

**[课程站已上线](https://frank-zhu2000.github.io/harness-academy/)**　[首次发布验收](../verification/2026-12-13-t14-pages.md)记录首次签收的提交、产物与回滚依据。后续版本以 [Pages 工作流](https://github.com/Frank-zhu2000/harness-academy/actions/workflows/pages.yml)和实际站点为准。

**2026-12-25 · 独立查证**　综合实战默认打开完整事件列表，手动切换引导可查看精选记录。见[查证与模拟记录](../verification/2026-12-25-independent-practice.md)。

**2026-12-25 · 课内对照**　第四课比较摘要阈值与脚本的完成条件，第六课用三个状态目录场景核对主任务和子任务的请求。见[实验记录](../verification/2026-12-25-comparison.md)。

**2026-12-23 · 综合实战**　从第六课和文档修复案例进入[实战](../engineering-tour.md#综合实战)。四项判断复用已审阅的真实录制，单独记录完成标记。见[验收记录](../verification/2026-12-23-practicum.md)。

**2026-12-23 · 七道诊断练习**　每课「失败与边界」提供判断、反馈与证据，第六课有两题。见[导读入口](../engineering-tour.md#七道诊断练习)与[验收记录](../verification/2026-12-23-diagnosis.md)。静态浏览器测试在回环地址使用动态端口。

**2026-12-21 · 首次导航和继续学习**　[工程导读](../engineering-tour.md)列出三组演示与源码入口。[学习路径验收](../verification/2026-12-21-study-continuity.md)记录公网采样、两套构建和六课连读。学习进度仅保存在读者浏览器，直接访问回放仍按 URL 定位。

**2026-12-18 · 阅读与回放改版**　首页、六课和案例可按步骤进入播放器，旧版章节差异链接继续可用。[改版验收记录](../verification/2026-12-18-reader-edition.md)列出交互路径与验证范围。

**2026-12-13 · 课程站接手入口**　已在 `bcf89313` 完成 [T11 主线复验](../verification/2026-12-12-t11-main.md)。T12 经[真实录制与人工审阅](../verification/2026-12-13-t12-live.md)后完成登记，T11 步骤 5 已在登记后的开发副本通过。先读[唯一计划](../superpowers/plans/2026-11-28-harness-academy-v1-plan.md)、[历史录制验收](../verification/2026-12-13-t12-historical-recordings.md)、[安全边界](../security.md)和[发布核对表](../release-checklist.md)。旧材料中的“样课待审”和“下一项是步骤 4”仅适用于对应的历史检查点。

- **录制**　两个案例均由用户在交互终端逐次审批。无须再调用真实模型。禁止自动代批、用脚本响应充当真实响应，或把当前运行标记为历史提交。
- **站点**　正式清单登记 12 份脚本录制与 2 份真实录制。六个源码版本、讲解和两个案例已通过严格检查。基线的 12 项错误和候选的 3 项错误保留在各自历史记录中。
- **验收与后续**　[T13 两套静态导出](../verification/2026-12-13-t13-static.md)均通过。原仓库现已公开，Pages 使用手动发布。当前部署以 GitHub 的成功记录和线上复验为准。具体范围见[发布核对表](../release-checklist.md)。
- **交接**　先核对实际 HEAD、远端主线、未提交文件和课程标签。开发副本的本地进度不能直接当作远端状态。不要复制原始录制、个人配置及运行缓存。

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
| 录制与交接边界 | [第一课历史录制](../verification/2026-12-13-t12-lesson-01.md)和[六课历史录制](../verification/2026-12-13-t12-historical-recordings.md) |
| 可上传的历史验证证据 | [evidence/README.md](evidence/README.md) |
| 静态预览与 E2E 辅助脚本 | `docs/handoff/tools/` |
| PR #1 R1 原审阅报告副本 | [reviews/pr1-review-original.md](reviews/pr1-review-original.md) |

11 月 30 日的授权仅覆盖交接上传。12 月 12 日用户进一步授权本次样课经检查后更新并合并 PR #4。后续 Git 操作、公开发布与真实模型调用仍需各自的授权。保留用户本地未跟踪的原审阅报告。

可直接复制给下一位 agent：

```text
请先核对当前 SHA、分支、工作区和验证结果，保护未提交的改动。阅读 AGENTS.md、docs/handoff/START_HERE.md 和最新验证记录。按唯一设计与计划，先核对最新主线、当前部署与后续变更的授权范围。不重做已验收的步骤，不另建计划。没有新授权，不开启 Work 或 Codex 任务、不额外启动子代理或使用其他模型。不移动课程标签或伪造录制，不放宽 release 检查。后续提交、推送、合并、真实模型、CI/CD 和发布按我的新授权执行。
```
