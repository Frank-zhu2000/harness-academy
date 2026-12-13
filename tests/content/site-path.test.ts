import { expect, it } from "vitest";
import { sitePath } from "../helpers/site-path.js";

it.each(["", "/harness-academy"])("从 origin 拼接前缀与相对读者路径 %s", prefix => {
  const origin = "http://127.0.0.1:4173";
  expect(new URL(sitePath("./", prefix), origin).href).toBe(origin + prefix + "/");
  expect(sitePath("learn/minimal-loop/", prefix)).toBe(prefix + "/learn/minimal-loop/");
  expect(sitePath("./playground/lesson-01-scripted/?step=6", prefix)).toBe(prefix + "/playground/lesson-01-scripted/?step=6");
});

it("拒绝测试把整个前缀或站外地址当相对路径再次拼入", () => {
  for (const route of ["/harness-academy/", "harness-academy/learn/", "https://example.org/"]) {
    expect(() => sitePath(route, "/harness-academy")).toThrow();
  }
});
