# 发布核对表

本表供每次候选版本验收。进度只在[唯一实施计划](superpowers/plans/2026-11-28-harness-academy-v1-plan.md)维护。缺少真实模型录制、人工审阅、许可、部署授权或任何必需的通过证据时，不具备正式发布条件。

## 本轮授权范围

2026-12-13，用户确认保持现有仓库私有。允许本轮检查通过后提交、推送、开 PR 和合并，允许增设验证 CI。文章、原创图解和已审阅脱敏回放可公开展示，其他权利保留。教学源码和 Diff 的代码许可另定。网站会一并导出这些代码，故目前只执行私有验证，不启动部署。

用户同意在公开条件具备且套餐支持时启用 GitHub Pages，仅部署通过验收的静态站。若套餐不支持，停止部署，保持仓库私有。启用前按 [GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)核实账号套餐。仓库中的历史会话、审阅文档和恢复包不属于网站发布内容。

## 版本和内容

1. 记录准确提交、文件树、锁文件 SHA-256、Node、npm、Git、Edge 版本及检查日期。核对六个课程标签分别指向不同的预期历史提交，保留对应的原版测试和 CLI 日志。
2. 逐课核对文章、锚点、注释行、步骤、问题、演示文件和 Diff。重录后按事件语义匹配讲解。并行子任务的全局交错次序可能变化，核对每个子任务的因果次序、父任务收集记录及最终产物。
3. 正式清单须包含 `hello-workspace` 和 `repo-review`。检查六课各自的短演示、两个独立案例的脚本轨迹和真实轨迹，共至少十份独立录制。拒绝和后续会话是附加分支。每份记录都须经过[人工审阅](security.md)，并有正确的课程标签、完整提交和文件摘要。
4. 读取原始发布检查结论。临时组合、合成测试和草稿结果只用于诊断。不得把候选目录的检查结果记为真实清单的通过证据。

## 私有 CI

[站点验收工作流](../.github/workflows/pages.yml)在面向 main 的 PR 和 main 更新时运行。按官方发布记录将 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) 和 [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) 固定到完整提交，获取全部历史和标签。构建任务只读仓库，使用 Node.js 22.22.2，运行锁定安装、类型、lint、离线测试、严格来源及内容检查、子路径构建与静态校验。它不调用模型、不上传站点、不请求 Pages 部署权限。双路径 Edge 验收仍在本机执行。

## 从仓库根目录验证

使用干净的依赖目录和仓库外的临时目录。不要把模型密钥传给构建或测试。保存每条命令、执行时间和退出码。严格发布检查失败时只可继续独立的本地预览验证，不能执行发布。

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run course:verify -- --all
npm run verify:release
npm run build:root
npm run check:static -- --base-path ""
npm run test:e2e:root
npm run build:pages
npm run check:static -- --base-path /harness-academy
npm run test:e2e:pages
```

`verify:release` 串行运行真实 Git 来源校验和 release 内容校验。两个构建都先验 draft、生成类型声明并静态导出，再检查当前产物。Windows 终端省略空字符串参数时，`--base-path` 单独使用等同于根前缀。

每次成功构建保留独立快照。最新路径由 `.verification/exports/root.txt` 与 `.verification/exports/pages.txt` 指向各自目录下的 `out`。浏览器脚本按对应前缀启动和关闭本地预览，串行使用 4173 端口。保留两套报告、每页资源检查以及失败时的截图和跟踪。若复验失败，先核对构建前缀与资源，记录首次失败及修复后结果。

## 验收范围

- 两个前缀分别验证真实首页、所有课程、回放、Diff、案例、术语、关于以及预期 404。检查直达、刷新、深链接、站内导航和控制台。
- 在 1440px 和 390px 检查布局与横向滚动，实际操作键盘、触控、倍速、暂停、重置和 Agent 选择。核对降低动态效果时的行为、焦点轮廓、文本等价说明和代码滚动区。
- 记录 axe 的 serious、critical、其他问题和需人工判断的规则。自动检查不能替代读屏或真实设备签收。注明确切设备和浏览器覆盖。
- 确认发布包没有原始录制、密钥、机器路径、链接文件或浏览器端的本地运行依赖。复核依赖审计中的未处理事项及影响范围。

## 发布与回滚

只在代码和内容授权、公开范围、仓库归属、CI/CD、推送及部署均已确认后操作。检查将要上传的 `apps/web/out` 与已验收子路径快照逐文件一致，保存本次与上一个已签收产物的清单及摘要。不要把根路径产物用于 Project Pages 子路径。

部署后逐项验证真实地址、课程和播放器深链接、JSON、Diff、窄屏与未知路由。出现回归时停止继续发布，保留失败证据，重新部署上一个已签收的静态产物并复验相同路径。记录版本、操作者、时间和结果，保留 Git 历史。
