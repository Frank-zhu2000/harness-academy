import { hash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it.each([
  ["First-Harness-Starter.zip", "36cbe20b7e60ea80d6cb1acaf8f167ae01aaad442a2f0b251aa01ca99ce14cbd"],
  ["First-Harness-Reference.zip", "e12d770e50fe1af306ccbbc2c9a291094b0d3553c9618db87bbec339ba4eb0b6"],
])("毕业项目下载文件 %s 与验收包逐字节一致", (filename, digest) => {
  const path = `apps/web/public/downloads/${filename}`;
  expect(existsSync(path), path).toBe(true);
  expect(hash("sha256", readFileSync(path))).toBe(digest);
});

it("练习源码与下载包的验收清单保持同步", () => {
  // 沿用起始包清单顺序，最后追加参考包中替换 harness.ts 的参考解。
  const sources = [
    "README.md", "package.json", "check.ts", "demo.ts", "types.ts", "harness.ts", "mission.ts",
    "checks/basics.ts", "checks/advanced.ts", "checks/journey.ts", "reference.ts",
  ];
  const entries = sources.map(name => {
    const text = readFileSync(`exercises/first-harness/${name}`, "utf8").replaceAll("\r\n", "\n");
    return `${name} ${hash("sha256", text)}`;
  });
  expect(hash("sha256", entries.join("\n"))).toBe("a02ca5a6acaec9dc257e05237ca0c8bdcdb494c28fa3f1bff3aaaeb210e73047");
});
