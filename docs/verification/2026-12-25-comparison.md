# 两个脚本对照实验

先在[第四课](https://frank-zhu2000.github.io/harness-academy/learn/context-engineering/#exercise)或[第六课](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#exercise)预测，选定判断后再展开结果。以下记录说明各组的条件与证据范围。浏览器展示已复核的脚本观察值，点击选项不会真正运行 CLI。

## 第四课的阈值与完成条件

检出 [course-v1-04](https://github.com/Frank-zhu2000/harness-academy/tree/6c3802d6cde47f71d0df39eb8eeac2d04f089a25)。按[实验一](../../content/lessons/04-context-engineering.mdx#practice)准备副本。保持原资料、软阈值和工具不变，只改 `packages/runtime/src/extensions/context.ts` 传入的 `hardLimit`，逐次运行下列命令。最后恢复原值 24,000。

~~~shell
npm run cli -- run --lesson lesson-04 --workspace ./examples/context-workspace --model scripted
~~~

| 硬上限 | 摘要请求 | 末次任务请求长度 | 消息数 | 脚本结果 | 退出码 |
| ---: | ---: | ---: | ---: | --- | ---: |
| 24,000 | 1 | 21,519 | 7 | completed | 0 |
| 27,753 | 1 | 21,519 | 7 | completed | 0 |
| 27,754 | 0 | 27,754 | 8 | failed · MODEL_REFUSAL | 1 |
| 40,000 | 0 | 27,754 | 8 | failed · MODEL_REFUSAL | 1 |

四组都从 31,339 清理到 27,754。长度以消息与工具定义序列化后的 JavaScript 字符串长度计算，单位为 UTF-16 码元。终端能看到请求用途和终态。要复核长度，检查脚本模型实际收到的 `messages` 和 `tools`，计算 `JSON.stringify({ messages, tools }).length`。

[宿主的预算判断](https://github.com/Frank-zhu2000/harness-academy/blob/6c3802d6cde47f71d0df39eb8eeac2d04f089a25/packages/core/src/context.ts#L81)包含等号。另一处[脚本检查](https://github.com/Frank-zhu2000/harness-academy/blob/6c3802d6cde47f71d0df39eb8eeac2d04f089a25/packages/runtime/src/models/lesson-04.ts#L31)要求末次消息列表存在 `summary` 来源。两次退出 1 均符合该脚本的拒绝条件。不能据此推断真实模型在同一预算下也会拒绝。公开的第四课回放只对应原值 24,000。

## 第六课的状态目录与首份请求

检出 [course-v1-06](https://github.com/Frank-zhu2000/harness-academy/tree/ef88e053e7a4b03c4a928aed82158afbc1abd345)。按[实验一与实验二](../../content/lessons/06-subagents-memory.mdx#practice)首次使用 A、复用 A，再用另一个新的空目录 B。工作区、脚本和演示审批保持相同。

| 状态目录 | 主任务首请求的 memory 条数 | README 子任务 | 指南子任务 | 新记忆审批次数 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A 首次 | 0 | 0 | 0 | 1 | 0 |
| A 复用 | 1 | 0 | 0 | 0 | 0 |
| B 首次 | 0 | 0 | 0 | 1 | 0 |

三次终端均出现 `MEMORY_ACCEPTED`。只在两次首次使用时出现新提议和接受事件。复用时[同一句约定直接返回 accepted](https://github.com/Frank-zhu2000/harness-academy/blob/ef88e053e7a4b03c4a928aed82158afbc1abd345/packages/runtime/src/extensions/memory.ts#L70)，原记忆文件字节不变。要判断谁读到了约定，分执行者查请求快照中 `source` 为 `memory` 的消息。参见[启动时读取](https://github.com/Frank-zhu2000/harness-academy/blob/ef88e053e7a4b03c4a928aed82158afbc1abd345/packages/runtime/src/runtime-06.ts#L21)、[子任务输入](https://github.com/Frank-zhu2000/harness-academy/blob/ef88e053e7a4b03c4a928aed82158afbc1abd345/packages/runtime/src/runtime-06.ts#L50)和[主任务输入](https://github.com/Frank-zhu2000/harness-academy/blob/ef88e053e7a4b03c4a928aed82158afbc1abd345/packages/runtime/src/runtime-06.ts#L72)。

每次运行主任务共三份请求，两个子任务各两份。所有后续请求的记忆条数与各自首份相同，主任务最后一条消息来源均为 `tool`。站内回放对应 A 的两次运行。B 为独立空目录对照。综合实战使用另一份真实录制，判断应限于那次记录。

## 复核范围

上述七组在各自版本分别跑了两轮。CLI 与同版本的观察脚本共用只读样本，分别使用独立的状态目录，核对了终态、请求及来源。两轮观察摘要逐字节一致。[构建检查](../../apps/web/lib/comparison.ts)验证固定版本、源码位置、公开回放及快照。[内容测试](../../tests/content/comparison.test.ts)覆盖错行、清理结果变化、子任务混入记忆和缺失录制。[浏览器测试](../../tests/e2e/comparison.spec.ts)核对反馈、回放定位、重试与窄屏。改参数的实测需要按上面的方法重跑，内容校验无法代替实验。
