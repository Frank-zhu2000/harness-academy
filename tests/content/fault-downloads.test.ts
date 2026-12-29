import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const files = ["README.md", "prompts.md", "package.json", "types.ts", "policy.ts", "engine.ts", "lab.ts", "lab-cli.ts"];

// 两个包都使用无压缩的 ZIP。逐个比对本地文件头和 UTF-8 原文，独立锁定中央目录和归档哈希。
it.each([
  ["Starter", "432cf2940a1aa14dda002e03f7f0ef78daab7a8cf91234f17e4ea77a76b7acb8"],
  ["Reference", "93a0026b299156387192bfe862a45e9f46f2a835488d117720fa53821d2f330d"],
])("故障实验 %s 只含该版本的白名单文件，且与源码同步", (kind, digest) => {
  const bytes = readFileSync("apps/web/public/downloads/Fault-Lab-" + kind + ".zip");
  const reference = kind === "Reference";
  let at = 0;
  for (const name of reference ? [...files, "NOTES.md"] : files) {
    expect(bytes.readUInt32LE(at)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(at + 8)).toBe(0);
    const size = bytes.readUInt32LE(at + 18);
    const end = at + 30 + bytes.readUInt16LE(at + 26);
    expect(bytes.toString("utf8", at + 30, end)).toBe("fault-lab/" + name);
    const start = end + bytes.readUInt16LE(at + 28);
    const src = reference && name === "policy.ts" ? "reference.ts" : name;
    const text = readFileSync("exercises/fault-lab/" + src, "utf8").replaceAll("\r\n", "\n");
    expect(bytes.toString("utf8", start, start + size), name).toBe(text);
    at = start + size;
  }
  expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
  expect(hash("sha256", bytes)).toBe(digest);
});
