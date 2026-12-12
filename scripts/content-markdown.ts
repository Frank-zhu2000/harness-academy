import { createProcessor } from "@mdx-js/mdx";
import type { Root, RootContent } from "mdast";

type MarkdownNode = Root | RootContent;
type Component = { name: string; attributes: Map<string, string> };
export interface MarkdownContent {
  headings: string[];
  ids: Set<string>;
  links: string[];
  components: Component[];
  code: string[];
}

const processor = createProcessor();

function textContent(node: MarkdownNode): string {
  if ("value" in node && typeof node.value === "string") return node.value;
  return "children" in node ? node.children.map(textContent).join("") : "";
}

// 与站点使用相同的 MDX 语法，只解析语法树，不编译或执行文章。
export function inspectMarkdown(body: string): MarkdownContent {
  const content: MarkdownContent = { headings: [], ids: new Set(), links: [], components: [], code: [] };
  const definitions = new Map<string, string>();
  const references: string[] = [];
  function visit(node: MarkdownNode): void {
    if (node.type === "code" || node.type === "inlineCode") { content.code.push(node.value); return; }
    if (node.type === "heading") content.headings.push(textContent(node));
    if (node.type === "link" || node.type === "image") content.links.push(node.url);
    if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
    if (node.type === "linkReference" || node.type === "imageReference") references.push(node.identifier);
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      const attributes = new Map<string, string>();
      for (const attribute of node.attributes) {
        if (attribute.type === "mdxJsxAttribute" && typeof attribute.value === "string") attributes.set(attribute.name, attribute.value);
      }
      if (node.name && /^[a-z][a-z0-9-]*$/u.test(node.name)) {
        const id = attributes.get("id");
        // 当前站点没有自动添加标题 id 的插件，不能从 Markdown 标题虚构片段。
        if (id) content.ids.add(id);
        if (/^h[1-6]$/u.test(node.name)) content.headings.push(textContent(node));
      }
      const href = attributes.get("href");
      if (href) content.links.push(href);
      if (node.name && /^[A-Z]/u.test(node.name)) content.components.push({ name: node.name, attributes });
    }
    if ("children" in node) for (const child of node.children) visit(child);
  }
  visit(processor.parse(body));
  for (const identifier of references) {
    const target = definitions.get(identifier);
    if (target !== undefined) content.links.push(target);
  }
  return content;
}
