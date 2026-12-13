import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import { parseCourseBundle, parseTrace } from "@harness/contracts";
import { scanPublicData } from "../packages/runtime/src/trace/redact.js";
import type { DefaultTreeAdapterTypes } from "parse5";

interface Reference { file: string; target: string; externalLink: boolean }
const site = "http://academy.invalid";

export async function checkStatic(root: string, basePath: string): Promise<{ errors: string[] }> {
  if (basePath && !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/iu.test(basePath)) throw new Error("构建前缀无效");
  const directory = await realpath(root);
  const errors: string[] = [];
  const files = new Set<string>();
  const fragments = new Map<string, Set<string>>();
  const links: Reference[] = [];

  function inspectHtml(file: string, body: string) {
    const ids = new Set<string>();
    function walk(node: DefaultTreeAdapterTypes.Node): void {
      if ("attrs" in node) {
        for (const { name, value } of node.attrs) {
          if (name === "id") ids.add(value);
          if (name === "srcset") {
            for (const match of value.matchAll(/(?:^|,\s*)\s*([^,\s]+)(?:\s+[^,]*)?/gu)) {
              if (match[1]) links.push({ file, target: match[1], externalLink: false });
            }
          }
          if (name === "src" || name === "href" || name === "poster") {
            links.push({ file, target: value, externalLink: node.tagName === "a" && name === "href" });
          }
        }
      }
      if ("childNodes" in node) node.childNodes.forEach(walk);
    }
    walk(parse(body));
    fragments.set(file, ids);
  }

  function inspectText(file: string, body: string) {
    // 课程包和 Diff 包含教学源码。所有文件都查私密内容，运行时依赖标记仅在可执行脚本中判断。
    if (/(?:^|[\s"'(=]|&#x27;)[a-z]:[\\/]+[\w.-]|(?:^|[\s"'(=])\/(?:Users|home|private|tmp|mnt)\/[\w.-]/imu.test(body)) {
      errors.push("包含宿主绝对路径：" + file);
    }
    if (/\b(?:sk-|ghp_|github_pat_)[a-z0-9_-]{12,}|\bbearer\s+[a-z0-9._~+/-]{8,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/iu.test(body)) {
      errors.push("包含疑似凭据：" + file);
    }
    if (/\.[cm]?js$/iu.test(file) && /@harness\/(?:runtime|cli)|MODEL_(?:BASE_URL|API_KEY|ID)|node_modules\/openai|OpenAIError|OPENAI_API_KEY/u.test(body)) {
      errors.push("客户端脚本包含本地运行时或模型依赖：" + file);
    }
    if (file.endsWith(".css")) {
      for (const match of body.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/giu)) {
        const target = match[1]?.trim();
        if (target && !target.startsWith("#") && !target.startsWith("data:")) links.push({ file, target, externalLink: false });
      }
    }
    if (file.endsWith(".json")) {
      try {
        const data: unknown = JSON.parse(body);
        if (!file.startsWith("academy/courses/") && scanPublicData(data).length) {
          errors.push("静态数据含不可公开字段或内容：" + file);
        }
        if (containsRecording(data)) {
          errors.push("发现私有录制：" + file);
        } else if (file.startsWith("academy/traces/")) {
          const trace = parseTrace(data);
          if (file !== "academy/traces/" + trace.id + ".json") errors.push("回放文件名不匹配：" + file);
          required.add("academy/courses/" + trace.lessonId + ".json");
        } else if (file.startsWith("academy/courses/")) {
          const course = parseCourseBundle(data);
          if (file !== "academy/courses/" + course.lessonId + ".json") errors.push("课程包文件名不匹配：" + file);
        }
      } catch { errors.push("静态数据无法解析：" + file); }
    }
    if (file.endsWith(".html")) inspectHtml(file, body);
  }

  function containsRecording(value: unknown): boolean {
    if (!value || typeof value !== "object") return false;
    if ("schemaVersion" in value && value.schemaVersion === "raw-1") return true;
    return Object.values(value).some(containsRecording);
  }

  const required = new Set(["index.html", "404.html"]);
  async function visit(folder: string): Promise<void> {
    for (const entry of await readdir(path.join(directory, folder), { withFileTypes: true })) {
      const file = path.posix.join(folder, entry.name);
      if (entry.isSymbolicLink()) { errors.push("不允许符号链接：" + file); continue; }
      if (entry.isDirectory()) {
        if ([".git", ".env", ".verification", "node_modules"].includes(entry.name.toLowerCase())) errors.push("不允许私有目录：" + file);
        else await visit(file);
        continue;
      }
      if (!entry.isFile()) { errors.push("非常规文件：" + file); continue; }
      // Pages 归档只能包含独立的普通文件，硬链接在目录项中也会显示为普通文件。
      if ((await lstat(path.join(directory, file))).nlink > 1) {
        errors.push("不允许硬链接：" + file);
        continue;
      }
      files.add(file);
      if (/^(?:\.env(?:\.|$)|\.git$)|^(?:raw(?:-1)?|private)\.json$|\.raw\.json$/iu.test(entry.name)) {
        errors.push("不允许私有文件：" + file);
      }
      const route = /^(playground|diff)\/([^/]+)\/index\.html$/u.exec(file);
      if (route) {
        const id = route[2];
        if (route[1] === "playground") required.add("academy/traces/" + id + ".json");
        else {
          required.add("academy/courses/" + id + ".json");
          required.add("academy/diffs/" + id + ".diff");
        }
      }
      if (/\.(?:html|[cm]?js|css|txt|json|diff|svg|map)$/iu.test(file)) {
        inspectText(file, await readFile(path.join(directory, file), "utf8"));
      }
    }
  }
  await visit("");
  for (const filename of required) if (!files.has(filename)) errors.push("缺少页面：" + filename);
  for (const { file, target, externalLink } of links) {
    try {
      const page = new URL(basePath + "/" + file.replace(/index\.html$/u, ""), site);
      const url = new URL(target, page);
      if (url.origin !== site) {
        if (!externalLink || !/^(?:https?|mailto):$/u.test(url.protocol)) errors.push("不允许的外部资源：" + file);
        continue;
      }
      const pathname = decodeURIComponent(url.pathname);
      if (pathname !== basePath && !pathname.startsWith(basePath + "/")) {
        errors.push("资源前缀不符：" + file);
        continue;
      }
      const relative = pathname.slice(basePath.length).replace(/^\//u, "");
      const destination = !relative || relative.endsWith("/") ? relative + "index.html" : relative;
      if (!files.has(destination)) errors.push(file + " 缺少资源 " + destination);
      else if (url.hash && !fragments.get(destination)?.has(decodeURIComponent(url.hash.slice(1)))) {
        errors.push(file + " 的片段无法定位到 " + destination);
      }
    } catch { errors.push("无效静态链接：" + file); }
  }
  return { errors: [...new Set(errors)].sort() };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, value, extra] = process.argv.slice(2);
  if (flag !== "--base-path" || extra !== undefined || (value !== undefined && value !== "" && value !== "/harness-academy")) {
    process.stderr.write("用法：npm run check:static -- --base-path <空前缀或 /harness-academy>\n");
    process.exitCode = 2;
  } else {
    const basePath = value ?? "";
    const root = path.resolve("apps/web/out");
    const { errors } = await checkStatic(root, basePath);
    for (const error of errors) process.stderr.write(error + "\n");
    process.stdout.write("静态检查 " + (basePath || "/") + "，" + errors.length + " 项错误。\n");
    process.exitCode = errors.length ? 1 : 0;
  }
}
