import { link, mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { checkStatic } from "../../scripts/check-static.js";

async function site(base: string) {
  await mkdir(".verification", { recursive: true });
  const root = await mkdtemp(path.resolve(".verification/static-export-"));
  await mkdir(path.join(root, "learn"));
  await writeFile(path.join(root, "index.html"),
    '<link rel="stylesheet" href="' + base + '/style.css"><a href="' + base + '/learn/?p=1#demo">学习</a>');
  await writeFile(path.join(root, "learn/index.html"),
    '<h1 id="demo">课程</h1><a href="https://example.org/reference">外部参考</a>');
  await writeFile(path.join(root, "style.css"), "body { color: black; }");
  await writeFile(path.join(root, "404.html"), '<a href="' + base + '/">首页</a>');
  return root;
}

it.each(["", "/harness-academy"])("核验导出目录内真实路径、锚点及本地资源（%s）", async prefix => {
  expect((await checkStatic(await site(prefix), prefix)).errors).toEqual([]);
});

it("拒绝前缀遗漏、缺失资源、失效片段及外部脚本", async () => {
  const root = await site("/course");
  await writeFile(path.join(root, "index.html"), [
    '<a href="/learn/">错误前缀</a>', '<img src="/course/logo.svg">',
    '<a href="/course/learn/#missing">不存在</a>', '<script src="https://example.org/other.js"></script>',
  ].join(""));
  const { errors } = await checkStatic(root, "/course");
  expect(errors.some(error => error.includes("前缀"))).toBe(true);
  expect(errors.some(error => error.includes("logo.svg"))).toBe(true);
  expect(errors.some(error => error.includes("片段"))).toBe(true);
  expect(errors.some(error => error.includes("外部"))).toBe(true);
});

it("验证播放器和 Diff 路由需要的静态数据", async () => {
  const root = await site("");
  for (const dir of ["playground/demo", "diff/lesson-01"]) {
    await mkdir(path.join(root, dir), { recursive: true });
    await writeFile(path.join(root, dir, "index.html"), "<main>内容</main>");
  }
  const { errors } = await checkStatic(root, "");
  expect(errors.some(error => error.includes("traces/demo.json"))).toBe(true);
  expect(errors.some(error => error.includes("courses/lesson-01.json"))).toBe(true);
});

it("不把源码和 Diff 教学文本当成执行依赖，仍检查宿主路径、私有录制和疑似凭据", async () => {
  const root = await site("");
  await writeFile(path.join(root, "lesson.diff"), 'import { createRuntime } from "@harness/runtime";');
  expect((await checkStatic(root, "")).errors).toEqual([]);
  const marker = "sk-test" + "-only-value-987654";
  await writeFile(path.join(root, "bundle.js"), 'import "@harness/runtime";');
  await writeFile(path.join(root, "data.json"), JSON.stringify({ schemaVersion: "raw-1" }));
  await writeFile(path.join(root, "source.txt"), "F:\\private\\sample");
  await writeFile(path.join(root, "lesson.diff"), marker);
  const { errors } = await checkStatic(root, "");
  expect(errors.some(error => error.includes("bundle.js"))).toBe(true);
  expect(errors.some(error => error.includes("data.json"))).toBe(true);
  expect(errors.some(error => error.includes("source.txt"))).toBe(true);
  expect(errors.some(error => error.includes("lesson.diff"))).toBe(true);
  expect(JSON.stringify(errors)).not.toContain(marker);
});

it("打包前拒绝硬链接，即使目标和副本都是普通的站内文件", async () => {
  const root = await site("");
  await link(path.join(root, "style.css"), path.join(root, "alias.css"));
  const { errors } = await checkStatic(root, "");
  expect(errors).toContain("不允许硬链接：alias.css");
  expect(errors).toContain("不允许硬链接：style.css");
});

it("不跟随导出目录内的目录链接", async () => {
  const root = await site("");
  await symlink(path.dirname(root), path.join(root, "link"), process.platform === "win32" ? "junction" : "dir");
  expect((await checkStatic(root, "")).errors.some(e => e.includes("符号链接"))).toBe(true);
});

it("检查 CSS 引用和响应式图片的每个本地资源", async () => {
  const root = await site("/preview");
  await writeFile(path.join(root, "style.css"), "body { background-image: url('./paper.svg'); }");
  await writeFile(path.join(root, "learn/index.html"),
    '<h1 id="demo">课程</h1><img alt="演示" srcset="/preview/paper.svg 1x, /preview/paper-lg.svg 2x">');
  const { errors } = await checkStatic(root, "/preview");
  expect(errors.some(error => error.includes("style.css") && error.includes("paper.svg"))).toBe(true);
  expect(errors.some(error => error.includes("paper-lg.svg"))).toBe(true);
  await writeFile(path.join(root, "paper.svg"), "<svg/>");
  await writeFile(path.join(root, "paper-lg.svg"), "<svg/>");
  expect((await checkStatic(root, "/preview")).errors).toEqual([]);
});

it("空值以外的本机路径和私有结构不能藏在静态 JSON 中，诊断不回显原文", async () => {
  const root = await site("");
  await writeFile(path.join(root, "input.json"), JSON.stringify({ file: "F:\\private\\session.json" }));
  await writeFile(path.join(root, "nested.json"), JSON.stringify({ nested: [{ schemaVersion: "raw-1" }] }));
  await writeFile(path.join(root, "provider.json"), JSON.stringify({ options: { apiKey: "synthetic-only" } }));
  await mkdir(path.join(root, ".git"));
  const { errors } = await checkStatic(root, "");
  for (const file of ["input.json", "nested.json", "provider.json", ".git"]) {
    expect(errors.some(error => error.includes(file)), file).toBe(true);
  }
  expect(JSON.stringify(errors)).not.toContain("synthetic-only");
  expect(JSON.stringify(errors)).not.toContain("session.json");
});
