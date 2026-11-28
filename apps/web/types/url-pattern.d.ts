import type { URLPattern as Pattern } from "urlpattern-polyfill";

// Node 22 的全局声明尚未包含这两个名称；按 URL Pattern 标准补齐 Next 声明的引用。
declare global {
  type URLPatternInput = NonNullable<ConstructorParameters<typeof Pattern>[0]>;
  interface URLPatternOptions { ignoreCase?: boolean }
}
