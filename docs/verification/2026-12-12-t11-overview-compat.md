# T11 系统总览：并行合并复核

**更新日期：**2026-12-12

## 这次修复

[PR #6](https://github.com/Frank-zhu2000/harness-academy/pull/6) 仅在[首页源码](../../apps/web/app/page.tsx)把该 PR 新增的 `SystemOverview` 和 `overview.css` 两条导入移到原 `Link` 导入前，避开 #7 调整数据导入的同一段。没有改变 JSX、内容、样式文件、显示位置或交互。原 [总览验收](2026-12-12-t11-system-overview.md)保留为历史证据。

- 独立 #6 候选未叠加 #7：类型与 lint 均退出 0；根路径 / `/harness-academy/` 各构建 **25 页**，各运行 [2 项总览浏览器用例](../../tests/e2e/system-overview.spec.ts)，结果 **各 2/2**。覆盖首页两个入口、三条总览路径、键盘与 390px 触控/顺序。
- #7 对应候选只稳定案例回放断言，并把 Step 4 勾选恢复为原基线；没有把 #7 的实现或提交塞进 #6。

## 与主线合并的验证

- 主线输入 `329ce50122c63b2d19138c1d16d9fba9d60c930c`（PR #8）；两个原始 PR 头为 #6 `5ba28718522157f7b44dd0f12dd523b885102421`、#7 `080fda231ce85799428e475da1a2e68603eafd14`，共同原基线 `49fd2791b33b6a4c8338812dc71722a3edc94f97`。
- 修复前，Git `merge-tree --write-tree` 退出 1，只在首页和唯一计划产生冲突，START_HERE 可自动合并。修复后从同一主线依次正向与反向合入，两次均退出 0，已测试代码树同为 `275b3369d53a47317dc282743351606c1384272c`。只在本地脱离分支的预览工作区物化文件并核对使用的 blob；索引为空、无合并提交、未修改远端分支。
- 完整预览：类型、lint、六课固定来源均通过；单测 **369/369**；draft **0 错误 / 10 提示**；release **12 项既有缺口，退出 1**。根路径 / `/harness-academy/` 分别静态构建 **各 29 页**，Edge 端到端分别 **各 39/39**。
- 预览通过实际站点核对首页总览在课表前、案例在课表后，案例的允许/拒绝回放可达且可看到终点。浏览器使用 1440px、390px 等已有桌面/触控、键盘和直接刷新校验，不代表其他浏览器、真机或真实模型验收。

复验先用项目锁定依赖，依次运行 `npm run typecheck`、`npm run lint`、`npm run content:provenance`、`npm run content:check -- --mode draft`、`npm run content:check -- --mode release`、`npm test`。用 `npm run build:web` 构建，根路径清空 `NEXT_PUBLIC_BASE_PATH`；子路径设置为 `/harness-academy` 后单独构建。运行 `node docs/handoff/tools/run-static-e2e.mjs` 或在尾部加 `/harness-academy`，组合设 `HARNESS_E2E_READER_SCOPE=integration`。在独立静态预览，用对应的 `tests/e2e` 文件筛选目标用例；两套预览串行使用 4173。

## 交接与边界

- 两个候选可在后续明确授权和复审后各自做普通快进更新，不需要把一个远端 PR 叠到另一个上。上述本地组合没有提交、推送或合并 #6/#7、删除分支、移动标签或部署。组合只是本地验收，不是远端 main 的页面状态。
- 在两项单独获准合并后，重新核对实际 main 树，两种前缀和逐页交互重新验收后，再按[唯一计划](../superpowers/plans/2026-11-28-harness-academy-v1-plan.md)维护进度。
- T12 仍需补两案例独立双模式和现有十份回放的固定来源；T13 的跨路径、无障碍与安全验收和 T14 的许可、发布、部署都不在本次授权内。
