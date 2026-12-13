import { execFile } from "node:child_process";
import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { beforeAll, expect, it } from "vitest";

const execute = promisify(execFile);
const script = path.resolve("docs/handoff/tools/serve-static.mjs");
let fixture: string;

// 只替换监听端口这一层，真实导入脚本并执行其请求处理器；不启动网络服务。
const requestScript = `
import http from "node:http";
import { pathToFileURL } from "node:url";
const [script, root, prefix, url, method] = process.argv.slice(1);
let handler;
http.createServer = callback => { handler = callback; return { listen() {} }; };
process.chdir(root);
process.argv[2] = prefix;
await import(pathToFileURL(script).href);
let status;
let headers;
let body;
await new Promise((resolve, reject) => {
  handler({ url, method }, {
    writeHead(code, values) { status = code; headers = values; },
    end(value) { body = value === undefined ? "" : String(value); resolve(); },
    destroy() { reject(new Error("响应意外中止")); },
  });
});
process.stdout.write(JSON.stringify({ status, headers, body }));
`;

async function request(url: string, method = "GET"): Promise<unknown> {
  const result = await execute(process.execPath, ["--input-type=module", "-e", requestScript, script, fixture, "/harness-academy", url, method], { windowsHide: true, timeout: 10_000 });
  const response: unknown = JSON.parse(result.stdout);
  return response;
}

beforeAll(async () => {
  await mkdir(".verification", { recursive: true });
  fixture = await mkdtemp(path.resolve(".verification/static-preview-"));
  const root = path.join(fixture, "apps/web/out");
  const outside = path.join(fixture, "outside");
  const inside = path.join(root, "nested");
  await Promise.all([mkdir(inside, { recursive: true }), mkdir(outside)]);
  await writeFile(path.join(root, "404.html"), "未找到页面");
  await writeFile(path.join(inside, "index.html"), "站内页面");
  await writeFile(path.join(outside, "sentinel.txt"), "不应公开的测试文本");
  await writeFile(path.join(outside, "index.html"), "不应公开的测试首页");
  const kind = process.platform === "win32" ? "junction" : "dir";
  await symlink(outside, path.join(root, "escape"), kind);
  await symlink(inside, path.join(root, "inside"), kind);
});

it("普通静态页面和根目录内的目录链接仍可读取", async () => {
  for (const url of ["/harness-academy/nested/", "/harness-academy/inside/"]) {
    expect(await request(url)).toMatchObject({ status: 200, body: "站内页面", headers: { "content-type": "text/html; charset=utf-8" } });
  }
});

it.each(["/harness-academy/escape/sentinel.txt", "/harness-academy/escape/"])("静态预览拒绝目录链接越过真实导出根：%s", async url => {
  expect(await request(url)).toMatchObject({ status: 404, body: "未找到页面" });
});

it("HEAD 请求不返回静态页面正文", async () => {
  expect(await request("/harness-academy/nested/", "HEAD")).toMatchObject({ status: 200, body: "" });
});

it("未知路径保留真实 404，不返回成功的首页", async () => {
  expect(await request("/harness-academy/missing/")).toMatchObject({ status: 404, body: "未找到页面" });
});

it.each(["ENOENT", "EPERM"])("启动预览失败（%s）后验收脚本仍能完成清理", async code => {
  // 文件缺失走真实 spawn，另模拟启动被拒、没有 PID 和 exit 事件的宿主。
  const probe = `
    import { pathToFileURL } from "node:url";
    import childProcess from "node:child_process";
    import { EventEmitter } from "node:events";
    import { syncBuiltinESMExports } from "node:module";
    const [runner, missing, code] = process.argv.slice(1);
    if (code === "ENOENT") process.execPath = missing;
    else {
      childProcess.spawn = () => {
        const child = Object.assign(new EventEmitter(), {
          stdout: new EventEmitter(), stderr: new EventEmitter(), exitCode: null, kill: () => false,
        });
        process.nextTick(() => {
          child.emit("error", new Error("spawn EPERM"));
          child.emit("close", -1);
        });
        return child;
      };
      syncBuiltinESMExports();
    }
    await import(pathToFileURL(runner).href);
    process.stdout.write("验收脚本已返回");
  `;
  const failure: unknown = await execute(process.execPath, ["--input-type=module", "-e", probe,
    path.resolve("docs/handoff/tools/run-static-e2e.mjs"), path.join(fixture, "missing-node"), code],
  { timeout: 8000, windowsHide: true }).catch((error: unknown) => error);
  if (!(failure instanceof Error) || !("stdout" in failure) || !("stderr" in failure)) throw new Error("未收到预期的子进程错误");
  expect(failure).toMatchObject({ code: 1 });
  expect(failure.stderr).toContain(code);
  expect(failure.stdout).toContain("验收脚本已返回");
}, 12_000);
