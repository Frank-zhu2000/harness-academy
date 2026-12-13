import { isDeepStrictEqual } from "node:util";
import { JsonObjectSchema, JsonSchema, PublicTraceSchema } from "@harness/contracts";
import type { JsonValue, Message, PublicTrace, ToolCall } from "@harness/contracts";

const headerName = /^(?:proxy-)?authorization$/iu;
const privateField = /^(?:env|environment|environmentVariables|credentials?|cookie|setCookie|x?apiKey|accessToken|refreshToken|(?:raw|provider|vendor)(?:Response|Payload))$/iu;
const headerText = /\b(?:proxy-)?authorization["']?[ \t]*:[ \t]*\S/iu;
const windowsPath = /\b[a-z]:[\\/]|\\\\[^\\/\s]+\\/iu;
// 文档注释开头不构成绝对路径；注释内部仍逐处检查。
const posixPath = /(?:^|[\s"'(=,:[{，：])\/(?!\/|\*\*?(?:\s|\\[rn]))[^\s"']|\p{Script=Han}\/[\w.-]+\//u;
const fileUrl = /file:\/\/[^\s"'\x60<>]/iu;
const token = /\b(?:bearer\s+[a-z0-9._~+/-]{8,}|(?:sk-|ghp_|github_pat_)[a-z0-9_-]{12,})/iu;

type Finding = { path: string; reason: string };

function risk(text: string): string | undefined {
  if (headerText.test(text)) return "公开数据中包含认证头";
  if (windowsPath.test(text) || posixPath.test(text) || fileUrl.test(text)) return "公开数据中包含宿主路径";
  if (token.test(text)) return "公开数据中包含疑似令牌";
  return undefined;
}

// 位置使用 JSON Pointer，诊断不复制字段值。
function inspect(input: unknown, sensitive: readonly string[]): Finding[] {
  const data = JsonSchema.safeParse(input);
  if (!data.success) return [{ path: "", reason: "公开数据必须是有效的 JSON" }];

  const findings: Finding[] = [];
  function visit(value: JsonValue, path: string, key?: string): void {
    const scalar = value === null || typeof value !== "object" ? String(value) : undefined;
    if (sensitive.some(part => key?.includes(part) || scalar?.includes(part))) {
      findings.push({ path: "", reason: "含有未脱敏的值" });
      return;
    }
    // 嵌套工具参数与输入定义是开放 JSON，不能靠删除字段改变已记录的调用。
    if (key !== undefined && privateField.test(key.replace(/[-_]/gu, ""))) {
      findings.push({ path, reason: "公开数据中包含私有字段" });
      return;
    }
    const reason = key !== undefined && headerName.test(key.trim()) ? "公开数据中包含认证头"
      : typeof value === "string" ? risk(value) : undefined;
    if (reason) {
      findings.push({ path, reason });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, path + "/" + index));
    } else if (value !== null && typeof value === "object") {
      for (const [name, item] of Object.entries(value)) {
        const keyRisk = risk(name);
        if (keyRisk) {
          findings.push({ path, reason: keyRisk });
          continue;
        }
        const segment = name.replaceAll("~", "~0").replaceAll("/", "~1");
        visit(item, path + "/" + segment, name);
      }
    }
  }
  visit(data.data, "");
  return findings;
}

export function scanPublicData(input: unknown): Finding[] {
  return inspect(input, []);
}

type ExportOptions = { workspace: string; sensitiveValues: readonly string[] };

function checkedTrace(input: unknown): PublicTrace {
  const result = PublicTraceSchema.safeParse(input);
  if (!result.success) throw new Error("公开轨迹结构或引用校验失败");
  return result.data;
}

// 只修改校验器返回的副本。标识、来源、摘要和工具结构仍须原样通过最终检查。
function redactText(trace: PublicTrace, replace: (text: string) => string): void {
  function argument(value: JsonValue): JsonValue {
    if (typeof value === "string") return replace(value);
    if (Array.isArray(value)) return value.map(argument);
    if (value !== null && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) value[key] = argument(child);
    }
    return value;
  }
  function call(item: ToolCall): void {
    argument(item.arguments);
  }
  function message(item: Message): void {
    item.content = replace(item.content);
    item.toolCalls?.forEach(call);
  }

  trace.title = replace(trace.title);
  for (const snapshot of trace.snapshots) {
    snapshot.messages.forEach(message);
    for (const tool of snapshot.tools) tool.description = replace(tool.description);
  }
  for (const { payload } of trace.events) {
    if ("input" in payload) payload.input = replace(payload.input);
    if ("message" in payload) message(payload.message);
    if ("call" in payload) call(payload.call);
    if ("content" in payload) payload.content = replace(payload.content);
    if ("approval" in payload) payload.approval.summary = replace(payload.approval.summary);
    if ("reason" in payload) payload.reason = replace(payload.reason);
    if ("items" in payload) payload.items = payload.items.map(replace);
    if ("task" in payload) payload.task = replace(payload.task);
    if ("text" in payload) payload.text = replace(payload.text);
  }
}

function workspacePrefixes(workspace: string): string[] {
  const root = workspace.replace(/[\\/]+$/u, "");
  if (/^[a-z]:[\\/]/iu.test(root)) return [root.replaceAll("\\", "/"), root.replaceAll("/", "\\")];
  if (root.startsWith("/")) return [root];
  throw new Error("工作区需要具体的绝对目录");
}

export function exportPublicTrace(raw: unknown, options: ExportOptions): PublicTrace {
  // 只接收字段完整的轨迹候选。原有标记不代表已通过检查，不能替 raw-1 补造来源。
  const candidate = JsonObjectSchema.safeParse(raw);
  if (!candidate.success || !isDeepStrictEqual(candidate.data, raw)) throw new Error("公开轨迹结构校验失败");
  const capture = candidate.data.capture;
  if (!capture || typeof capture !== "object" || Array.isArray(capture)
      || ("sanitized" in capture && typeof capture.sanitized !== "boolean")) {
    throw new Error("公开轨迹录制信息校验失败");
  }
  // 在私有副本上按公开契约校验，防止替换掩盖已有的参数错配。
  capture.sanitized = true;
  const trace = checkedTrace(candidate.data);
  const prefixes = workspacePrefixes(options.workspace);
  if (options.sensitiveValues.some(value => !value.trim())) throw new Error("敏感值不能为空");
  const sensitive = [...new Set(options.sensitiveValues)].sort((a, b) => b.length - a.length);
  redactText(trace, text => {
    for (const prefix of prefixes) {
      text = text.replaceAll(prefix, (match: string, index: number) => {
        const next = text[index + match.length];
        return next === undefined || /[\\/\s"',)，。]/u.test(next) ? "[工作区]" : match;
      });
    }
    for (const part of sensitive) text = text.replaceAll(part, "[已脱敏]");
    return text;
  });
  if (inspect(trace, [...prefixes, ...sensitive]).length) throw new Error("公开轨迹含有不能安全导出的数据");
  return checkedTrace(trace);
}
