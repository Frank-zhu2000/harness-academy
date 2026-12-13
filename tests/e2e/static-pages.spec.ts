import { sitePath } from "../helpers/site-path.js";
import { expect, test } from "@playwright/test";
import type { Page, Request } from "@playwright/test";
import { expectReady, readerRoutes } from "./site-routes.js";

function observe(page: Page, base: URL, expectedMissing?: string) {
  const errors: string[] = [];
  const seen: string[] = [];
  const pending = new Set<Request>();
  let lastChange = Date.now();
  const finish = (req: Request) => {
    pending.delete(req);
    lastChange = Date.now();
  };
  page.on("requestfinished", finish);
  page.on("requestfailed", finish);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() !== "error") return;
    if (expectedMissing && message.location().url === expectedMissing && message.text().includes("404")) return;
    errors.push(message.text());
  });
  page.on("requestfailed", req => errors.push(req.url() + " " + req.failure()?.errorText));
  page.on("request", req => {
    pending.add(req);
    lastChange = Date.now();
    const url = new URL(req.url());
    if (url.protocol === "data:" || url.protocol === "blob:") return;
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !["GET", "HEAD"].includes(req.method())) {
      errors.push(req.method() + " " + req.url());
    }
  });
  page.on("response", res => {
    seen.push(res.status() + " " + new URL(res.url()).pathname);
    if (res.status() < 400) return;
    if (res.status() === 404 && res.url() === expectedMissing && res.request().isNavigationRequest()) return;
    errors.push(res.status() + " " + res.url());
  });
  // 客户端挂载后可能启动新一批预取。等待这些请求真正结束再刷新，逐条保留中断错误。
  const settled = async () => {
    await page.waitForLoadState("networkidle");
    await expect.poll(() => pending.size === 0 && Date.now() - lastChange >= 500).toBe(true);
  };
  return { errors, seen, settled };
}

for (const route of readerRoutes) {
  test("静态直达和刷新均无资源或控制台错误 " + route, async ({ page, baseURL }, info) => {
    if (!baseURL) throw new Error("缺少预览地址");
    const base = new URL(sitePath("./"), baseURL);
    const { errors, seen, settled } = observe(page, base);
    const target = new URL(route, base);
    if (route.startsWith("playground/")) target.search = "?step=2";
    for (const action of ["直达", "刷新"]) {
      const response = action === "直达" ? await page.goto(target.href) : await page.reload();
      expect(response?.status(), action).toBe(200);
      await expectReady(page, route);
      if (route.startsWith("playground/")) await expect(page.getByTestId("step-position")).toHaveText(/^2 \/ \d+$/u);
      await settled();
      expect(new URL(page.url()).pathname).toBe(target.pathname);
    }
    await info.attach("静态请求", { body: JSON.stringify({ route, errors, seen }), contentType: "application/json" });
    expect(errors).toEqual([]);
  });
}

test("只接受预期的文档 404，返回入口保留部署前缀", async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("缺少预览地址");
  const base = new URL(sitePath("./"), baseURL);
  const target = new URL("unknown-static-route/", base);
  const { errors, settled } = observe(page, base, target.href);
  expect((await page.goto(target.href))?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "返回学习路径" })).toHaveAttribute("href", base.pathname);
  await settled();
  expect(errors).toEqual([]);
});
