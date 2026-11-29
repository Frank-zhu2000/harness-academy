# 第四课只读演示资料

`notes-a.md`、`notes-b.md`、`notes-c.md` 是固定的公开样本。重复行用于触发教学字符预算，不是实际项目文档，也不包含可执行指令。

从仓库根目录运行：

```powershell
npm run cli -- run --lesson lesson-04 --workspace ./examples/context-workspace --model scripted
```

脚本模型故意返回较长的公开教学注记。真实文件工具读取三份样本后，运行时清理第一轮的工具正文，随后以摘要替代第一轮完整消息。最近两轮、系统规则与当前用户任务保持可见。运行不写入此目录，不执行任何代码，不调用真实模型。

字符限制计入消息、调用参数和工具定义的 JSON 序列化结果，使用 JavaScript UTF-16 长度；它不是 token 计费或模型实际窗口。
