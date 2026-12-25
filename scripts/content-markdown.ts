import { createProcessor } from "@mdx-js/mdx";
import type { Root, RootContent } from "mdast";

type MarkdownNode = Root | RootContent;
type Component = { name: string; attributes: Map<string, string>; inLimits: boolean; inExercise: boolean };
type MarkdownSection = { title: string; hasBody: boolean; code: string[] };
export interface MarkdownContent {
  headings: string[];
  sections: MarkdownSection[];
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

function headingDepth(node: MarkdownNode): number | undefined {
  if (node.type === "heading") return node.depth;
  if (node.type === "paragraph" && node.children.length === 1) {
    const child = node.children[0];
    if (child) return headingDepth(child);
  }
  if ((node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") && node.name && /^h[1-6]$/u.test(node.name)) {
    return Number(node.name.slice(1));
  }
  return undefined;
}

function hasSectionBody(node: MarkdownNode): boolean {
  if (headingDepth(node) !== undefined || node.type === "mdxFlowExpression" || node.type === "mdxTextExpression" || node.type === "html") return false;
  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    if (node.name === "summary") return false;
    if (node.name === "Exercise") return true;
  }
  if ("value" in node && typeof node.value === "string") {
    const text = node.value.trim();
    return text.length > 0 && !/^(?:TODO|TBD|待补充|待完善)[。.!！…]*$/iu.test(text);
  }
  return "children" in node && node.children.some(hasSectionBody);
}

// 与站点使用相同的 MDX 语法，只解析语法树，不编译或执行文章。
export function inspectMarkdown(body: string): MarkdownContent {
  const content: MarkdownContent = { headings: [], sections: [], ids: new Set(), links: [], components: [], code: [] };
  const definitions = new Map<string, string>();
  const references: string[] = [];
  function visit(node: MarkdownNode, section?: MarkdownSection, topLevel = false): void {
    if (node.type === "code" || node.type === "inlineCode") { content.code.push(node.value); section?.code.push(node.value); return; }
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
      if (node.name && /^[A-Z]/u.test(node.name)) {
        const standalone = topLevel && node.type === "mdxJsxFlowElement" &&
          node.attributes.length === 0 && node.children.length === 0;
        content.components.push({ name: node.name, attributes,
          inLimits: standalone && section?.title === "失败与边界",
          inExercise: standalone && section?.title === "动手练习",
        });
      }
    }
    if ("children" in node) for (const child of node.children) visit(child, section);
  }
  let current: MarkdownSection | undefined;
  for (const node of processor.parse(body).children) {
    const depth = headingDepth(node);
    if (depth === 2) {
      current = { title: textContent(node), hasBody: false, code: [] };
      content.sections.push(current);
    } else if (depth === 1) current = undefined;
    if (current && depth === undefined) current.hasBody ||= hasSectionBody(node);
    visit(node, depth === undefined ? current : undefined, true);
  }
  for (const identifier of references) {
    const target = definitions.get(identifier);
    if (target !== undefined) content.links.push(target);
  }
  return content;
}
