# 固定版本课程的生成与验证

课程源码以真实 Git 标签为依据。作者在本地生成静态 JSON 和 Diff，网站构建与浏览器展示不运行 Git，也不调用 GitHub API。

## 课程里程碑

`course-v1-base` 是第一课之前的基础提交，`course-v1-01` 至 `course-v1-06` 分别固定六课实现。每个课程标签必须解析到不同的完整 40 位提交 SHA。建立、修改和推送标签仍遵守项目的 Git 授权规则；生成命令不会创建标签，也不会切换分支。

源码文件取自标签对应提交内的 `content/curriculum.json`，再补入同一提交的课程轨迹所引用的锚点文件。不会用当前工作区的新代码解释旧课程。文件使用仓库相对路径和 `/`，拒绝绝对路径、越界组件、反斜线及编码路径。

## 生成公开内容

在仓库根目录运行：

```bash
npm run course:export -- --all
npm run content:provenance
```

完整导出先读取并校验六课，再写入：

- `apps/web/public/academy/courses/lesson-01.json` 至 `lesson-06.json`。
- `apps/web/public/academy/diffs/lesson-01.diff` 至 `lesson-06.diff`。
- `content/curriculum.json` 中六课的 `codeRef`，由 draft 改为 pinned。

每份课程包包含 `lessonId`、pinned `source`、带文本和 SHA-256 的 `files`、源码 `anchors` 及 `diff`。`source.files` 和 `files` 必须一一对应。哈希针对 Git 对象中的 UTF-8 源码内容，不根据 Windows checkout 的 CRLF 重新计算。

章节 Diff 对比前一课程标签；第一课对比 `course-v1-base`。路径限定为 `packages/contracts`、`packages/core`、`packages/runtime`、`apps/cli`、`examples`、`content/skills`，不混入网站或文章排版变化。

只想检查单课时，显式指定新的私有输出目录：

```bash
npm run course:export -- --tag course-v1-01 --destination .verification/my-course-preview
```

单课导出不会修改课程清单。已有目标先读取，所有内容先暂存，再替换目标；准备失败时保留原包，替换失败则尝试恢复原文件。恢复材料保留在报错指定的 `course-publish-*` 私有目录。多文件替换不是文件系统事务，遇到权限变化等导致回退失败时，应停止发布并根据保留材料人工核对。

## 源码锚点与来源检查

在对应课程实现的稳定位置保留中文注释：

```typescript
// @anchor model-request：发出模型请求
```

导出器从固定提交重新定位标记，不使用当前工作区的行号。相同 ID 重复、轨迹引用缺失、引用文件不一致都会失败。包内锚点必须落在已导出文件的行范围内。

`content:provenance` 是只读检查：重新从六个标签构造期望内容，对比完整 SHA、每个文件文本与哈希、锚点、内嵌 Diff 和独立 Diff。仅把篡改后的文本与哈希一起更新，仍不能通过 Git 来源核验。

TypeScript 作者接口位于 `scripts/export-course.ts`、`scripts/check-provenance.ts`，课程包 Schema 位于 `packages/contracts/src/course.ts`。Git 子进程使用 `execFile` 参数数组，限制课程标签、完整提交 SHA 和文件路径，不拼接 shell 命令。

## 独立运行历史版本

```bash
npm run course:verify -- --all
# 或只验证一课
npm run course:verify -- --tag course-v1-06
```

每次验证在 `.verification/course-history-lesson-NN-*` 新建独立副本：

1. 用 Git archive 读取对应标签，并对该命令关闭 autocrlf 转换；提取后逐个核对原文件的 Git blob 哈希。
2. 使用该标签自己的 `package-lock.json` 执行 `npm ci`，优先使用仓库缓存；缺失包仍可能访问网络，不能称为保证离线安装。
3. 运行该版本自己的 `npm test`，再运行该版本的 scripted CLI。第三、六课使用显式演示批准；样例复制到独立 workspace，避免修改原始源码。
4. 再核对全部原文件与标签 SHA，记录 `verification.json` 及 `install.log`、`test.log`、`cli.log`。

副本没有新建的 `.git`，不会复制当前 checkout 的未提交文件，也不借用当前根目录的 node_modules。每次依赖安装使用真实 npm 入口，不修改全局 npm 或 Git 配置。安装、测试和 CLI 分别有 600、180、60 秒超时；安装启用 foreground-scripts 以保留生命周期输出，失败日志也记录子进程错误原因，失败返回非零退出码。

验证目录、缓存和失败样本均不自动删除。此过程只运行固定的 scripted 演示，不访问真实模型，不执行模型生成的程序。

## 浏览器检查源码与回放

课程页的“查看本课 Diff”进入 `/diff/lesson-NN/`，对比前一课与本课固定版本。回放页底部的源码检查器显示标签、完整提交 SHA、文件选择和当前事件的锚点行范围；手机使用“源码定位”标签查看。源码和 Diff 都作为文本渲染，不执行内容中的 HTML 或脚本。

浏览器读取课程包时校验 Schema、课程 ID 和每个文件的 UTF-8 SHA-256；读取失败、损坏或哈希不符会停止展示并允许重试。这是包内一致性检查，真实 Git 来源仍由作者运行 `content:provenance` 核对。固定课程源码与轨迹录制来源分别标注，draft 轨迹不会自动变成 pinned 录制。

回放 URL 的 `step` 从 1 开始，`agent` 是筛选用的实际任务 ID；刷新保留位置，非法参数会提示回退。筛选保留全局事件序号。请求检查器只列出截至当前步骤、当前 Agent 已发生的模型请求，允许选择旧快照；“全部历史”展示已发生的公开事件，与请求工作集分别保存。

播放器聚焦时可用左右方向键跳步、空格播放或暂停。输入控件保留自己的键盘行为。1× 每秒前进一步，另有 0.5× 和 2×。暂停、跳步、切换轨迹及卸载都会撤销旧计时，末步自动暂停。

## 如何维护第一课的讲解

[第一课正文](../content/lessons/01-minimal-loop.mdx)引用[独立的作者讲解](../content/notes/lesson-01.json)。课程清单中的 `notesPath` 指向该文件。未登记讲解的课程仍使用现有正文。维护时按以下顺序核对。

1. `traceId` 对应本课首个 `traceIds` 条目。每个 `steps` 条目按回放顺序引用真实 `eventId`。播放器以事件 ID 查找讲解，正文用 `<TraceLink traceId="lesson-01-scripted" step="5" />` 链接到从 1 开始的步号。重录后逐项核对，不能用旧讲解覆盖新事件。
2. `<CodeExcerpt anchorId="tool-execute" />` 从固定课程包加载源码。`excerpts` 里的 `from` 和 `to` 是含首尾的行号，必须包含锚点。`annotations` 只写讲解和行号，不复制源码。不要在正文或讲解中粘贴一份可独立漂移的实现。
3. `<Exercise id="owner" />` 对应一道选择题。每题有唯一正确选项，每个选项提供反馈，`step` 指向验证答案的事件。`<Callout title="…">` 用于补充说明。文章内的片段链接要指向实际存在的 HTML `id`。
4. 修改后运行两个内容检查命令，再构建静态站。第一课的浏览器测试在 `tests/e2e/content.spec.ts`，覆盖目录、源码、两次请求、答题、实验和手机布局。完整的两种路径命令见[样课验证记录](verification/2026-12-12-t11-lesson-01.md)。

## 内容完整性检查（T11 进行中）

```bash
npm run content:check -- --mode draft
npm run content:check -- --mode release
```

已登记的文章、回放和 Diff 在 draft 下也必须可读取、非空且引用有效；固定课程包还要核对 Schema、源码哈希、来源和锚点。内部链接会检查路由和片段，不读取代码围栏中的示例链接，也不请求外部网站。

release 将课程数量、章节结构、固定录制来源、两个案例及独立双模式轨迹等提升为错误，不能仅靠轨迹总数达到十份就通过。非法命令参数退出 2，内容错误退出 1，通过退出 0。

T11 仍需覆盖后五课、完整案例正文、术语和逐页检查。发布前还需单独验证真实 Git 来源、历史执行、静态构建和浏览器行为。

## 任务边界

T09 固定的是课程源码与 Diff，T10 接入浏览器检查界面。已有公开轨迹保留各自原始录制信息，不能把课程包的 pinned 来源直接冒充轨迹已从历史版本重新录制。历史轨迹与真实模型录制的发布验收按后续任务和单独授权推进。
