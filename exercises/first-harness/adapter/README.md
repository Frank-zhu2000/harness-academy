# 选做 · 把自己的 Harness 接入真实模型

工具能读到文件，为什么第二次请求还没发出？先改一处回填，再决定是否值得为真实请求付费。

## 先复现

使用 Node.js 22.22.2。解压 [进阶练习包](https://frank-zhu2000.github.io/harness-academy/downloads/First-Harness-Adapter.zip) 到新目录，在能同时看到 `harness.ts` 和 `adapter` 的那一层打开终端。不需要安装依赖。包里的 `harness.ts` 是六步参考实现。已经做完毕业项目，可以把**自己写好的**同名文件复制到这个新目录，保留原项目。

从仓库阅读时请留意，仓库根练习的 `harness.ts` 仍是六步起始代码。请使用独立进阶包，或先在自己的副本里完成第二步 `readAll`。

```sh
node adapter/demo.ts
node adapter/check.ts
```

预期两条命令都退出 1。第一条显示 `MISSING_RESULT`，工具从内存里的 `request.md` 读到了需求。第二条显示「通过 1 / 6 项」。执行器在本机检查即将发出的消息，发现只有模型的调用，缺少工具结果，提前停下了。第 1 项只检查 `readAll` 和单次预算，尚未运行 `bridge`。若第 1 项失败，先检查自己的 `readAll`。

## 只改 [bridge.ts](bridge.ts)

打开 `adapter/bridge.ts`，保留长度检查。回执比调用少一条或多一条时，都抛出 `new Error("MISSING_RESULT")`。输入 `assistant` 是模型刚说的「请调用这些工具」，`results` 按调用顺序排好了。你的函数要把两者拼成下一次请求的历史。

1. 第一条放完整的 `assistant`，包括它发出的整批 `tool_calls`。不要修改输入。
2. 遍历每一份结果，依次追加一条 `role` 为 `"tool"` 的消息。把结果的 `id` 原样放进 `tool_call_id`。即使连续两次读取相同文件，也要分别使用各自的编号。工具消息只放 `role`、`tool_call_id` 和 `content` 这三个字段。
3. `content` 必须是字符串。将本条结果的 `{ ok, text }` 用 `JSON.stringify` 编码，如果继续请求模型，同一批里失败的结果也要回填。返回完整数组。

先自己写。卡住时对照 [消息类型](protocol.ts) 的 `History` 和 [第二课的工具调用配对](https://frank-zhu2000.github.io/harness-academy/learn/tools-events/#read-3)。最后再打开 [参考函数](solution.ts)。

## 预测后再运行

```sh
node adapter/check.ts
node adapter/demo.ts
node adapter/demo.ts once
node adapter/demo.ts change
```

| 要验证的事 | 你能看到的证据 |
| --- | --- |
| 六项是否通过 | 进阶离线检查显示 6 / 6。它还会换编号、对调成功与失败项的顺序。 |
| 哪次请求带上正文 | 默认演示的请求 1 没有正文。请求 2 的工具消息带上 `tool_call_id` 和文件内容，回答为「朋友」。 |
| 看见工具成功就够了吗 | `once` 把预算降到一次。读取成功，但没有请求 2，停止原因是 `limit`。这个对照按预期完成，退出 0。 |
| 回答是背出来的吗 | `change` 只把内存文件里的约定改为「同学」。请求 1 相同，核对请求 2 的 `text` 和回答是否一起变化。 |

打开 [lab.ts](lab.ts) 的 `simulate`，找到第一轮返回的 `id: "call_73"`，再对照终端中第二次请求的 `tool_call_id`。这是离线样本的编号，别写死在解法里。真实模式只打印摘要。

这四条命令全程离线。进阶六项、自记的六步和基础项目的 32 项检查彼此独立。失败时 [检查文件](checks.ts) 会告诉你下一处该核对什么。

## 卡住时按现象回看

- **读取成功但没有请求 2**。回看[第一课的写回代码](https://frank-zhu2000.github.io/harness-academy/learn/minimal-loop/#result-code)，再[对照第 5、6 步](https://frank-zhu2000.github.io/harness-academy/learn/minimal-loop/#context)。只给一次请求预算时，会在回填前停下。
- **编号错配**。核对[第二课的配对过程](https://frank-zhu2000.github.io/harness-academy/learn/tools-events/#read-3)。本练习中，原调用的 `assistant.tool_calls[i].id` 应与 `results[i].id` 和回执的 `tool_call_id` 一致。
- **部分失败时丢了回执**。回看[第二课的失败与边界](https://frank-zhu2000.github.io/harness-academy/learn/tools-events/#limits)。第 6 项还会测试第三条调用，以及结果数量不符的输入。根据提示区分需要保留的失败回执和根本缺失的回执。

## 自愿使用真实服务

**可能产生费用。** 只在自己信任的本机代码和服务上操作。先读代码，尤其是自行替换的文件。本练习没有操作系统级隔离，和你的程序处于同一进程的代码可以读取环境变量。不要使用公司文件或个人数据。

选择支持非流式 Chat Completions、函数工具与 `max_tokens` 的模型。仅在专用终端的当前进程通过可信的密钥管理工具注入下列三个环境变量。只设置变量不会自动联网。

| 名称 | 应当提供的值 |
| --- | --- |
| `MODEL_BASE_URL` | 你核对过的 HTTPS 服务基址，可包含版本路径，例如 `https://api.example.invalid/v1`。示例不可连接。程序会追加 `/chat/completions`。 |
| `MODEL_ID` | 该服务提供的模型标识。 |
| `MODEL_API_KEY` | 只属于该服务的密钥。不要把它放进代码、命令参数、聊天、网页或截图。 |

确认服务地址、模型、余额和费用后，才执行以下命令。结束后关闭专用终端。

```sh
node adapter/demo.ts live --confirm
```

程序先重跑离线自检。通过后向你指定的服务发送固定问题、只读工具说明和模型标识。若成功读取，会再发送第一份助手调用和对应回执。工具只能读取固定的内存样本，不读磁盘，不写文件，不执行代码。原练习的模拟审批不会进入真实任务。网页不接收你的代码、密钥或结果。

每次运行**最多两次模型请求**，单次限时 30 秒，单次请求设置 `max_tokens=512`，响应最多 64 KiB。禁止重定向，不自动重试。服务报告的输入和输出 token 分开显示，缺项标为未知。以服务账单为准。超时也可能已经计费，重新执行是新的一轮。

## 读懂一次失败

- `NO_CALL` 表示模型直接回答。即使猜对称呼，也没有工具调用作为证据。
- `NO_READ` 表示所有调用都没有读到样本，省下第二次请求。同一批里有成功和失败时，会把整批结果按原编号返回。
- `CALL_AGAIN` 表示第二次仍要求工具，预算用尽即停。`ANSWER_MISMATCH` 表示去掉首尾空白后，回答与目标不同。多写标点或解释也会判错。
- `REFUSED`、`TRUNCATED`、`INVALID_RESPONSE` 分别指拒绝、输出截断或无法验证的响应。只支持现代 `tool_calls`，不转发隐藏推理或提供方自定义字段。需要特殊字段的模型可能不兼容。
- `CONFIG` 先核对三项配置。`AUTH`、`RATE_LIMIT`、`HTTP`、`NETWORK`、`TIMEOUT` 对应鉴权、限流、服务非成功响应、网络和超时。不要贴出密钥或原始响应排错。

「请求带有正文」只说明客户端提交给传输层的内容。「取得 JSON 响应」只说明服务返回了可解析的数据。只有读到了样本、第二次请求携带原编号回执、响应有效且答案去掉首尾空白后恰好等于目标称呼，才报告 `done`。仍不能凭一次回答推断模型的内部思考过程。

想追到源码，可从 [异步循环](lab.ts) 的两处 `await ask` 开始，接着看 [消息转换](protocol.ts) 和 [本机传输器](transport.ts)。这条两轮任务使用原生 `fetch`，不沿用课程 CLI 的 SDK 重试策略。
