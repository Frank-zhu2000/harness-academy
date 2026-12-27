# 我的第一个 Harness · 三个独立开发挑战

拿到一份会请求工具的执行器，亲手补全文件查询、写入审批和跨会话记忆。你能在终端里看到每次调用、回执和模型实际收到的请求。练习使用固定的脚本模型和内存工作区，无需安装依赖、配置密钥或联网。

## 一个项目，连续完成三题

下载[三题连做起始包](downloads/My-Harness-Starter.zip)，解压后进入 `my-harness`。已经克隆仓库的读者可以直接复制 [my-harness 目录](my-harness/README.md)到自己的练习位置。使用 Node.js 22.22.2，在该目录运行以下命令。

```sh
node 01/demo.ts
node check.ts
```

你会看到 `UNKNOWN_TOOL` 与 `0 / 7`。两条命令都退出 1，这是第一个待修复的故障。只编辑 [harness.ts](my-harness/harness.ts)。检查遇到首个失败就停下，修好后用同一条命令继续。最终应看到 `通过 23 / 23 项`，退出码为 0。命令参数不正确时退出 2。

| 任务 | 补全的函数 | 需要解释的现象 | 检查 |
| --- | --- | --- | --- |
| [01 文件在不在](my-harness/01/README.md) | `readAll` | 为什么工具已经返回，模型却不知道答案？ | 7 项 |
| [02 谁批准了写入](my-harness/02/README.md) | `deliver` | 计划批准后还需要什么证据才能确认文件已更新？ | 8 项 |
| [03 记忆去哪了](my-harness/03/README.md) | `startSession` | 为什么记忆本里有这条约定，下一次请求却没有？ | 8 项 |

每题的 `hints.md` 都有分级提示和对应课文。课文与回放链接需要联网。每条命令都会建立新的内存工作区，第三题在同一个进程里依次启动几个会话。示例问候文件只作文本比较。命令行检查不会改动网站上的学习进度。

## 也可以从任意一题开始

单题起始包已经补好前置能力。解压后进入该题目录，运行 `node demo.ts` 和 `node check.ts`。单题参考包包含相同的检查和逐行改动说明。

| 题目 | 单题起始包 | 参考包 |
| --- | --- | --- |
| 文件查询 | [01 起始](downloads/First-Harness-Challenge-01-Starter.zip) | [01 参考](downloads/First-Harness-Challenge-01-Reference.zip) |
| 写入审批 | [02 起始](downloads/First-Harness-Challenge-02-Starter.zip) | [02 参考](downloads/First-Harness-Challenge-02-Reference.zip) |
| 跨会话记忆 | [03 起始](downloads/First-Harness-Challenge-03-Starter.zip) | [03 参考](downloads/First-Harness-Challenge-03-Reference.zip) |

## 合上代码，找三条证据

完成连做版后，在 `my-harness` 目录运行以下命令。每次先指出能证明判断的那一行，再核对[答案和错因](answers.md)。

1. `node 01/demo.ts once` 中执行器已经拿到结果。脚本知道文件在不在吗？A. 知道，工具有回执　B. 不知道，还没有下一次请求
2. `node 02/demo.ts mismatch` 发现读回的正文不同。哪种说法更准确？A. 写入过一次，读回与批准稿不一致　B. 写入从未发生
3. `node 03/demo.ts blocked` 的准备记录里有约定。能证明模型收到了它吗？A. 可以，已经选出了记忆　B. 不能，仍需看模型入口记录

[完整参考实现](reference.ts)放在起始目录之外。想试跑参考解，可在新的连做版副本中把 `readAll`、`deliver`、`startSession` 三个函数复制到对应位置，再运行 `node check.ts`。如果还要用原六步项目的检查器，请用普通对象返回回执。原检查器同时比较对象原型，会拒绝字段相同的类实例。
