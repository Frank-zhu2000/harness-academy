# 发布核对表

本表供每次候选版本验收。进度只在[唯一实施计划](superpowers/plans/2026-11-28-harness-academy-v1-plan.md)维护。缺少真实模型录制、人工审阅、许可、部署授权或任何必需的通过证据时，不具备正式发布条件。

## 本轮授权范围

2026-12-13，作者确认允许课程站公开展示原创文章、图解、脱敏回放、教学源码、版本差异（Diff）和回放中的代码，保留其他权利。第三方资料按各自许可使用。本项目未另行授予开源许可。

首次在私有仓库启用 Pages 时，GitHub 返回 HTTP 422，提示当前套餐不支持。用户随后明确授权公开原仓库及其历史，包括分支、PR、会话、审阅原文和恢复包。排查密钥与原始录制后，已将 `Frank-zhu2000/harness-academy` 改为公开并启用 Pages 的 GitHub Actions 模式。只允许发布通过验证的静态产物。历史交接包、会话、审阅记录、原始录制、个人配置和测试缓存不属于站点产物。

## 检查与手动发布

[验收工作流](../.github/workflows/pages.yml)对面向 `main` 的 PR 和 `main` 更新执行只读构建。按发布记录固定 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) 和 [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) 的完整提交。获取全部历史与标签后，用 Node.js 22.22.2 运行锁定安装、类型、lint、离线测试、严格来源及内容检查、子路径构建与静态校验。构建不需要模型密钥。双路径 Edge 验收在本机执行。

仅当发布授权仍有效、主线通过验收并确认待发布的提交后，才可在 Actions 选择 `课程站验收 → Run workflow → main`。也可从该仓库运行 `gh workflow run pages.yml --ref main`。记录实际运行的 `head_sha`，与验收提交对照。

1. [upload-pages-artifact v5.0.0](https://github.com/actions/upload-pages-artifact/releases/tag/v5.0.0) 只打包 `apps/web/out`，请求保留 30 天。上传前拒绝符号链接、目录链接与硬链接。
2. [deploy-pages v5.0.1](https://github.com/actions/deploy-pages/releases/tag/v5.0.1) 只消费成功构建的产物。按 [Pages 官方工作流要求](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 将写权限限制在部署任务，环境为 `github-pages`，只允许 `main`。部署任务不检出源码。
3. 记录实际 URL、提交、运行编号、部署编号、产物编号、摘要与到期时间。通过线上验收后再更新项目入口。仅更新文档不会触发部署。

## 版本和内容

1. 记录准确提交、文件树、锁文件 SHA-256、Node、npm、Git、Edge 版本及检查日期。核对六个课程标签分别指向不同的预期历史提交，保留对应的原版测试和 CLI 日志。
2. 逐课核对文章、锚点、注释行、步骤、问题、演示文件和 Diff。重录后按事件语义匹配讲解。并行子任务的全局交错次序可能变化，核对每个子任务的因果次序、父任务收集记录及最终产物。
3. 正式清单须包含 `hello-workspace` 和 `repo-review`。检查六课各自的短演示、两个独立案例的脚本轨迹和真实轨迹，共至少十份独立录制。拒绝和后续会话是附加分支。每份记录都须经过[人工审阅](security.md)，并有正确的课程标签、完整提交和文件摘要。
4. 读取原始发布检查结论。临时组合、合成测试和草稿结果只用于诊断。不得把候选目录的检查结果记为真实清单的通过证据。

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

每次成功构建保留独立快照。最新路径由 `.verification/exports/root.txt` 与 `.verification/exports/pages.txt` 指向各自目录下的 `out`。浏览器脚本按对应前缀启动和关闭本地预览，串行执行。服务器只监听 127.0.0.1，由系统分配空闲端口并传给 Playwright。保留两套报告、每页资源检查以及失败时的截图和跟踪。若复验失败，先核对构建前缀与资源，记录首次失败及修复后结果。

## 验收范围

- 两个前缀分别验证真实首页、所有课程、回放、Diff、案例、术语、关于以及预期 404。检查直达、刷新、深链接、站内导航和控制台。
- 在 1440px 和 390px 检查布局与横向滚动，实际操作键盘、触控、倍速、暂停、重置和 Agent 选择。核对降低动态效果时的行为、焦点轮廓、文本等价说明和代码滚动区。
- 记录 axe 的 serious、critical、其他问题和需人工判断的规则。自动检查不能替代读屏或真实设备签收。注明确切设备和浏览器覆盖。
- 确认发布包没有原始录制、密钥、机器路径、链接文件或浏览器端的本地运行依赖。复核依赖审计中的未处理事项及影响范围。

## 上线检查与回滚

上线后在实际子路径检查首页、课程深链接和刷新、回放中的请求与审批、静态 JSON、Diff、手机宽度、控制台和预期 404。将在线关键文件与这次上传产物的内容摘要核对。

- 每次签收都记录 Pages 部署任务 ID，保存当前及上一份已签收的静态产物和 SHA-256。首次上线前没有上一份线上版本，保留独立离线快照供本地恢复演练。
- 发现回归时先停止新发布，保留失败证据。确认上一份产物仍可用、摘要一致、回滚授权有效，并核对运行编号和部署任务 ID。依照 [GitHub 任务重跑说明](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)，在允许重跑的期限内用 `gh run rerun <上次运行编号> --job <上次部署任务ID>` 仅重跑该次部署，复用已签收产物。不要重跑构建来冒充原始产物。
- 如果产物已经失效或无成功线上版本，停止自动回退。先在隔离目录校验留存归档和子路径，确认恢复方式及授权。留存包不能混入新的源码或私有目录。
- 回退后复验相同路径、响应码和关键文件摘要，记录时间与结果。在当前主线提交修复，保持标签和 Git 历史不变。
