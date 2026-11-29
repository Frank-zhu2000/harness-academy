import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { checkMarkdownLinks } from "@harness/runtime";

it("只检查工作区内相对文件链接，忽略外部、锚点和图片", async () => {
  const root = await mkdtemp(path.resolve(".verification/links-"));
  await mkdir(path.join(root, "docs"));
  await writeFile(path.join(root, "docs/guide.md"), "# 指南");
  await writeFile(path.join(root, "README.md"), "[指南](docs/guide.md#步骤) [缺失](missing.md) [编码](docs%2Fguide.md) [外部](https://example.invalid/no-fetch) [锚点](#title) ![图片](absent.png)");
  expect(await checkMarkdownLinks(root, ["README.md"])).toEqual([
    { file: "README.md", target: "docs/guide.md#步骤", exists: true },
    { file: "README.md", target: "missing.md", exists: false },
    { file: "README.md", target: "docs%2Fguide.md", exists: true },
  ]);
});

it.each(["../private.md", "%2e%2e/private.md", "%252e%252e/private.md", "C:/private.md"])("越界或二次编码目标拒绝而非访问：%s", async target => {
  const root = await mkdtemp(path.resolve(".verification/link-boundary-"));
  await writeFile(path.join(root, "README.md"), `[目标](${target})`);
  if (target.startsWith("C:")) expect(await checkMarkdownLinks(root, ["README.md"])).toEqual([]);
  else await expect(checkMarkdownLinks(root, ["README.md"])).rejects.toThrow(/PATH|LINK/u);
});
