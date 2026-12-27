import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { loadCurriculum } from "../../apps/web/lib/content.js";
import { projectSteps } from "../../apps/web/lib/first-harness.js";
import { exercises } from "../../exercises/first-harness/checks/journey.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";

test("六步覆盖练习文件里的全部函数，检查项数与本机验收一致", async () => {
  const harness = await import("../../exercises/first-harness/harness.js");
  const counts = new Map<number, number>();
  exercises(step => counts.set(step, (counts.get(step) ?? 0) + 1), harness);
  expect(projectSteps.map(step => [step.id, step.checks])).toEqual([...counts].sort(([a], [b]) => a - b));
  expect(projectSteps.flatMap(step => step.target.split(" · ")).sort()).toEqual(Object.keys(harness).sort());
});

test("每步先运行对应演示再单独验收，最后一步还要检查全部六步", () => {
  const scenarios = [["1"], ["2"], ["3 deny", "3 allow"], ["4 allow"], ["5 deny", "5 allow"], ["6 allow", "6 allow save"]];
  expect(projectSteps.map(step => step.commands)).toEqual(scenarios.map((args, index) => [
    ...args.map(arg => `node demo.ts ${arg}`),
    `node check.ts ${index + 1}`,
    ...(index === scenarios.length - 1 ? ["node check.ts"] : []),
  ]));
});

test("回看链接指向同一课正文中存在的段落", async () => {
  const { lessons } = await loadCurriculum();
  expect(projectSteps.map(step => step.id)).toEqual(lessons.map(lesson => lesson.order));
  for (const lesson of lessons) {
    const step = projectSteps.find(item => item.id === lesson.order);
    const { ids } = inspectMarkdown(await readFile(lesson.articlePath, "utf8"));
    expect([...ids].map(id => `/learn/${lesson.slug}/#${id}`), lesson.title).toContain(step?.href);
  }
});
