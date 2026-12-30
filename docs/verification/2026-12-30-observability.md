# Harness 可观测性与运行分析 · 离线验收

从[评测与回归](2026-12-30-evaluation.md)进入[运行分析](../../exercises/observability/README.md)。读者用固定案例重现一份有问题的报告，然后只改 `analyze.ts`，在另一个任务上检查自己的统计方法。两份样本都来自课程内已审核的公开回放。此次没有录制新内容。

## 指标的来源和边界

- 使用公共契约解析两份录制。事件时钟见历史标签 [course-v1-06 的 recorder.ts](https://github.com/Frank-zhu2000/harness-academy/blob/course-v1-06/packages/runtime/src/trace/recorder.ts)，输入量来自[模型适配器](https://github.com/Frank-zhu2000/harness-academy/blob/course-v1-06/packages/runtime/src/models/openai-compatible.ts)返回的 prompt_tokens。模型请求、工具和审批分别用 requestId、callId 和 approvalId 配对。快照通过 snapshotId 对应到请求，再从 toolCallId 找回工具开始步。
- 只计算完整配对区间。主任务起止事件之差为观察时长。并集只算每个毫秒一次。单次录制不适合估计 P95、服务端推理时长、计费金额或策略提升比例。
- 在每次录制内，将完整工具参数按 JSON 对象键排序进行等价分组。数组维持顺序。生成文件中没有消息原文、工具参数原文或账号配置。同参尝试是查证线索，仍要区分写后读回、修复后复查和不必要的重复。
- 输入增长只比较同一执行者、同一用途的相邻请求。未知和估算保留为 null。两份录制以外的短数组用于验证边界。

| 指标 | repo-review-live | hello-workspace-live |
| --- | ---: | ---: |
| 主任务观察时长 | 41,077 ms | 10,327 ms |
| 模型、工具、审批区间数 | 19、24、4 | 6、6、2 |
| 三类区间逐段相加 | 63,134 ms | 10,352 ms |
| 全部区间去重覆盖 | 41,018 ms | 10,308 ms |
| 未覆盖 | 59 ms | 19 ms |
| 同参配对数 | 3 | 0 |
| 最大输入增长 | 第 10 到 58 步，+1,671 | 第 2 到 8 步，+191 |

## 如何复核

在安装了仓库依赖的环境，从仓库根目录运行以下命令。打包路径必须尚未存在。日常做题只需要 Node.js，无需运行这一组维护命令。

~~~sh
node --import tsx scripts/export-observability.ts
npm test -- tests/observability.test.ts tests/observability-cli.test.ts
python -B scripts/pack-observability.py .verification/observability-bundles
~~~

导出前后 `samples.ts` 逐字节相同。两次独立打包得到相同归档。起始包 8 个文件，不含参考实现和讲解。参考包 9 个文件，用参考实现替换同名入口，增加 `NOTES.md`。解压后按任务书从头运行，并使用端点扫描与反向查找的另一份实现分阶段替换三个函数，检查通过数依次为 3、6、9、12。两条报告与参考解一致。

| 包 | SHA-256 |
| --- | --- |
| Starter | 1a6b53ff2e037d24f3fb8b204c7d8acc3e58a6e11fdb52a2328f49fed530c317 |
| Reference | 7c3b8fb23e2eec841d36ddf4545a46db2ac957636e1d7d096dc0a223035df94c |

## 运行结果

在 Node.js 22.22.2 下，14 项新增测试和全仓 685 项测试通过。类型检查、lint、严格 release 检查与两套构建均退出 0。解压后运行 47 条命令，起始版及两个中间版本的 check 预期退出 1，完成版退出 0，错误参数退出 2。另用 500 组确定性生成的合成数据，与朴素实现比较三项统计，1,500 项断言通过。

首次直接用 Node 加载仓库契约失败，维护命令已改用仓库现有的 tsx。初版合并区间列表丢失请求类型，已补充联合类型。测试中的不安全匹配器已换为直接断言。复验没有放宽类型、lint 或发布规则。以上是技术验证，未进行真人学习效果测试。
