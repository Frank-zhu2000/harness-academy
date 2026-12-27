# 亲手搭一个 Harness

你要给一个只会发出指令的脚本配上执行能力。它需要读取 `request.md`，准备一份问候函数，经过允许才能写入 `hello.ts`。最后，请两个只读助手分别核对需求和交付物，再让下一次会话记住空名字应该怎么称呼。

**先做第一步。** 你会看到工具读到了需求，脚本却没有回答。改完 [harness.ts](harness.ts) 里的第一段，让第二次请求把正文带回去。其余五段可以留到后面。

## 第一次运行

使用 Node.js 22.22.2，在含有 `harness.ts` 的目录打开终端。无需安装依赖、配置密钥或连接网络。含有示例解的仓库请先把练习目录复制一份，保留原件。

```sh
node --version
node demo.ts 1
node check.ts 1
```

起始版会显示 `工具 brief  成功`，紧接着是 `停止原因  limit`。你能找到第二次请求吗？此时检查应提示「工具返回后，下一次请求才带上正文」，退出码为 1。改好后重跑这两条命令。成功时应该出现以下两行。

```text
请求 2  携带的结果  brief
停止原因  done  收到需求。创建 hello.ts，导出 greet(name: string)。用中文问好，空名字用朋友。
```

**只改 `harness.ts`。** 每次做一段，先猜输出，再运行 `node check.ts 编号`。遇到失败先读那一项的提示，再按题名看 [基础检查](checks/basics.ts)、[进阶检查](checks/advanced.ts) 或 [连起来的任务](checks/journey.ts)。`node check.ts` 不带编号会按顺序检查六步，在第一个错误处停下。运行演示只观察过程，完成与否以检查结果为准。

## 第 1 步　让模型收到工具结果

在 `run` 中找出两个限制。起始版只发一次请求，而且每次准备请求时都传了空的 `rounds`。保留 `limit` 总上限，用**已发请求数**决定能否继续。把已完成的轮次复制给新请求，别让后续追加的内容改变第一份请求。

- 每次发送前都调用 `prepare`。如果放不下，返回 `context-limit`，不用把未发出的请求记入 `requests`。
- `model` 返回 `done` 时立即带回答案。返回 `call` 时调用一次 `execute`，把这批 `calls` 和 `results` 作为一轮存入完整历史。最后一次机会也要保存结果。
- 先想一想，把预算降到一次，`report.rounds` 和 `report.requests[0].rounds` 会有什么不同？

[回看第一课的请求与结果](https://frank-zhu2000.github.io/harness-academy/learn/minimal-loop/#result-code) · `node check.ts 1` 共 6 项

## 第 2 步　同一轮，两个工具

在 `readAll` 里处理每个调用，按输入顺序返回带有原 `id` 的 `{ id, ok, text }`。一个失败，其他调用仍要完成。

| 调用 | 成功时的 text | 失败时的 text |
| --- | --- | --- |
| `list` 只接受 `null` | 文件名按默认排序，用换行符连接 | `INVALID_INPUT` |
| `read` 接受非空、非纯空白的字符串 | 按原名取正文，空文件也成功 | 参数无效用 `INVALID_INPUT`，文件缺失用 `NOT_FOUND` |
| 其他工具 | 不执行 | `UNKNOWN_TOOL` |

运行 `node demo.ts 2`。如果只看 `list`，能说出需求里给空名字的称呼吗？

[回看第二课的调用配对](https://frank-zhu2000.github.io/harness-academy/learn/tools-events/#read-3) · `node check.ts 2` 共 5 项

## 第 3 步　计划通过之后

补完 `deliver`。只允许目标 `hello.ts`。计划批准后，再把 `kind: "write"`、本次编号、路径和**完整正文**交给 `approve`。任何一步被拒都返回失败，保持原文件不变，禁止重试。获准才能写入，随后用 `files.get` 读回核对。内容相同才返回成功和读回正文。失败也要保留调用编号。

```sh
node demo.ts 3 deny
node demo.ts 3 allow
```

两次演示的计划都获准。找出它们第一次分歧的位置，最后再看文件表。`done` 表示脚本停止回答，拒绝分支也能正常结束。

[回看第三课的两道审批](https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/#planning) · `node check.ts 3` 共 6 项

## 第 4 步　让旧笔记退出下一次请求

补完 `compact`。用 `JSON.stringify(request).length` 计算本练习的预算。先保留任务、记忆和最近两轮，超过上限时从最早一轮开始，整轮一起移除调用和结果，够用就停。仍放不下就返回 `undefined`。不要修改传入的历史。

运行 `node demo.ts 4 allow`。对照第二份和最后一份请求，找出 `notes` 在哪里消失。演示对长工具正文只预览前 72 个 UTF-16 代码单元。预算按完整请求计算。

[回看第四课的历史与请求](https://frank-zhu2000.github.io/harness-academy/learn/context-engineering/#history) · `node check.ts 4` 共 3 项

## 第 5 步　技能提供规范，谁来管写入？

`loadSkill` 按登记名取回完整文字，没找到时返回 `undefined`。`guardedWrite` 先检查模式和路径。只有在普通模式 `normal` 下写入 `hello.ts` 时才调用 `before`。钩子通过后再进入 `deliver`。模式或路径不符、钩子拦截时，都要拒绝且不发审批。修好起始版里只能通过计划的限制，保留第三步的两次确认。

运行 `node demo.ts 5 deny` 和 `node demo.ts 5 allow`。规范中有中文感叹号要求，草稿也满足它。拒绝具体写入时会发生什么？

[回看第五课的钩子与权限](https://frank-zhu2000.github.io/harness-academy/learn/skills-hooks/#hooks) · `node check.ts 5` 共 6 项

## 第 6 步　让两个助手复核，再开一次会话

在 `review` 里检查共享剩余次数。少于两次时一个都不启动，返回空数组。否则并发发出两份独立请求，每人只有自己的 `task`、空的 `memory` 和 `rounds`，另传只读函数。等待双方完成，按任务顺序交回。想想 `Promise.all` 能帮你做哪部分。

在 `remember` 里检查长度和授权。拒绝空白，单条最多 300，合计最多 2000，按原文的 JavaScript `length` 计算。先检查长度，再单独确认原文。只有批准才追加到 `book` 并返回 `true`。不要改动已发送的请求。

```sh
node demo.ts 6 allow
node demo.ts 6 allow save
node check.ts 6
node check.ts
```

最后一步有 6 项。全部通过会显示 `通过 32 / 32 项。` 对照上面两次演示，指出哪次写入了文件、哪次批准了记忆、哪一份新请求真正带有 `空名字用朋友`。把 `save` 去掉再试一次。

[回看第六课的跨会话记忆](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#memory)

## 交付给自己

先离开代码，凭终端记录写三句结论。每句标一条证据、一条无法证明的事。

1. 哪一次请求让脚本拿到需求正文？
2. 已批准计划，怎样判断最终有没有写出批准稿？
3. 谁看到了保存的记忆？怎样证明另一次请求也收到了它？

[类型签名](types.ts) 规定输入输出，[任务脚本](mission.ts) 提供可重复的模型和审批选择。练习用内存文件和预设回复，模拟审批只适用于这里的脚本。生成的代码仅比对文字，从未执行。预算是字符长度近似，助手各做一次只读核对。两个会话共用本进程的记忆本，关闭程序即清空。检查不衡量真实模型表现，也不替代 TypeScript 类型检查。
