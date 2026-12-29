import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const files = ["README.md", "package.json", "types.ts", "world.ts", "harness.ts", "acceptance.ts", "demo.ts", "check.ts"];

// 两个包都使用无压缩的 ZIP。逐个比对本地文件头和 UTF-8 原文，独立锁定中央目录和归档哈希。
it.each([
  ["Starter", "5ec37a39f87aff54a69de94f94aaccb89d1071899d38788fdb21e6468a215335"],
  ["Reference", "76fb607d403c7cc828be27eef610e512124de9e37d08200a126f62898c3ee3f6"],
])("交接助手 %s 只含该版本的白名单文件，且与源码同步", (kind, digest) => {
  const bytes = readFileSync("apps/web/public/downloads/Shift-Handoff-" + kind + ".zip");
  const reference = kind === "Reference";
  let at = 0;
  for (const name of reference ? [...files, "NOTES.md"] : files) {
    expect(bytes.readUInt32LE(at)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(at + 8)).toBe(0);
    const size = bytes.readUInt32LE(at + 18);
    const end = at + 30 + bytes.readUInt16LE(at + 26);
    expect(bytes.toString("utf8", at + 30, end)).toBe("shift-handoff/" + name);
    const start = end + bytes.readUInt16LE(at + 28);
    const src = reference && name === "harness.ts" ? "reference.ts" : name;
    const text = readFileSync("exercises/shift-handoff/" + src, "utf8").replaceAll("\r\n", "\n");
    expect(bytes.toString("utf8", start, start + size), name).toBe(text);
    at = start + size;
  }
  expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
  expect(hash("sha256", bytes)).toBe(digest);
});
