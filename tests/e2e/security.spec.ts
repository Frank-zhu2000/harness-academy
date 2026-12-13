import { sitePath } from "../helpers/site-path.js";
import { readerRoutes } from "./site-routes.js";
import { expect, test } from "@playwright/test";
import { parseTrace } from "@harness/contracts";

test("回放只读取本站的静态数据，工具结果与快照中的标记保持为文本", async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("缺少静态预览地址");
  const base = new URL(sitePath("./"), baseURL);
  const pages = new Set(readerRoutes.map(route => new URL(route, base).pathname));
  const requests: string[] = [];
  const unexpected: string[] = [];
  const marker = "<strong>教学样本</strong> & <em>只读文本</em>";
  page.on("request", req => {
    const target = new URL(req.url());
    // Next 会用 HEAD 预取页面元数据。只有登记的读者页面可这样访问，JSON 仍须使用 GET。
    const head = req.method() === "HEAD" && pages.has(target.pathname);
    if (target.origin !== base.origin || !target.pathname.startsWith(base.pathname) || (req.method() !== "GET" && !head)) {
      unexpected.push(req.method() + " " + target.pathname);
    }
    if (target.pathname.endsWith(".json")) requests.push(target.pathname);
  });
  page.on("websocket", () => unexpected.push("WebSocket"));
  await page.route("**/academy/traces/lesson-01-scripted.json", async route => {
    const response = await route.fetch();
    const input: unknown = await response.json();
    const trace = parseTrace(input);
    const result = trace.events.find(event => event.type === "tool.finished");
    const message = trace.snapshots.flatMap(s => s.messages).find(m => m.role === "tool");
    if (!result || !message) throw new Error("测试数据缺少工具配对");
    result.payload.content = marker;
    message.content = marker;
    await route.fulfill({ json: trace });
  });
  await page.goto(sitePath("./playground/lesson-01-scripted/?step=5"));
  const event = page.getByTestId("event-content");
  await expect(event).toContainText(marker);
  await expect(event.locator("strong,em")).toHaveCount(0);
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  const messages = page.locator(".message-stack");
  await expect(messages).toContainText(marker);
  await expect(messages.locator("pre strong,pre em")).toHaveCount(0);
  await expect(page.getByTestId("source-version")).toContainText("course-v1-01");
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(unexpected).toEqual([]);
  expect(new Set(requests)).toEqual(new Set([
    new URL("academy/traces/lesson-01-scripted.json", base).pathname,
    new URL("academy/courses/lesson-01.json", base).pathname,
  ]));
});
