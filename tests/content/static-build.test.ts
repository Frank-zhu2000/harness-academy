import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { getSiteExport, saveSiteExport } from "../../scripts/site.js";

it("两个前缀分别保存已验证的导出，切换后仍能访问第一套", async () => {
  await mkdir(".verification", { recursive: true });
  const root = await mkdtemp(path.resolve(".verification/static-pair-"));
  const out = path.join(root, "apps/web/out");
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, "404.html"), "找不到页面");
  await writeFile(path.join(out, "index.html"), '<a href="/">根目录</a>');
  const first = await saveSiteExport(root, "");
  await writeFile(path.join(out, "index.html"), '<a href="/harness-academy/">子路径</a>');
  const second = await saveSiteExport(root, "/harness-academy");
  expect(first).not.toBe(second);
  expect(await readFile(path.join(await getSiteExport(root, ""), "index.html"), "utf8")).toContain("根目录");
  expect(await readFile(path.join(await getSiteExport(root, "/harness-academy"), "index.html"), "utf8")).toContain("子路径");
  await expect(saveSiteExport(root, "")).rejects.toThrow(/前缀|资源/u);
  expect(await getSiteExport(root, "")).toBe(first);
});
