# 从第一项失败开始

## 第 1、2 项　取哪一本

先打开 [types.ts](../types.ts)，比较 `Loop` 和 `Request` 的 `memory`。`run` 在没收到初始记忆时会使用什么？输入的 `loop` 恰好少了哪个字段？

需要再往前一步时，先只做 `books.get(project) ?? []`。把拿到的记录放进一份新的循环选项，再交给 `run`。前两项应能通过。不要把收集记忆的 `Map` 整本传进去。

## 第 3、4 项　有空位也要停

从右向左读这三张纸条，分别是「短句」「落款附上完整部门名」「空名字用朋友」。8 个单位放入最后一条后还剩 2 个。中间整条放不进去，就到这里为止。跳过中间一条会让前后失去连续性。

只要记住第一张入选纸条的位置，最后取一次 `slice`，就不必在原记忆本上做删除或反转。

## 第 5、6 项　保留原文与时间顺序

空格和换行也占长度，重复记录在本题里按原样保留。`run` 会在启动时保存副本。`change` 的第二次请求应该多出工具回执，但此时不能多出新记忆。试着只在调用 `run` 前选一次记录。

## 第 7、8 项　准备与发送

在 `blocked` 中先找「准备请求时的记忆」，再找「模型请求次数」。能否看到「模型实际收到的请求」？如果总是能看到，检查你有没有丢掉原来的 `prepare`。也不要给 `limit` 另设默认值，0 次就是 0 次。

<a id="review"></a>

## 做完再看答案

**1 选 B。** A 只能说明记录已经存在。要证明另一次运行拿到了这条记录，读它实际发送的请求或模型入口快照。回到 `node demo.ts save`，遮住「保存到 hello」一行，再读会话 B 的请求。

**2 选 B。** 同一个会话沿用开头选出的记忆。选 A 混淆了下一轮请求与下一次会话。运行 `node demo.ts change`，先看 B 的两次 `memory`，再看 C。B 的第二次请求里多出的 `rounds` 记录了工具调用及结果。

**3 选 A。** `prepare` 收到的是待发送的内容，返回 `undefined` 时，模型没有机会作答。选 B 把请求准备当成了实际发送。运行 `node demo.ts blocked` 查停止原因和次数。

<a id="course"></a>

## 到课程中找同类证据

- [第六课 · 确认记忆](https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#memory)使用同一状态目录中的 `memory.json`。重复原文可以不再次审批，本题的数组则保留每一条已交给它的记录。
- [首次运行第 36 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-scripted/?step=36)接受保存。继续看第 37、38 步，模型收到的是工具回执，来源为 `tool`。
- [下一会话第 2 步](https://frank-zhu2000.github.io/harness-academy/playground/lesson-06-next-session/?step=2)主任务首次请求的 `source` 已含 `memory`。对照上一次接受的原文。第 9、10 步的子任务请求没有这条记忆。
- [真实案例第 106 步](https://frank-zhu2000.github.io/harness-academy/playground/repo-review-live/?step=106)能看到保存回执。整段录制没有下一次会话的加载证据。另一个脚本回放里的原文也不同，不能拿来替这段真实录制证明后续加载。

课程链接需要联网。这道练习用本进程里的两个或三个会话，另加练习专用的项目名和连续尾部规则。它没有实现重启后的持久化。
