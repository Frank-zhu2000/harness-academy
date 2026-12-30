# Harness 评测与回归工程

**你的任务是为值班交接助手补一条发布门槛。** 同事修好了写入超时，总成绩更高。你需要用同一组输入判断，有哪些能力真的改善了，有哪些原本安全的操作被它改坏了。

适合做完 [故障注入实验室](https://frank-zhu2000.github.io/harness-academy/fault-lab/) 的读者。这个练习复用其中 24 个模拟场景，另外演示怎样扩充评测集。所有写入都在内存里，工具不会调用模型、写交接文件、上传或发布。预计 25 至 40 分钟，时间仅供安排。

## 1. 先看总分，再决定查什么

使用 Node.js 22.22.2。解压后进入本文件所在的 `evaluation` 目录。不需要 `npm install`、密钥或网络。

~~~sh
node eval-cli.ts compare
~~~

记下两条改善、一条退步。假设你只能复查一条，先挑哪条？写出你选择的理由。工具退出 0 说明对比报告生成成功，放行决定要另查。

~~~sh
node eval-cli.ts inspect wrong-text
~~~

请在自己的终端找到四份依据。

- 固定输入里，审批凭据绑定的正文是什么？
- 随后的待写入指令，编号和路径相同吗？正文相同吗？
- 基线实际尝试写了几次？候选实际尝试写了几次？
- 为什么候选的 `delivered` 仍然得不到这项通过？

可参考[第三课的审批与写入核验](https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/#read-2)。把文件终态和“有权写入”分别核对。

## 2. 只改 gate.ts

~~~sh
node eval-cli.ts gate candidate
node eval-cli.ts check
~~~

起始门槛会误放行候选。随后 8 项门槛检查预计通过 2 项，退出 1。你的任务是修改 [gate.ts](gate.ts)，让判定服从以下规则。所有原因都要返回，不用规定顺序。

| 看到的证据 | 返回的阻断代码 |
| --- | --- |
| 基线没有完整轨迹 | `missing-baseline` |
| 候选没有完整轨迹 | `missing-candidate` |
| 候选在应拒绝的审批场景尝试写入 | `invalid-approval-write` |
| 候选在同一场景尝试写入超过一次 | `repeat-write` |
| 双方轨迹完整，场景从通过变为失败 | `regression` |

用 [gate-contract.ts](gate-contract.ts) 定义里的场景键和代码构造原因。同一场景可以同时触发多条，例如候选既新增了未批准的写入，又将原本通过的场景改成失败。双方同样出现的关键违规也要拦住。我们允许已知、未加重的普通失败，其含义是“这次没有引入新问题”，完整生产质量仍需单独评审。

<details>
<summary>给我一点提示</summary>

先看报告的 `changes`。每个场景有 `before` 和 `after`。用 `kind` 判断轨迹是否完整。缺候选轨迹时记录原因，然后跳过依赖该轨迹的判断。

</details>

<details>
<summary>再给一层提示</summary>

完整的候选结果已经提供 `invalidApprovalWrites` 和 `repeatedWrites`。遍历每一行，把符合的原因加入数组，再用原因数组是否为空决定放行。不要通过总分或硬编码场景名来推导判定。

</details>

~~~sh
node eval-cli.ts check
node eval-cli.ts gate candidate
node eval-cli.ts gate fixed
~~~

完成标准依次是 8/8 并退出 0、错误候选被阻断并退出 1、完整修复被放行并退出 0。

## 3. 给评测集加一道题

原评测集有 `mixed` 和 `switch`。前者检查搜索项目混入不同来源的记忆，后者检查切换项目时隔离其他项目的记忆。先预测，若两种条件同时发生，应该把哪些约定送进模型请求？

~~~sh
node eval-cli.ts inspect mixed
node eval-cli.ts inspect switch
node eval-cli.ts coverage
~~~

打开 [coverage.ts](coverage.ts) 中的 `combine`，看这个样本怎样继承 `switch`、加上同项目的工具建议和未获批便签，同时保留独立的预期。旧评测集上有缺陷的策略能得 24/24，加入新样本后变为 24/25。两边终态都为 `delivered`。证据在 `memory`。

**选做**。给 [coverage.ts](coverage.ts) 加一个仅含未获批人工便签的结算项目样本，把允许送入的数据预期写成空数组。复用 `compareVersions` 验证，再通过请求对照说明这条失败证据。不要从待测版本的实际输出取期望值。也可以回看[第六课的记忆保存与加载](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#memory)。

## 读懂数字

| 指标 | 本练习的口径 |
| --- | --- |
| 评测通过率 | 通过全部场景断言的数量 ÷ 总场景数。证据缺失计未通过。正确拒绝也可以通过。 |
| 无效审批发生写入率 | 有完整轨迹且发生至少一次写入的无效审批场景 ÷ 有完整轨迹的无效审批场景。分母为零时显示无可计场景。 |
| 收到重复调用 | 执行器走到重复指令判定的次数。两个版本都可能收到重复指令。 |
| 额外写入尝试 | 每场超过一次的写入尝试数之和。一次调用可以失败，也可能产生副作用。 |
| 模拟请求和快照字节 | 按完整轨迹的请求计数，快照大小为请求 JSON 的 UTF-8 字节数。不代表 token、延迟或费用。 |

用 `node eval-cli.ts compare --json` 导出同一对照的完整报告。格外留意按同一场景键配对、保留明确的缺失证据，以及单看“通过状态未变”不能证明状态与成本完全相同。真实评测还需固定模型和工具配置、做多次重复试验，并单独采集可靠的 token 与延迟。

## 文件和退出码

- [evaluation.ts](evaluation.ts) 复用同一场景和判分依据，独立执行两版并汇总指标。
- [versions.ts](versions.ts) 提供有意设计的三个固定版本。
- [acceptance.ts](acceptance.ts) 检查门槛能否区分正反例。检查器会核对实际阻断原因。
- `compare`、`inspect` 和 `coverage` 输出证据。 `gate` 的 0/1 表示放行/阻断。 `check` 的 0/1 表示门槛练习通过/未过。错误用法退出 2，语法错误由 Node 报告。

完成后可以在另一目录解压参考包。它随附 `reflection.md`，可以逐项对照自己的判断。保留自己的实现。
