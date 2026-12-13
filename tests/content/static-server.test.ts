import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import path from "node:path";
import { beforeAll, expect, it } from "vitest";
import { serveStatic } from "../../scripts/serve-static.js";

let root: string;
beforeAll(async () => {
  await mkdir(".verification", { recursive: true });
  const fixture = await mkdtemp(path.resolve(".verification/serve-test-"));
  root = path.join(fixture, "out");
  await mkdir(path.join(root, "learn", "demo"), { recursive: true });
  await writeFile(path.join(root, "index.html"), "学习路径");
  await writeFile(path.join(root, "404.html"), "返回学习路径");
  await writeFile(path.join(root, "learn/demo/index.html"), "演示课");
  await writeFile(path.join(root, "events.json"), "[]");
  await writeFile(path.join(root, "示例.txt"), "静态内容");
  await writeFile(path.join(root, "icon.svg"), "<svg/>");
  await writeFile(path.join(fixture, "outside.txt"), "非站点文件");
  await symlink(fixture, path.join(root, "alias"), process.platform === "win32" ? "junction" : "dir");
});

function get(port: number, target: string, method = "GET") {
  return new Promise<{ status: number | undefined; type: string | undefined; body: string }>((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, method, path: target }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { body += chunk; });
      res.on("error", reject);
      res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"], body }));
    });
    req.on("error", reject);
    req.end();
  });
}

it.each(["", "/harness-academy"])("静态预览使用真实前缀、正确 MIME 和真实的 404 页面（%s）", async basePath => {
  const server = await serveStatic({ root, basePath, port: 0 });
  const read = (url: string, method?: string) => get(server.port, basePath + url, method);
  try {
    expect(await read("/")).toMatchObject({ status: 200, body: "学习路径" });
    expect(await read("/learn/demo/?step=2")).toMatchObject({ status: 200, body: "演示课", type: "text/html; charset=utf-8" });
    expect(await read("/" + encodeURIComponent("示例.txt"))).toMatchObject({ status: 200, body: "静态内容" });
    expect(await read("/events.json", "HEAD")).toMatchObject({ status: 200, type: "application/json; charset=utf-8", body: "" });
    expect(await read("/icon.svg")).toMatchObject({ status: 200, type: "image/svg+xml" });
    expect(await read("/missing", "HEAD")).toMatchObject({ status: 404, body: "" });
    expect((await read("/events.json", "POST")).status).toBe(405);
    for (const url of ["/missing", "/%ZZ", "/%2e%2e/outside.txt", "/alias/outside.txt", "/learn%2Fdemo/"]) {
      expect(await read(url), url).toMatchObject({ status: 404, body: "返回学习路径" });
    }
    if (basePath) expect((await get(server.port, "/learn/demo/")).status).toBe(404);
  } finally {
    await server.close();
  }
  // 通过绑定同一端口证明服务已经释放，避免复用已关闭的连接。
  const reopened = await serveStatic({ root, basePath, port: server.port });
  try {
    expect(reopened.port).toBe(server.port);
  } finally {
    await reopened.close();
  }
});

it("无效前缀不能启动，端口被占时不会接管已有服务", async () => {
  await expect(serveStatic({ root, basePath: "/bad/", port: 0 })).rejects.toThrow(/前缀/u);
  const first = await serveStatic({ root, basePath: "", port: 0 });
  try {
    await expect(serveStatic({ root, basePath: "", port: first.port })).rejects.toMatchObject({ code: "EADDRINUSE" });
    expect((await get(first.port, "/")).status).toBe(200);
  } finally {
    await first.close();
  }
});
