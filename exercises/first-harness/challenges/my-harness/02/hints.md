# 按卡住的位置看一条提示

## 第 1、2 项　批准了什么

看 `node demo.ts deny`。审批人需要看到完整的写入提案，才有机会拒绝它。如果只送审一次就直接返回 `DENIED`，文件虽然没改，记录里却少了一次决定。先核对路径，再让每次拒绝都能立即返回。

## 第 3、4 项　谁能证明写入完成

在 `node demo.ts allow` 中查「写入」后面的「读取」。对照 `mismatch`。两个问候语字数相同，正文有两个字不同。还要区分读取不到的 `undefined` 和确实写进文件的空字符串。

## 第 5、6 项　原稿在哪里

执行 `node demo.ts swap`。把入口时的编号、路径、正文写在纸上。回调返回后，再看编辑器当前的三个字段。若只留下入口的三个值，之后还能从哪里读到编辑器的新值？若只留一个指向原对象的变量，又能拿什么作比较？

需要再进一步时，分别保留入口值和原对象的引用。每次批准后检查，任一字段变化就停止。即使正文只多一个空格，也要重新送审。

## 第 7、8 项　何时才能再试

同一次回调既换稿又拒绝时，先处理拒绝。回执属于旧调用，不能跟着编辑器改编号。下一次由调用方明确发起新的交付，不能复用上一次批准。对照 `node demo.ts resubmit` 中的 `w-18`。

<a id="review"></a>

## 做完再看答案

**1 选 B。** 计划获批后，仍可能拒绝写入。执行器把拒绝回执带入第二次请求，脚本才看到本次结果。可从[第三课审批绑定](https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/#read-2)回看范围和内容如何与批准对应。

**2 选 A。** 这次批准针对送审时的稿件。编辑器已经换稿，当前交付应报告 `STALE_DRAFT`，保留编辑器新稿和原文件。可对照[第五课对副本与拒绝的处理](https://frank-zhu2000.github.io/harness-academy/learn/skills-hooks/#hooks)。本题对编辑器的检查是额外练习。

**3 选 B。** 写入记录证明执行器写过一次。读回结果表明当前正文与批准稿不符。自动回滚会覆盖其他编辑者的版本。可对照[第三课的验收练习](https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/#exercise)。

## 可选的课程对照

在课程的脚本案例中，[第 15 步批准计划](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-scripted/?step=15)，[第 22 步批准写入](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-scripted/?step=22)，[第 23 步返回写入结果](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-scripted/?step=23)，[第 27 步读回正文](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-scripted/?step=27)。对照[拒绝分支的第 22 步](https://frank-zhu2000.github.io/harness-academy/playground/hello-workspace-denied/?step=22)。

这些是另一组已录制的脚本运行。它们和这次本机挑战使用各自的编号。课程链接需要联网，本地演示与验收可以全程离线。
