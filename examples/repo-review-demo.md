# repo-review 演示说明

`repo-review/README.md` 与 `repo-review/docs/guide.md` 故意各含一个缺失的本地文件链接。样本不执行代码，也不发网络请求。

- `--lesson lesson-06`：两个只读调查，单独提议记忆，不修改工作区。
- `--case repo-review`：调查后确认计划，分别批准两次文档写入，实际读回与检查链接，再单独确认记忆。
- 请先把 `repo-review/` 复制到新的专用目录，再运行会修改文档的案例。
- `--state-dir` 指向仓库与工作区之外的已有私有目录。相同目录可跨次加载已确认记忆，模型不能选择具体记忆文件路径。
- 默认 scripted，不需要密钥；`--demo-approval allow|deny` 仅用于明确选择的离线演示，不能用于 live。

完整 PowerShell 复现步骤见第六课 `content/lessons/06-subagents-memory.mdx`。测试和捕获目录都保留供人工检查，不自动清理。
