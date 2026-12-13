import { JsonObjectSchema, JsonSchema } from "@harness/contracts";
import type { JsonValue, ToolCall } from "@harness/contracts";
import type { ModelPort, ModelResponse } from "@harness/core";

export const LESSON06_INPUT = "用两个独立只读子任务检查 README.md 与 docs/guide.md 的文档链接，收集实际结果；本课短演示不修改工作区，再单独提出文档检查约定作为下次会话的记忆。";
export const REPO_REVIEW_INPUT = "用两个只读子任务检查 README.md 与 docs/guide.md，汇总修复计划；批准后逐次修正本地相对文档链接，读回并检查，再单独提议保存文档检查约定。不访问网络，不执行文件。";
export const REPO_REVIEW_MEMORY = "文档链接使用工作区相对路径，修改后先运行本地链接检查。";
export const REPO_REVIEW_FILES: Readonly<Record<string, string>> = {
  "README.md": "# 示例项目\n\n请先阅读[入门指南](docs/start.md)。\n",
  "docs/guide.md": "# 入门指南\n\n返回[项目介绍](../OVERVIEW.md)。\n",
};
export const REPO_REVIEW_FIXED: Readonly<Record<string, string>> = {
  "README.md": "# 示例项目\n\n请先阅读[入门指南](docs/guide.md)。\n",
  "docs/guide.md": "# 入门指南\n\n返回[项目介绍](../README.md)。\n",
};
function array(content: string | undefined): JsonValue[] | null {
  try {
    const input: unknown = JSON.parse(content ?? "null"); const parsed = JsonSchema.safeParse(input);
    return parsed.success && Array.isArray(parsed.data) ? parsed.data : null;
  } catch { return null; }
}
export function createLesson06Model(): ModelPort {
  const steps = new Map<string, number>();
  const usage: ModelResponse["usage"] = { source: "unknown", inputTokens: null, outputTokens: null };
  return { complete(request, signal) {
    if (signal.aborted) return Promise.reject(new Error("CANCELLED"));
    const agent = request.messages[0]?.id.replace(/-system$/u, "") ?? "main";
    const step = steps.get(agent) ?? 0; steps.set(agent, step + 1);
    const reply = (content: string, calls: ToolCall[] = [], refusal = false): ModelResponse => ({ message: { id: `${agent}-model-${step}`, role: "assistant", source: "model", content, ...(calls.length ? { toolCalls: calls } : {}) }, usage, finish: refusal ? "refusal" : calls.length ? "tools" : "complete" });
    const fail = () => reply("存在未完成的调查、被拒绝操作或不匹配的演示样本，未声明整体完成；已经发生的结果以工具记录为准。", [], true);
    const call = (id: string, name: string, args: ToolCall["arguments"]): ToolCall => ({ id: `${agent}-${id}`, name, arguments: args });
    const tools = request.messages.filter(message => message.role === "tool");
    if (request.purpose !== "task") return Promise.resolve(fail());
    if (agent !== "main") {
      const filename = agent.endsWith("-guide") ? "docs/guide.md" : "README.md";
      if (step === 0) return Promise.resolve(reply("仅调查指定文档，不继承父任务历史或写权限。", [call("read", "read_file", { path: filename }), call("links", "check_links", { files: [filename] })]));
      const content = tools.find(message => message.toolCallId === `${agent}-read`)?.content.replaceAll("\r\n", "\n");
      const links = array(tools.find(message => message.toolCallId === `${agent}-links`)?.content);
      if ((content !== REPO_REVIEW_FILES[filename] && content !== REPO_REVIEW_FIXED[filename]) || !links) return Promise.resolve(fail());
      const broken: string[] = [];
      for (const item of links) {
        const parsed = JsonObjectSchema.safeParse(item);
        if (!parsed.success || typeof parsed.data.exists !== "boolean" || typeof parsed.data.target !== "string") return Promise.resolve(fail());
        if (!parsed.data.exists) broken.push(parsed.data.target);
      }
      return Promise.resolve(reply(JSON.stringify({ file: filename, broken, observed: "只读文件与本地链接检查的实际结果" })));
    }
    const task = request.messages.find(message => message.source === "user")?.content;
    const repair = task === REPO_REVIEW_INPUT;
    if (step === 0) return Promise.resolve(reply("分别调查两份文档，子任务独立且只读。", [call("delegate", "delegate_tasks", { tasks: [
      { id: "readme", input: "只读检查 README.md，报告实际相对链接及缺失文件。" },
      { id: "guide", input: "只读检查 docs/guide.md，报告实际相对链接及缺失文件。" },
    ] })]));
    if (tools.some(message => /^(?:[A-Z_]+)：/u.test(message.content) && !/^MEMORY_(?:ACCEPTED|REJECTED)：/u.test(message.content))) return Promise.resolve(fail());
    const children = array(tools.find(message => message.toolCallId === "main-delegate")?.content);
    if (!children || children.some(item => { const child = JsonObjectSchema.safeParse(item); return !child.success || child.data.status !== "completed"; })) return Promise.resolve(fail());
    if (!repair) {
      if (step === 1) return Promise.resolve(reply("子任务结果已收集，工作区保持只读；单独提议下次会话的记忆。", [call("remember", "remember", { text: REPO_REVIEW_MEMORY })]));
      const accepted = tools.at(-1)?.content.startsWith("MEMORY_ACCEPTED：");
      return Promise.resolve(reply(`两个只读子任务已完成调查，未修改工作区。记忆${accepted ? "已单独确认保存，仅下次运行加载" : "未保存"}；当前请求快照没有被回写。`));
    }
    if (step === 1) return Promise.resolve(reply("两份调查已收齐，先载入文档检查资料，再整理修复计划。",
      [call("review", "load_skill", { name: "document-review" })]));
    if (step === 2 && !request.messages.some(message => message.source === "skill" && message.content.trim())) return Promise.resolve(fail());
    if (step === 2) return Promise.resolve(reply("汇总调查结果，先确认完整修复计划。", [call("plan", "update_plan", { items: ["将 README.md 的指南链接改为 docs/guide.md。", "将 docs/guide.md 的返回链接改为 ../README.md。", "读回两份文档并运行本地链接检查，另行确认记忆建议。"] })]));
    if (step === 3) return Promise.resolve(reply("提交计划；批准计划不代表批准具体写入。", [call("submit", "submit_plan", {})]));
    if (step === 4) return Promise.resolve(reply("请求批准 README.md 的具体修改。", [call("write-readme", "write_file", { path: "README.md", content: REPO_REVIEW_FIXED["README.md"] ?? "" })]));
    if (step === 5) return Promise.resolve(reply("请求批准指南的具体修改。", [call("write-guide", "write_file", { path: "docs/guide.md", content: REPO_REVIEW_FIXED["docs/guide.md"] ?? "" })]));
    if (step === 6) return Promise.resolve(reply("读回实际文件，再检查全部相对文档链接。", [call("verify-readme", "read_file", { path: "README.md" }), call("verify-guide", "read_file", { path: "docs/guide.md" }), call("verify-links", "check_links", { files: ["README.md", "docs/guide.md"] })]));
    const links = array(tools.find(message => message.toolCallId === "main-verify-links")?.content);
    const verified = links?.length === 2 && links.every(item => { const link = JsonObjectSchema.safeParse(item); return link.success && link.data.exists === true; });
    if (!verified || tools.find(message => message.toolCallId === "main-verify-readme")?.content.replaceAll("\r\n", "\n") !== REPO_REVIEW_FIXED["README.md"]
      || tools.find(message => message.toolCallId === "main-verify-guide")?.content.replaceAll("\r\n", "\n") !== REPO_REVIEW_FIXED["docs/guide.md"]) return Promise.resolve(fail());
    if (step === 7) return Promise.resolve(reply("两份文件已读回，本地链接检查通过；单独提议跨会话约定。", [call("remember", "remember", { text: REPO_REVIEW_MEMORY })]));
    return Promise.resolve(reply(`两份文档已按逐次批准修正，并经实际读回与本地链接检查。记忆${tools.at(-1)?.content.startsWith("MEMORY_ACCEPTED：") ? "已确认保存，下次运行加载" : "未保存"}。没有访问外部网络或执行文档。`));
  } };
}
