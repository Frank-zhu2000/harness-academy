import { hash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

const root = "exercises/first-harness/";
const download = "apps/web/public/downloads/First-Harness-Adapter.zip";

test("进阶练习包是独立验收过的那份，基础项目的两个下载不受影响", () => {
  expect(hash("sha256", readFileSync(download))).toBe("1cc084bea084566d73d32a923938627b66490050a1ec83c30afde1dea4d0284c");
});

test("进阶练习包内含基础参考解，只把 bridge.ts 留给读者补完", () => {
  const files = ["harness.ts", "package.json", "types.ts", ...readdirSync(root + "adapter").map(f => "adapter/" + f)];
  const entries = files.sort().map(name => {
    const source = name === "harness.ts" ? "reference.ts" : name;
    const body = readFileSync(root + source, "utf8").replaceAll("\r\n", "\n");
    return name + " " + hash("sha256", body);
  });
  expect(hash("sha256", entries.join("\n"))).toBe("92a677e6d9b5b4d293de97a8fdacebac75d4252e148ca8fe86428e342cde00ed");
});
