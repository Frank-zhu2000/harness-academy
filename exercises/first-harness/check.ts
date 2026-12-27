import { AssertionError } from "node:assert";
import { exercises } from "./checks/journey.ts";
import * as harness from "./harness.ts";
import type { Register } from "./types.ts";

const [step, ...extra] = process.argv.slice(2);
if (extra.length || (step !== undefined && !/^[1-6]$/.test(step))) {
  process.stderr.write("用法 node check.ts [1-6]，省略编号检查全部六步。\n");
  process.exit(2);
}

const cases: Parameters<Register>[] = [];
const collect: Register = (...item) => { cases.push(item); };
exercises(collect, harness);
cases.sort(([a], [b]) => a - b);
const selected = cases.filter(([n]) => step === undefined || Number(step) === n);
let passed = 0;
for (const [n, title, hint, check] of selected) {
  try {
    await check();
    passed++;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const brief = error instanceof AssertionError && error.generatedMessage
      ? "可在 checks 目录按题名找到输入和预期结果。" : detail.split("\n\n")[0];
    process.stderr.write([`第 ${n} 步 · ${title}`, hint, brief, ""].join("\n"));
    process.exitCode = 1;
    break;
  }
}
process.stdout.write(`通过 ${passed} / ${selected.length} 项` + (passed === selected.length ? "。\n" : "。已在首个失败处停止。\n"));
