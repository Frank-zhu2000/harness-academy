# 可恢复交接包

本目录保存本次交接的压缩包和完整性清单。它是私人仓库中的开发检查点，不是产品 release、公开发布或已完成的 T11。

外层文件：`harness-academy-handoff-2026-11-30.zip`。

包内：

- `source.zip`：来源提交的全部受版本控制文件，LF 字节来自 Git archive；不含 .git、node_modules 或私有捕获。
- `history.bundle`：来源分支、main、HEAD 与七个课程标签的必需 Git 对象，支持不依赖 GitHub 的历史恢复。
- `MANIFEST.json`：来源 commit/tree、标签、组件大小与 SHA-256、源码逐文件校验值及排除范围。
- `RESTORE.md`：恢复步骤与当前开发状态。

相邻 `manifest.json` 和 `SHA256SUMS.txt` 记录外层压缩包的哈希；`restore-verification.json` 记录实际恢复检查。来源检查点提交与之后增加压缩包/回执的提交不同，这是为避免把一个包递归打进自己；来源以 manifest 的 `sourceCommit` 为准。

恢复建议：

```powershell
Get-FileHash .\harness-academy-handoff-2026-11-30.zip -Algorithm SHA256
Expand-Archive .\harness-academy-handoff-2026-11-30.zip -DestinationPath .\handoff-unpacked
git -c core.autocrlf=false -c core.eol=lf clone --branch codex/t11-content-completeness .\handoff-unpacked\history.bundle .\harness-academy-restored
Set-Location .\harness-academy-restored
git show-ref --tags
npm ci --cache .npm-cache --registry https://registry.npmjs.org
node -e "require('node:fs').mkdirSync('.verification',{recursive:true})"
npm run typecheck
npm test
npm run content:provenance
```

POSIX 可用 `sha256sum` 与 `unzip` 代替前两条。不要把纯源码 ZIP 解压到已有脏 checkout，也不要把本包中的旧检查点覆盖用户的新工作。bundle 作为离线 Git origin，不携带 GitHub 登录状态；后续接回远程仓库仍需正常访问权限。

真实仓库当前 release 内容检查有 43 项缺项；这不影响恢复包完整性，也不能因恢复成功就标为可发布。后续接手从详细交接与原计划 T11 剩余步骤继续。

本轮独立恢复的浏览器整轮为 15 通过 / 1 失败，第四课失败用例不改源码的单独复核为 1 通过。该待办没有在交接整理中修复，见 [RESTORE_ISSUES.md](RESTORE_ISSUES.md)；包内同时保存首次失败、筛选命令未匹配以及正确单项复核的日志。不要用历史 T10 的全绿记录或本次单项通过覆盖这次整轮失败。
