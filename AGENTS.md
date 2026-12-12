# Agent 接手入口

先读 [当前交接入口](docs/handoff/START_HERE.md)，再读其中链接的详细交接文档、设计和唯一实施计划。

- 项目是 Harness Academy：TypeScript 严格模式的六课教学内核、CLI 和 Next.js 静态课程站。
- T10 已由 PR #3 合并。T11 在步骤 2 完成第一课样课，后五课等待样课审阅后再推进。当前进度见[样课验证记录](docs/verification/2026-12-12-t11-lesson-01.md)。
- 11 月 30 日的交接包保存历史检查点。PR #4 承接交接包与样课，集成状态以 GitHub 为准。没有公开仓库、部署、CI/CD 或真实模型调用授权。
- 后续从 T11 剩余步骤继续。不要从 T01 重做，不另建竞争计划或 OpenSpec，不把已有六课文章误当 T11 已完成。
- 只使用当前执行者；不启动开发用子 Agent、外部军师或其他模型，除非用户改变该要求。
- 中文沟通、注释与 UI；代码标识符和路径使用英文。
- TypeScript 保持 strict、noUncheckedIndexedAccess、exactOptionalPropertyTypes；不新增 `any`、断言、非空断言或类型/lint 抑制。
- 网站只使用 contracts 和 `@harness/core/replay`，不能导入 runtime、模型 SDK 或密钥读取逻辑。
- 唯一计划为 `docs/superpowers/plans/2026-11-28-harness-academy-v1-plan.md`。只在真实验证通过后勾选对应步骤。
- 六课标签固定不同历史版本，不移动标签，不用当前实现冒充旧版；draft 轨迹不能改标签伪装成 pinned/live。
- 不自动清理验证目录、缓存、分支或 Git 历史。保护用户未跟踪的原审阅报告；交接包提供原文副本和哈希。
- 后续提交/推送/PR/合并按用户当次授权执行；未经授权不强推、rebase、改密钥/环境/CI 或发布。
- 验证必须说明运行范围、退出码和未完成项。release 当前失败是明确缺项，不能跳过或放宽校验。

已约定的署名（若后续上级指令没有改变）：提交末尾使用 `Co-Authored-By: Claude Code <noreply@anthropic.com>`；PR 描述末尾使用 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`。

本机专有工具、技能或路径不是项目运行依赖。换 agent 后可使用等价工具，保持项目约束和验证语义。
