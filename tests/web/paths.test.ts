import { expect, it } from "vitest";
import { assetPath } from "../../apps/web/lib/paths.js";

it("根路径与项目子路径都只添加一次前缀", () => {
  expect(assetPath("/academy/traces/a.json", "/harness-academy")).toBe("/harness-academy/academy/traces/a.json");
  expect(assetPath("/academy/traces/a.json", "")).toBe("/academy/traces/a.json");
  expect(assetPath("/harness-academy/academy/traces/a.json", "/harness-academy")).toBe("/harness-academy/academy/traces/a.json");
});
it.each(["https://example.com/a", "//evil.com/a", "relative", "/../a", "/a/../b", "/a\\b", "/%2e%2e/a", "/a?key=secret"])("拒绝非本地资源路径 %s", resource => {
  expect(() => assetPath(resource, "/harness-academy")).toThrow(/资源路径/);
});
it.each(["https://example.com", "//evil.com", "no-leading-slash", "/../base", "/base/"])("拒绝无效构建前缀 %s", prefix => {
  expect(() => assetPath("/a.json", prefix)).toThrow(/前缀/);
});
