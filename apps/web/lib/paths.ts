export function assetPath(resource: string, basePath: string = process.env.NEXT_PUBLIC_BASE_PATH ?? ""): string {
  if (basePath !== "" && !/^\/(?:[a-zA-Z0-9_-]+)(?:\/[a-zA-Z0-9_-]+)*$/u.test(basePath)) throw new Error("构建前缀无效");
  if (!resource.startsWith("/") || resource.startsWith("//") || /[\\:%?#]/u.test(resource)
    || Array.from(resource).some(character => character.charCodeAt(0) < 32)
    || resource.split("/").some(part => part === "." || part === "..")) throw new Error("资源路径必须是本地绝对路径");
  if (!basePath || resource === basePath || resource.startsWith(`${basePath}/`)) return resource;
  return `${basePath}${resource}`;
}
