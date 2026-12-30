import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const evaluation = ["README.md", "package.json", "eval-cli.ts", "evaluation.ts", "versions.ts", "gate-contract.ts", "gate.ts", "acceptance.ts", "coverage.ts"];
const fixtures = ["package.json", "engine.ts", "lab.ts", "types.ts", "policy.ts", "reference.ts"];

it.each([
  ["Starter", "07fcbe1d107fc666878a9b2c718571a4274f7f9f262a2b624811f6111f5caa04"],
  ["Reference", "cb68550823285b1eb75262eef9ae937e65be38c841cca1222a8994489404932e"],
])("评测 %s 下载与离线教学源码、已验收归档一致", (kind, digest) => {
  const ref = kind === "Reference";
  const bytes = readFileSync("apps/web/public/downloads/Harness-Evaluation-" + kind + ".zip");
  expect(hash("sha256", bytes)).toBe(digest);
  const files = [
    ...(ref ? [...evaluation, "reflection.md"] : evaluation).map(name => "evaluation/" + name),
    ...fixtures.map(name => "fault-lab/" + name),
  ];
  let offset = 0;
  for (const file of files) {
    expect(bytes.readUInt32LE(offset)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(offset + 8)).toBe(0);
    const end = offset + 30 + bytes.readUInt16LE(offset + 26);
    expect(bytes.toString("utf8", offset + 30, end)).toBe("Harness-Evaluation/" + file);
    const start = end + bytes.readUInt16LE(offset + 28);
    offset = start + bytes.readUInt32LE(offset + 18);
    const source = ref && file === "evaluation/gate.ts" ? "evaluation/reference-gate.ts" : file;
    expect(bytes.toString("utf8", start, offset)).toBe(readFileSync("exercises/" + source, "utf8").replaceAll("\r\n", "\n"));
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
});
