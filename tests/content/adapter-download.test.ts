import { hash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

const root = "exercises/first-harness/";
const download = "apps/web/public/downloads/First-Harness-Adapter.zip";

test("进阶练习包是独立验收过的那份，基础项目的两个下载不受影响", () => {
  expect(hash("sha256", readFileSync(download))).toBe("4850eec05370e19b7d55f2c35b06c7b34c266f967c6dd7402da4d65ba69fadf0");
});

test("进阶练习包内含基础参考解，只把 bridge.ts 留给读者补完", () => {
  const files = ["harness.ts", "package.json", "types.ts", ...readdirSync(root + "adapter").map(f => "adapter/" + f)];
  const entries = files.sort().map(name => {
    const source = name === "harness.ts" ? "reference.ts" : name;
    const body = readFileSync(root + source, "utf8").replaceAll("\r\n", "\n");
    return name + " " + hash("sha256", body);
  });
  expect(hash("sha256", entries.join("\n"))).toBe("2ebaf9ff9685f58fca5904877a574388e2916b78dc0c1731b5930e4dc72e49d7");
});
