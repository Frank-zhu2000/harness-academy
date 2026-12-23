import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkStatic } from "./check-static.js";
import { serveStatic } from "./serve-static.js";

type Prefix = "" | "/harness-academy";

function locations(repo: string, basePath: Prefix) {
  const directory = path.join(repo, ".verification", "exports");
  const variant = basePath ? "pages" : "root";
  return { directory, variant, index: path.join(directory, variant + ".txt") };
}

export async function getSiteExport(repo: string, basePath: Prefix): Promise<string> {
  const { directory, variant, index } = locations(repo, basePath);
  const name = (await readFile(index, "utf8")).trim();
  if (!name.startsWith(variant + "-") || !/^[a-zA-Z0-9-]+$/u.test(name)) throw new Error("导出目录索引无效");
  return path.join(directory, name, "out");
}

export async function saveSiteExport(repo: string, basePath: Prefix): Promise<string> {
  const source = path.join(repo, "apps/web/out");
  const { directory, variant, index } = locations(repo, basePath);
  await verifyFiles(source, basePath);
  await mkdir(directory, { recursive: true });
  const snapshot = await mkdtemp(path.join(directory, variant + "-"));
  const out = path.join(snapshot, "out");
  await cp(source, out, { recursive: true, force: false, errorOnExist: true });
  await writeFile(index, path.basename(snapshot) + "\n");
  return out;
}

async function verifyFiles(root: string, basePath: Prefix): Promise<void> {
  const { errors } = await checkStatic(root, basePath);
  if (errors.length) throw new Error("静态资源检查失败\n" + errors.join("\n"));
}

async function run(args: string[], basePath: Prefix, port?: number): Promise<void> {
  const child = spawn(process.execPath, args, {
    env: {
      ...process.env, NEXT_PUBLIC_BASE_PATH: basePath, HARNESS_E2E_READER_SCOPE: "integration",
      ...(port === undefined ? {} : { HARNESS_E2E_PORT: String(port) }),
    },
    windowsHide: true, stdio: "inherit",
  });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", code => code === 0 ? resolve() : reject(new Error("子进程退出：" + (code ?? "中断"))));
  });
}

async function main([action, target, ...rest]: string[]): Promise<void> {
  const basePath = target === "root" ? "" : target === "pages" ? "/harness-academy" : process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  if ((target !== "root" && target !== "pages" && target !== "default") || (basePath !== "" && basePath !== "/harness-academy")) {
    throw new Error("请指定 root 或 pages 构建");
  }
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (action === "build") {
    const npm = process.env.npm_execpath;
    if (!npm || !path.isAbsolute(npm)) throw new Error("请通过 npm 运行构建");
    await run([npm, "run", "content:check", "--", "--mode", "draft"], basePath);
    await run([npm, "run", "typecheck"], basePath);
    await run([npm, "run", "build:web"], basePath);
    const snapshot = await saveSiteExport(repo, basePath);
    process.stdout.write("已保存 " + (basePath || "/") + " 独立导出 " + snapshot + "\n");
    return;
  }
  if (action !== "test") throw new Error("未知静态验收操作");
  const root = await getSiteExport(repo, basePath);
  await verifyFiles(root, basePath);
  const server = await serveStatic({ root, basePath, port: 0 });
  try {
    process.stdout.write("正在验收 " + root + "，本机端口 " + server.port + "\n");
    await run([path.join(repo, "node_modules/@playwright/test/cli.js"), "test", ...rest], basePath, server.port);
  } finally {
    await server.close();
    process.stdout.write("本轮静态预览已停止。\n");
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    process.stderr.write((error instanceof Error ? error.message : "静态验收失败") + "\n");
    process.exitCode = 1;
  });
}
