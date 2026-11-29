# hello-workspace 确定性案例

本目录提供第三课固定需求。请新建专用演示目录，只复制 `request.md`；不要把生成文件写进其他工作项目。

```powershell
$demo = Join-Path ([IO.Path]::GetTempPath()) ("academy-hello-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $demo
Copy-Item ./examples/hello-workspace/request.md (Join-Path $demo "request.md")
npm run cli -- run --case hello-workspace --workspace $demo --model scripted --demo-approval allow
```

流程为：读取需求 → 更新计划 → 确认计划 → 确认完整写入内容 → 写入 `hello.ts` → 读回比对。`--demo-approval` 是显式演示配置；`allow` 允许两步，`deny` 允许计划但拒绝文件写入。省略该参数使用终端人工确认，非交互终端默认拒绝。

拒绝分支应在新的演示目录运行，结果是没有 `hello.ts`，任务返回失败状态；它不会改名重试被拒绝操作。拒绝不会删除之前已经存在的文件。

成功分支的预期文件内容：

```typescript
export function greet(name: string): string {
  const displayName = name.trim() || "朋友";
  return `你好，${displayName}！`;
}
```

程序只检查读回文本，不执行此文件，也不能声称其运行测试通过。真实模型模式禁止使用演示审批；需要自行配置模型环境变量，并在取得真实调用授权后再运行。默认 scripted 模式不读取模型凭证，也不访问网络。
