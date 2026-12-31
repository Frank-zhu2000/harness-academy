# 任务被预算拦住后，下一班可以接着做吗？

5 毫秒时，指南页的请求没发出去，介绍页还在途。到 10 毫秒，介绍页的正文和账单都核对过了。你要交付能确认的部分，并判断指南页是否具备另行启动的条件。

使用 Node.js 22.22.2，进入本 README 所在目录。仓库读者从 exercises/budget-recovery 开始。无需安装依赖、配置密钥或联网。命令中的 approve-guide 是预设的教学样本。它不会请求真实批准，不执行工具，也不会发出模型请求。实验不会修改工作区文件。

~~~sh
node recovery.ts inspect paused
node recovery.ts inspect settled
node recovery.ts inspect settled approve-guide
node --test policy.test.ts cli.test.ts
~~~

起始包有意给出过宽松的判断，首次自检预计通过 3/17。只修改 policy.ts，直到 17 项检查全部通过。失败时先看用例名称、实际值和预期值。终端自检退出 1 表示还有待修，退出 0 表示全部通过。输入未登记的命令或选项退出 2。inspect 只读模拟报告，即使恢复被拦也退出 0。

## 第一步　只交付已经核实的成果

在 handoff 内先列出两项教学任务，介绍页 intro 和指南页 guide。某项要进入已核实清单，既要有属于它的回执，也要有独立产物核对标记 verified。其余保留在待完成清单，顺序是介绍页、指南页。主任务的预留和账单从来不在交付清单里。

账本和交付物各有证据。即使用量未知，经核对的正文也可以随交接交付，同时明确账本还有待核项。首次停止原因应照原记录呈现。

## 第二步　用当前条件重新检查被拦住的请求

只评估最初因点数或 token 不足而被阻止的原请求。使用当初记录的报价。输出 eligible 时只表示可以另行启动，模型请求仍未发出。原账本、停止原因和过去审批都保持原样。

| 顺序 | 发现的问题 | 原因 |
| --- | --- | --- |
| 1 | 任一回执记录超额 | OVER_RESERVATION |
| 2 | 任一已发请求缺少可靠结算，或账本仍有预留 | OPEN_USAGE |
| 3 | 没有因点数或 token 不足而停下 | NOT_BUDGET_PAUSE |
| 4 | 找不到与首次停止吻合的拒绝记录，或目标已经发过 | NOT_BLOCKED_REQUEST |
| 5 | 当前时刻无效或早于最新账本记录 | STALE_CLOCK |
| 6 | 没有针对这一个请求的模拟批准 | APPROVAL |
| 7 | 已到截止时间、请求次数用尽、token 或点数不够 | DEADLINE、REQUEST_LIMIT、TOKEN_LIMIT、CREDIT_LIMIT |

对照两种额度下的恢复判断。33 点仍不够，因为已结算 16 点，原报价还需 18 点。34 点恰好够。工具次数不参与这笔模型请求的判断。零预留也可能有未知用量，应查回执来源和结算状态。超额回执保留实际用量，即使最初的停止原因是其他事情。

~~~sh
node recovery.ts inspect tight approve-guide
node recovery.ts inspect unknown approve-guide
node recovery.ts inspect overrun approve-guide
node recovery.ts inspect expired approve-guide
~~~

## 做完后解释三个问题

1. 哪一条证据说明介绍页已经核实，哪一条只说明费用已经结算？
2. 为什么新批准和足够额度仍不能证明指南页已经发出？
3. 为什么第一次记录的是额度不足，后来却还会因超额回执停住？

本练习使用上一模块的预算模拟器和固定工作项。模拟审批只比较任务编号，尚未处理实际系统里的身份、审批有效期、同意范围和执行时的原子预留。真实系统还要在发出前重新核对并占用额度。
