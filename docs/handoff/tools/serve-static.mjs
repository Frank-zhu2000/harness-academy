import http from "node:http";
import process from "node:process";
import { URL } from "node:url";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

const root = await realpath(path.resolve("apps/web/out"));
async function publicFile(filename) {
  const actual = await realpath(filename);
  const relative = path.relative(root, actual);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !(await stat(actual)).isFile()) {
    throw new Error("文件不在真实导出根内");
  }
  return readFile(actual);
}
const base = process.argv[2] ?? "";
const types = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "application/json; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".ico": "image/x-icon" };
http.createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); res.end(); return; }
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    if (base && pathname !== base && !pathname.startsWith(`${base}/`)) throw new Error("未挂载路径");
    const relative = pathname.slice(base.length).replace(/^\/+/, "");
    let filename = path.resolve(root, relative);
    const check = path.relative(root, filename);
    if (check.startsWith("..") || path.isAbsolute(check)) throw new Error("非法路径");
    if ((await stat(filename)).isDirectory()) filename = path.join(filename, "index.html");
    const body = await publicFile(filename);
    res.writeHead(200, { "content-type": types[path.extname(filename)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end(req.method === "HEAD" ? undefined : await publicFile(path.join(root, "404.html")).catch(() => "未找到"));
  }
}).listen(4173, "127.0.0.1", () => process.stdout.write(`静态预览 http://127.0.0.1:4173${base}/\n`));
