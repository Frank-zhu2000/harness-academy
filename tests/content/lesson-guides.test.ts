import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { loadCurriculum, loadStudyGuide } from "../../apps/web/lib/content.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";
import { checkContent } from "../../scripts/check-content.js";

it("每一课都能从正文追溯到固定源码和主回放的全部事件", async () => {
  const { lessons } = await loadCurriculum();
  expect(lessons).toHaveLength(6);
  for (const lesson of lessons) {
    const guide = await loadStudyGuide(lesson);
    if (!guide) throw new Error(`${lesson.title} 尚未配置作者讲解`);
    const article = inspectMarkdown(await readFile(lesson.articlePath, "utf8"));
    const refs = (name: string, attr: string) => article.components.filter(item => item.name === name).map(item => item.attributes.get(attr));
    expect(refs("TraceLink", "step"), lesson.title).toEqual(guide.trace.events.map((_, i) => String(i + 1)));
    expect(refs("CodeExcerpt", "anchorId").sort(), lesson.title).toEqual(guide.notes.excerpts.map(item => item.anchorId).sort());
    expect(guide.notes.excerpts.length).toBeGreaterThanOrEqual(3);
    expect(refs("Exercise", "id"), lesson.title).toEqual(guide.notes.questions.map(item => item.id));
    expect(guide.notes.questions).toHaveLength(2);
    for (const id of lesson.traceIds.slice(1)) expect(article.links).toContain(`/playground/${id}/`);
  }
}, 20_000);

it.each<"draft" | "release">(["draft", "release"])("实际课程在 %s 检查中没有缺项或提示", async mode => {
  const report = await checkContent(process.cwd(), mode);
  expect(report).toEqual({ errors: [], warnings: [] });
}, 20_000);
