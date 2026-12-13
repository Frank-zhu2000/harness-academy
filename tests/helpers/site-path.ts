// Playwright 的 baseURL 只提供 origin，入口地址在此显式拼接一次前缀。
export function sitePath(route: string, prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? ""): string {
  const relative = route.replace(/^\.\//u, "");
  if (relative.startsWith("/") || relative.includes(":") || (prefix && relative.startsWith(prefix.slice(1) + "/"))) {
    throw new Error("测试入口仅接受不带部署前缀的相对站内路径");
  }
  return prefix + "/" + relative;
}
