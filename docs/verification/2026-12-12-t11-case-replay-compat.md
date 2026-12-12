# T11 案例导读：回放 URL 与并行合并复核

**更新日期：**2026-12-12

## 这次修复

- [PR #7](https://github.com/Frank-zhu2000/harness-academy/pull/7) 的旧断言把完整 URL 与没有查询的地址等值比较。此前同一静态产物的子路径首轮 **38/39**、原样复验 **39/39**；唯一失败实际进入了正确拒绝播放器，但初始化将首步规范为 `?step=1`。见 [PR #8 主线验证记录](https://github.com/Frank-zhu2000/harness-academy/blob/329ce50122c63b2d19138c1d16d9fba9d60c930c/docs/verification/2026-12-12-t11-content-qa.md)。
- [案例 E2E](../../tests/e2e/case-intros.spec.ts) 对两个案例共四个入口均先核对原始 `href`；真实点击后核对精确 origin 和 pathname、无 hash，仅接受空查询或 `?step=1`。允许执行和拒绝的原终点事件断言保留。没有改播放器、业务页面、试验数据、超时或重试。
- 将唯一计划的 Step 4 精确还原为原基线的未勾选行，使 #7 相对于其原始基线不再修改计划；[原案例验收](2026-12-12-t11-case-intros.md)和 START_HERE 的历史证据未移除。是否勾选留给 #6/#7 各自获准合并后、在实际 main 重跑验收时决定。
- 独立 #7 候选未叠加 #6：类型与 lint 均退出 0；根路径 / `/harness-academy/` 各构建 **29 页**，各运行 4 项案例浏览器用例，结果 **各 4/4**。包括两案例的四条实际回放、术语表/关于页、键盘、390px 与未知案例。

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
