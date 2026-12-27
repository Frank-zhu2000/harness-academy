import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const script = "scripts/normalize-next-static-export.mjs";
const packages = "exercises/first-harness/challenges/downloads";
const names = readdirSync(packages).sort();

// 独立副本模拟 Next 导出，缺件用例不能移走读者正在下载的文件。
function fixture(omit?: string) {
  mkdirSync(".verification", { recursive: true });
  const root = mkdtempSync(resolve(".verification/challenge-downloads-"));
  const web = join(root, "apps/web");
  const source = join(root, packages);
  const downloads = join(web, "out/downloads");
  for (const dir of [source, downloads, join(root, "scripts")]) mkdirSync(dir, { recursive: true });
  copyFileSync(script, join(root, script));
  for (const name of names) {
    if (name !== omit) copyFileSync(join(packages, name), join(source, name));
  }
  function build() {
    const result = spawnSync(process.execPath, [join(root, script), "out"], { cwd: web, encoding: "utf8", timeout: 10000 });
    if (result.error) throw result.error;
    return result;
  }
  return { source, downloads, build };
}

it("导出仅加入已验收的七个挑战包，保留毕业项目和进阶包", () => {
  const { source, downloads, build } = fixture();
  const existing = "apps/web/public/downloads";
  const original = readdirSync(existing);
  for (const name of original) copyFileSync(join(existing, name), join(downloads, name));
  writeFileSync(join(source, "First-Harness-Challenge-04-Starter.zip"), "未发布");
  expect(names).toHaveLength(7);
  const result = build();
  expect(result.status, result.stderr).toBe(0);
  expect(readdirSync(downloads).sort()).toEqual([...original, ...names].sort());
  for (const name of [...original, ...names]) {
    const file = join(names.includes(name) ? packages : existing, name);
    expect(readFileSync(join(downloads, name)).equals(readFileSync(file)), name).toBe(true);
  }
});

it("挑战包缺失时构建必须指出具体文件并失败", () => {
  const missing = "First-Harness-Challenge-03-Reference.zip";
  const result = fixture(missing).build();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(missing);
});

it("已有相同下载件时重复后处理不报错，发现异版拒绝覆盖", () => {
  const { downloads, build } = fixture();
  const name = "My-Harness-Starter.zip";
  const file = join(downloads, name);
  expect(build().status).toBe(0);
  expect(build().status).toBe(0);
  writeFileSync(file, "不同版本");
  const result = build();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(name);
  expect(readFileSync(file, "utf8")).toBe("不同版本");
});
