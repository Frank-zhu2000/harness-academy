# Harness Academy 详细开发交接

日期：2026-11-30，Asia/Shanghai。接手对象：另一位开发 agent。本文记录可复核的实际状态；设计与任务定义仍以原设计、原计划为准。

## 1. 最先确认的状态

| 项目 | 交接状态 |
| --- | --- |
| 仓库 | 私人仓库 `Frank-zhu2000/harness-academy` |
| main | `a4e4df9fb0262271a1ebde90694f238b4cbe4278`，T10 已合并 |
| 接手分支 | `codex/t11-content-completeness`，包括 T11 起步与交接材料 |
| 代码阶段 | T01—T10 已实施；T11 仅勾选步骤 1，其余未完成 |
| 当前测试基线 | 30 个文件 / 331 项通过；新内容检查器贡献 14 项 |
| 内容级别 | draft：退出 0，0 错误 / 41 提示；release：退出 1，43 错误 |
| 线上状态 | 没有 GitHub Pages 部署，没有 CI/CD，没有真实模型录制 |
| 来源状态 | 六课源码/章节 Diff 是 pinned；原公开轨迹仍为各自 draft 录制来源 |
| 权限 | 本轮仅授权交接提交、推送及上传；未授权合并当前交接 PR 或公开发布 |

接手分支的新提交 SHA 以 GitHub 分支、交接 PR 或压缩包 `MANIFEST.json` 为准。文档不会在自己的提交中硬编码自身 SHA。压缩包来源提交和之后只添加归档/回执的提交可能不同；以 manifest 的 `sourceCommit` 恢复代码检查点。

## 2. 文件阅读顺序和权威级别

1. 根 `AGENTS.md` 和本文件：当前接手约束、实际状态。
2. `docs/superpowers/specs/2026-11-28-harness-academy-v1-design.md`：唯一产品设计、范围、数据真实性与验收条件。
3. `docs/superpowers/plans/2026-11-28-harness-academy-v1-plan.md`：唯一实施计划，T11 的五个未勾选步骤就是后续入口。
4. `scripts/check-content.ts` 和 `tests/content/curriculum.test.ts`：这次新增的实际代码和行为回归。
5. `docs/verification/2026-11-30-t11-start.md`、`2026-11-30-t10.md`、`2026-11-29-t09.md`：执行范围、结果、失败修复与限制。
6. 根 `CODEX_HANDOFF.md`：最初用户决策与历史检查点。其“原始交接时未开始”等段落是历史，不能覆盖本文件的当前状态。
7. `docs/handoff/evidence/`：从本机验证记录精选并去除机器根路径的证据。它们是历史结果，不表示接手后的新修改已经验证。

不要重开产品方向问卷、另写竞争计划或为流程初始化 OpenSpec、多模型框架、CI/CD。此前用户明确要单执行者推进。

## 3. 取得完整工程

优先从 GitHub 检出交接分支；需要该私人仓库的读取权限，不能把 token 写入命令、文件或交接文档：

```bash
git clone --branch codex/t11-content-completeness https://github.com/Frank-zhu2000/harness-academy.git
cd harness-academy
git fetch --tags
git status --short --branch
git log -3 --oneline
```

已有 checkout 时，先检查未提交改动，再决定切换分支；不要覆盖其他会话工作，不自动 stash/reset。此分支包含未完成但可继续开发的 T11 检查点，不应直接称 T11 已交付。

如果只能取得打包文件，按 `docs/handoff/packages/README.md` 从 `history.bundle` 克隆。单独源码 ZIP 不含 `.git`，不能用于真实 Git 来源或历史标签验证；bundle 补齐这些必需对象。

## 4. 环境和最短验证路径

已实测 Windows 10、PowerShell、Node `22.22.2`、npm `10.9.7`、Git `2.49.0.windows.1`。package.json 是版本约束的权威；React/Next/Vitest/Playwright 具体版本由锁文件固定。

从仓库根目录执行：

```bash
npm ci --cache .npm-cache --registry https://registry.npmjs.org
node -e "require('node:fs').mkdirSync('.verification',{recursive:true})"
npm run typecheck
npm run lint
npm test
npm run content:provenance
npm run content:check -- --mode draft
npm run content:check -- --mode release
```

最后一条在当前状态应退出 1；这是明确尚未完成的发布内容，不是安装错误。非法 `--mode invalid` 退出 2。新 agent 修改后必须用自己的结果更新记录，不能把这里的 331 或 43 当永远不变的断言。

`.npm-cache` 和 `node_modules` 不打包：它们可重建且有平台差异。首次 npm ci 可能需要网络，不能声称整个恢复过程保证离线。Git 历史可从 bundle 离线恢复；没有凭证、模型 endpoint 或密钥配置的前置要求。

## 5. 静态构建和浏览器验收

网站用 `output: export`、`trailingSlash: true`；实际产物是 `apps/web/out/`。Next dev 不能替代静态验收。

PowerShell 根路径：

```powershell
$env:NEXT_PUBLIC_BASE_PATH = ''
npm run build:web
node docs/handoff/tools/run-static-e2e.mjs
```

PowerShell Project Pages 子路径：

```powershell
$env:NEXT_PUBLIC_BASE_PATH = '/harness-academy'
npm run build:web
node docs/handoff/tools/run-static-e2e.mjs /harness-academy
```

POSIX shell 对应命令：

```bash
NEXT_PUBLIC_BASE_PATH='' npm run build:web
node docs/handoff/tools/run-static-e2e.mjs
NEXT_PUBLIC_BASE_PATH=/harness-academy npm run build:web
node docs/handoff/tools/run-static-e2e.mjs /harness-academy
```

辅助 runner 来自 T10 已使用的验证脚本：在 127.0.0.1:4173 提供本轮静态产物，运行 Playwright，再关闭自己启动的服务。不要杀死其他会话占用该端口的进程；正常退出后应看到端口不再监听。单独预览可运行 `node docs/handoff/tools/serve-static.mjs /harness-academy`，由启动者负责停止。

当前 Playwright 配置使用系统 `msedge` channel。新环境没有 Edge 时需要安装对应浏览器或采用经验证的本地配置；不要声称已经跨平台浏览器验收。T13 的正式跨平台构建/服务封装尚未完成，handoff 辅助脚本不代表 T13 已交付。

Next/Link 的 href 不手动加 basePath；fetch JSON 等原生资源通过 `assetPath` 加前缀。build 会运行 `scripts/normalize-next-static-export.mjs`，修正静态分段文件路径；不要删掉这个已验证的步骤。

## 6. 代码地图与边界

| 位置 | 职责 / 接手注意 |
| --- | --- |
| `packages/contracts/src` | Zod 运行时 Schema 和推导类型：课程、来源、轨迹、消息与工具 |
| `packages/core/src/loop.ts` | 纯循环、模型/工具边界、预算与终止；不直接访问宿主文件系统 |
| `packages/core/src/context.ts` | 截断、清理、摘要及请求工作集；不可改写历史快照 |
| `packages/core/src/replay.ts` | 浏览器可用的纯回放：step 投影、Agent、URL、requestId 快照 |
| `packages/runtime/src` | 文件工具、权限、Hooks、Skills、子任务、记忆、录制与模型适配器 |
| `apps/cli/src/main.ts` | 已实现六课与两个案例执行路径；写入/记忆有单独审批 |
| `apps/web` | 静态页面和纯回放；不能导入 runtime、模型 SDK 或密钥逻辑 |
| `apps/web/lib/content.ts` | 当前服务端课程加载；T11 要扩展案例、术语、讲解加载 |
| `apps/web/components/player` | Controls、AgentTabs、ContextInspector、CodeInspector、CourseDiff 等 |
| `content/curriculum.json` | 课程目录唯一清单；当前 `cases` 仍为空数组 |
| `content/lessons` | 六篇已有实质文章，但尚未统一 T11 九段结构与受控 MDX 源码引用 |
| `apps/web/public/academy` | 公开的课程 JSON、十份 draft scripted 回放与六个 Diff |
| `scripts/export-course.ts` | 从真实 Git 标签导出固定代码、锚点和 Diff |
| `scripts/verify-course.ts` | 恢复各历史标签、独立安装/测试/CLI，材料保留在忽略目录 |
| `scripts/check-provenance.ts` | 用真实 Git 对象逐个核验固定课程来源 |
| `scripts/check-content.ts` | T11 新增首批内容检查器；不是完整最终发布门槛 |
| `tests/e2e` | 当前 16 项浏览器用例；配置不自行提供静态服务 |

TS 保持 strict、noUncheckedIndexedAccess、exactOptionalPropertyTypes。不用 `any`、`as`、非空断言或忽略类型来过检查。新外部数据先按现有 Zod Schema 解析，不把 JSON 当可信业务类型。

## 7. T11 已完成到哪里

原计划步骤 1 完成；步骤 5 的检查器只打了基础，仍未勾选。实际增加：

- `checkContent(root, mode): Promise<{errors: string[]; warnings: string[]}>`。
- 已登记文章/回放/Diff 的存在、非空、JSON/Schema、课程归属检查。
- 固定课程包的来源配对、UTF-8 SHA-256、锚点和独立 Diff 一致性。
- 站内路由/文件/片段、`CodeExcerpt`/`TraceLink` 引用；忽略代码围栏，拒绝不安全协议与越界路径。
- release 的六课、两个案例、固定来源、章节/运行指令及独立双模式轨迹规则。
- 明确校验 capture.mode，不因轨迹总数到十份就把 scripted 算作 live。
- 14 项真实文件夹具回归，含正向合成完整夹具、错误引用、源码篡改和片段边界。

合成测试夹具只在 `.verification/content-test-*` 中使用，不能上传为实际课程录制。不要把测试里 `capture.mode=live` 的合成值拿去冒充真实模型结果。

### 当前 41/43 的含义

draft 的 41 项提示 = 10 份回放未固定来源 + 31 个文章章节尚未与规范标题对齐。release 把这些升为错误，另有“两个完整案例”和“独立双模式轨迹”两项，因此为 43 错误。

这些不是所有发布缺项的最终清单。当前检查器尚未完整覆盖案例正文、术语、notes、关于页以及逐页 UI，后续必须补规则，不能把 43 清零就宣称正式发布完成。

## 8. 下一步开发（链接原计划，不另起一套）

### T11 剩余五步

1. **步骤 2：统一六课正文。** 按原计划顺序补齐目标、相对新增机制、最小机制、固定源码、逐步回放、本地复现、失败边界、练习和答案。保留已有有价值内容与 UI 风格，不把正文换成目录。
2. **步骤 3：首页与系统总览。** 表达输入→模型→工具请求→权限→执行→结果回填→上下文管理，有等价文字说明。现有首页只有最小循环示意，不是完整系统总览。
3. **步骤 4：两个案例、术语、关于页。** 新增案例/术语/notes 数据与路由，说明任务、产物、复现、scripted/live、安全和参考来源。没有许可决定时，不擅自增加某种 LICENSE。
4. **步骤 5：扩展检查器。** 接入新正文与数据的完整跨文件引用、练习和真实命令、受控 MDX 组件；保持 `content/curriculum.json` 的权威性。真实 Git 真实性仍需 `content:provenance`，结构检查不能取代它。
5. **步骤 6：逐页浏览器检查。** 新建 `content.spec.ts`，从清单遍历课程/案例/术语，检查标题、上下课、回放入口、404、手机宽度与静态深层刷新。

计划接口还包括 `loadCases(): Promise<CaseEntry[]>`、`loadGlossary()`，以及受控 `CodeExcerpt`、`TraceLink`、`Callout`、`Exercise`。当前 `mdx-components.tsx` 只是透传；不要把这些当已经存在。CodeExcerpt 从固定课程包读文本，不手写另一份源码展示。

### T12—T14

- **T12：捕获与公开导出。** 字段白名单、脱敏、历史版本短回放、两个案例双模式录制。六课短轨迹要从各自标签真正运行；hello 对应第三课，repo-review 对应第六课。
- **真实模型门槛：** 用户还未授权 live 调用。先说明任务、endpoint（不显示 key）、最多请求量与拟公开字段，得到授权并由用户配置后再调用。不能为了 release 通过更改 capture/source 标签。
- **T13：完整静态/路径/安全/可访问性验收。** 正式跨平台 build:root/build:pages、静态扫描、控制台/网络、键盘/axe、两种部署路径；现有 T10 浏览器验证只覆盖当时页面与交互。
- **T14：授权后才准备/执行发布。** 许可、仓库可见性、CI/CD、Pages 公开部署均未获授权；不要提前创建 workflow，不伪造上线状态。

## 9. 历史来源和 PR

| 标签 | 固定完整 SHA | 当时独立原版测试数 |
| --- | --- | ---: |
| course-v1-base | 8cf6f740144869d1f2c7c99c6528c17859e25768 | — |
| course-v1-01 | 4922e79f900f30bfb023f8efd4a609cb3b8ea6ad | 157 |
| course-v1-02 | 7719c4bc117accdd59875152774153df0df376b6 | 163 |
| course-v1-03 | 7f36727bed4d90c27a51ce497751b831160d9ee0 | 191 |
| course-v1-04 | 6c3802d6cde47f71d0df39eb8eeac2d04f089a25 | 219 |
| course-v1-05 | 5430a7f1cabc4e8b88b49f122c96cdd8ded58773 | 238 |
| course-v1-06 | ef88e053e7a4b03c4a928aed82158afbc1abd345 | 275 |

六个课程 SHA 必须不同；`course-v1-06` 不能移到 T09/T10。固定内容共 61 份文件引用、63 个锚点。七个标签已推送，并收录到 history.bundle。

| 已合并 PR | 内容 | squash 提交 |
| --- | --- | --- |
| #1 | 第六课与 R1 修复 | ef88e053e7a4b03c4a928aed82158afbc1abd345 |
| #2 | 固定源码、Diff、来源与历史验证 | e97d1aa7849a21aa4b19d7f7d124335d1af2c2a1 |
| #3 | T10 播放器、上下文与源码/Diff 界面 | a4e4df9fb0262271a1ebde90694f238b4cbe4278 |

PR #3 原 head 为 `51c9e7b84199d94a2c4fa3bd2965546cdeeb3142`，已验证树为 `14c89a7ee133f01b1991bee3e69d17a2e62a98c9`，与合并树一致。不要重复创建/合并 #1—#3。

## 10. 不能丢失的已修复问题和环境经验

- **R1：结构化链接结果容量。** 小结果保持 JSON 数组；同时检查 16 KiB UTF-8 字节与 8192 个 JS 字符，超限明确错误，不返回截断 JSON 成功。原审阅报告副本仅作历史，R1 已修复，不能按旧报告把现状当仍未修复。
- **父子快照串看。** T10 修正按 Agent/请求定位，不能退回“全局最后快照”。Agent 筛选不重排事件全局序号，URL step 对外从 1 开始。
- **静态资源 basePath。** Next/Link 与原生 fetch 的前缀规则不同；根路径成功不等于子路径成功。
- **CRLF。** 当前 checkout 可以有 CRLF，但固定源码哈希针对 Git UTF-8 blob。历史 archive 使用命令级 `core.autocrlf=false`/`core.eol=lf`，不改用户全局配置。
- **happy-dom。** 新测试固定 20.8.0；21.0.4 的声明曾引用 Node 22 类型中不存在的接口。不要用 skipLibCheck/断言掩盖兼容问题。
- **Windows 子进程。** 受限沙箱曾有 spawn EPERM；应走宿主允许的权限通路，不放宽工程规则。自动权限审核超时不等于命令已执行，先读结果再决定是否按提示重试。
- **慢启动。** 个别真实文件/Git 测试用例有 20 秒有界超时；六历史安装最多 600 秒。不要全局增大超时或 `.skip` 测试隐藏失败。
- **命令与工具。** gh 偶发 HTTP/2 EOF 时，已用进程级 `GODEBUG=http2client=0` 解决；Git 凭据走现有 gh auth，不导出 token，不改全局凭据配置。
- **数据与权限。** 案例写入必须用拷贝工作区；批准计划不等于批准每次写入或记忆。目录策略不是 OS 级隔离；记忆存储不是多进程数据库。

## 11. 授权和协作规则

默认中文；代码注释和 UI 中文；标识符/路径英文。保持单执行者与既有视觉风格。用户可以改这些偏好，但不能从一个请求推导出更广泛的高风险授权。

- 本轮允许：打包当前 T11 检查点、文档、证据和必要工具；提交、推送到现有私人仓库并建立交接 PR。
- 本轮不允许：合并当前 T11/交接 PR、公开仓库、启用 Pages、修改 CI/CD、付费/真实模型调用或读取密钥。
- 后续 Git 集成按“独立 codex 分支→验证→提交/推送/PR→用户确认后合并”。不强推、rebase、reset --hard 或移动课程标签。
- 不清理临时目录/缓存/分支/原始报告。当前用户原审阅报告保持未跟踪；交接包放逐字副本，SHA-256 为 `5D15A857CE9A22B62A387A788DAC7F581F4EFB3D45AE024A9BDA089338A29EB7`。
- 当前约定的提交与 PR 署名见根 AGENTS.md；如未来上级指令改变则遵循新指令。

## 12. 交接包的边界

包含当前全部受版本控制源码、测试、锁文件、样例、课程包、十份公开回放、六份 Diff、设计/计划/验证文档、原审阅副本、精选证据和 Git 历史。

不包含 node_modules、平台二进制缓存、构建产物、浏览器安装、.env、凭证、私有原始捕获、全部失败临时目录或宿主用户目录。这些既不是源码依赖，也不应整目录上传；依赖通过锁文件安装，构建/测试材料可按命令再生。没有声称无需网络即可装依赖或现状已可发布。

压缩包与 source/file manifest 的完整性及恢复验证结果看 `docs/handoff/packages/`。交接 GitHub PR 的状态以远端为准，详细文档不把“已准备”伪写成“已上传”。
