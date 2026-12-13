import { once } from "node:events";
import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const mime = new Map([
  [".html", "text/html; charset=utf-8"], [".txt", "text/plain; charset=utf-8"],
  [".json", "application/json; charset=utf-8"], [".diff", "text/plain; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".svg", "image/svg+xml"], [".png", "image/png"], [".ico", "image/x-icon"], [".woff2", "font/woff2"],
]);

export async function createStaticServer(root: string, basePath: string) {
  if (basePath && !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/iu.test(basePath)) throw new Error("静态预览前缀无效");
  const directory = await realpath(root);
  if (!(await stat(directory)).isDirectory()) throw new Error("静态导出目录无效");
  async function load(filename: string): Promise<Buffer> {
    const actual = await realpath(filename);
    const relative = path.relative(directory, actual);
    if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative) || !(await stat(actual)).isFile()) {
      throw new Error("目标不在静态导出目录内");
    }
    return readFile(actual);
  }

  async function respond(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { allow: "GET, HEAD" });
      response.end();
      return;
    }
    const send = (code: number, type: string, body: Buffer | string) => {
      response.writeHead(code, { "content-type": type, "cache-control": "no-store" });
      response.end(request.method === "HEAD" ? undefined : body);
    };
    try {
      // 在路径规范化之前逐段解码，避免错误路径被当成另一个有效页面。
      const target = (request.url ?? "/").split("?", 1)[0] ?? "";
      if (!target.startsWith("/") || target.startsWith("//")) throw new Error("无效路径");
      const pathname = target.split("/").map(part => {
        const name = decodeURIComponent(part);
        if (name === "." || name === ".." || /[\\/:\0]/u.test(name)) throw new Error("无效路径段");
        return name;
      }).join("/");
      if (pathname !== basePath && !pathname.startsWith(basePath + "/")) throw new Error("未挂载路径");
      let file = path.join(directory, pathname.slice(basePath.length));
      if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
      send(200, mime.get(path.extname(file).toLowerCase()) ?? "application/octet-stream", await load(file));
    } catch {
      const body = await load(path.join(directory, "404.html")).catch(() => "未找到页面");
      send(404, "text/html; charset=utf-8", body);
    }
  }

  return http.createServer((request, response) => {
    respond(request, response).catch(() => response.destroy());
  });
}

export async function serveStatic({ root, basePath, port }: { root: string; basePath: string; port: number }) {
  const server = await createStaticServer(root, basePath);
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("未能取得预览端口");
  }
  return {
    port: address.port,
    close(): Promise<void> {
      return new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    },
  };
}
