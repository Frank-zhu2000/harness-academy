/* global fetch, AbortSignal */
import process from "node:process";
import { spawn } from "node:child_process";
import { setTimeout } from "node:timers/promises";

const prefix = process.argv[2] ?? "";
const server = spawn(process.execPath, ["docs/handoff/tools/serve-static.mjs", prefix], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
let ready = false;
let serverError;
server.stdout.on("data", chunk => { process.stdout.write(chunk); if (String(chunk).includes("静态预览")) ready = true; });
server.stderr.on("data", chunk => process.stderr.write(chunk));
server.on("error", error => { serverError = error; });
// 启动被拒时可能只有 error / close，没有 exit，也没有可停止的进程。
const serverClosed = new Promise(resolve => server.once("close", resolve));
try {
  for (let attempt = 0; attempt < 100 && !ready; attempt++) {
    if (serverError || server.exitCode !== null) throw serverError ?? new Error("私有静态服务启动失败");
    await setTimeout(100);
  }
  if (!ready) throw new Error("私有静态服务启动超时");
  const response = await fetch(`http://127.0.0.1:4173${prefix}/`);
  if (!response.ok) throw new Error("静态首页未就绪");
  const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], { windowsHide: true, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_BASE_PATH: prefix } });
  const code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
  process.exitCode = code ?? 1;
} catch (error) {
  process.stderr.write(`${error}\n`);
  process.exitCode = 1;
} finally {
  if (server.pid !== undefined) {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await serverClosed;
  }
  if (ready) {
    try {
      await fetch("http://127.0.0.1:4173/", { signal: AbortSignal.timeout(1500) });
      process.stderr.write("4173 仍在监听，请核对服务归属。\n");
      process.exitCode = 1;
    } catch { process.stdout.write("已停止本次静态服务，4173 端口未监听。\n"); }
  }
}
