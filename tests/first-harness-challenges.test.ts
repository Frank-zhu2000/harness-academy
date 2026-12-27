import { spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { expect, it } from "vitest";

const root = "exercises/first-harness/challenges";
const starter = join(root, "my-harness");
const text = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const solution = () => text(join(root, "reference.ts")).replace('"./my-harness/types.ts"', '"./types.ts"');

function copyStarter() {
  mkdirSync(".verification", { recursive: true });
  const dir = mkdtempSync(resolve(".verification/challenges-"));
  cpSync(starter, dir, { recursive: true });
  return dir;
}

// 入口会设置 process.exitCode，用读者实际使用的 Node 命令在副本中运行。
function run(dir: string, status: number, ...args: string[]) {
  const result = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", timeout: 10000 });
  if (result.error) throw result.error;
  expect(result.status, result.stdout + result.stderr).toBe(status);
  if (status !== 2) expect(result.stderr).toBe("");
  return result.stdout + result.stderr;
}

function section(source: string, name: string) {
  const start = source.indexOf("export function " + name + "(");
  const end = source.indexOf("\n}", start);
  if (start < 0 || end < 0) throw new Error("缺少完整函数 " + name);
  return source.slice(start, end + 2);
}

it("从一份起始代码逐题补完，首个失败停在下一题，最终通过 23 项", () => {
  const dir = copyStarter();
  const file = join(dir, "harness.ts");
  const reference = solution();
  let current = text(file);
  expect(run(dir, 2, "check.ts", "01")).toContain("用法");
  for (const [id, count, name] of [["01", 7, "readAll"], ["02", 8, "deliver"], ["03", 8, "startSession"]] satisfies [string, number, string][]) {
    const output = run(dir, 1, "check.ts");
    expect(output).toContain("挑战 " + id);
    expect(output).toContain("通过 0 / " + count);
    expect(output).not.toMatch(/程序异常|23 \/ 23/);
    current = current.replace(section(current, name), () => section(reference, name));
    writeFileSync(file, current);
  }
  expect(current).toBe(reference);
  expect(run(dir, 0, "check.ts")).toMatch(/7 \/ 7[\s\S]*8 \/ 8[\s\S]*8 \/ 8[\s\S]*23 \/ 23/);
});

it("演示可以区分工具回执、实际写入和模型真正收到的记忆", () => {
  const dir = copyStarter();
  expect(run(dir, 1, "01/demo.ts")).toContain("UNKNOWN_TOOL");
  expect(run(dir, 1, "02/demo.ts", "deny")).toContain("审批次数不符");
  expect(run(dir, 1, "03/demo.ts", "save")).toContain('"memory":[]');
  writeFileSync(join(dir, "harness.ts"), solution());
  expect(run(dir, 0, "01/demo.ts", "once")).toMatch(/执行器收到.*q7[\s\S]*没有请求 2/);
  expect(run(dir, 0, "01/demo.ts")).toMatch(/请求 2 .*q7.*q2/);
  expect(run(dir, 0, "02/demo.ts", "swap")).toMatch(/STALE_DRAFT[\s\S]*本次写入 0 次/);
  expect(run(dir, 0, "02/demo.ts", "mismatch")).toMatch(/MISMATCH[\s\S]*本次写入 1 次.*访客/);
  expect(run(dir, 0, "03/demo.ts", "change")).toMatch(/会话 B .*请求 2.*"memory":\["空名字用朋友"\][\s\S]*会话 C .*请求 1.*"结尾加叹号"/);
  expect(run(dir, 0, "03/demo.ts", "blocked")).toMatch(/保存到 hello\u3000true[\s\S]*模型请求次数\u30000[\s\S]*context-limit/);
});

it("连做版源码与验收清单一致，完整参考解没有混入起始包", () => {
  const entries = readdirSync(starter, { recursive: true, encoding: "utf8" })
    .filter(name => /\.(?:ts|md|json)$/.test(name))
    .map(name => name.split(sep).join("/"))
    .sort().map(name => name + " " + hash("sha256", text(join(starter, name))));
  expect(entries).toHaveLength(20);
  expect(hash("sha256", solution())).toBe("637155f9596b6bd3204c210139fc5d424439a4120822db3756c13fb93c1bfcc9");
  expect(hash("sha256", entries.join("\n"))).toBe("30132033f5067caaaf39abbee2a7656fc0a7e28f89870ae06c354bbe13365820");
});

it.each([
  ["My-Harness-Starter.zip", "60c3db4f13e67fb6eb6e6aac98053ee30cdca4da903c5ffe3d3c77ae06883833"],
  ["First-Harness-Challenge-01-Starter.zip", "c93dfd0f0dd9cfefa537c865196de2d5ed223968db77b1cf57b7eda8015ec0b8"],
  ["First-Harness-Challenge-01-Reference.zip", "48915044c6214185689b75c9506651b728c7568b83366ddaefedaab56470e93a"],
  ["First-Harness-Challenge-02-Starter.zip", "5c3d65fd31b57ef8d59fc40677875eafeaf035c019a75ab32fe0f83668f49ecd"],
  ["First-Harness-Challenge-02-Reference.zip", "c6ce4b1222684b2025dffada97fe99f97b663cbecf887b1fe6e2caad772ec85c"],
  ["First-Harness-Challenge-03-Starter.zip", "01cbff351b885cf3f6672ddea6f57577a2792bcb011a9cd1af62211cc8948015"],
  ["First-Harness-Challenge-03-Reference.zip", "498479b832dee2c852e146064b1fb75af28d243af1c929d54bd02fc5298c8c02"],
])("离线挑战包 %s 与解压试做过的交付件一致", (file, digest) => {
  expect(hash("sha256", readFileSync(join(root, "downloads", file)))).toBe(digest);
});
