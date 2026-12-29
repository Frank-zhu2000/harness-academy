// 仅在维护练习时执行。站点及读者浏览器不导入实验引擎。
import { writeFileSync } from "node:fs";
import { cases, compare, run } from "../exercises/fault-lab/lab.ts";
import { policy as starter } from "../exercises/fault-lab/policy.ts";
import { policy as reference } from "../exercises/fault-lab/reference.ts";
import { faults } from "../apps/web/lib/fault-questions.ts";

const normal = run({}, starter);
const samples = Object.fromEntries(faults.map(({ id, key }) => {
  const scene = cases.find(item => item.key === key && item.fault === id);
  if (!scene) throw new Error("没有对应的实验场景 · " + id);
  const broken = run(scene.input, starter);
  const fixed = run(scene.input, reference);
  if (!compare(scene, broken) || compare(scene, fixed)) throw new Error("场景不再能展示预期差异 · " + id);
  return [id, { key, broken, fixed }];
}));
const encode = (value: unknown) => JSON.stringify(value, null, 2);
writeFileSync("apps/web/lib/fault-samples.ts", [
  "// 由 node scripts/export-fault-lab.ts 生成。只含已公开练习的固定输入和输出。",
  "export const normal = " + encode(normal) + ";",
  "export const samples = " + encode(samples) + ";",
  "",
].join("\n"));
