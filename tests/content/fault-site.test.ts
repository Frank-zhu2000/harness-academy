import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { cases, run, compare } from "../../exercises/fault-lab/lab.ts";
import { policy as starter } from "../../exercises/fault-lab/policy.ts";
import { policy as reference } from "../../exercises/fault-lab/reference.ts";
import { normal, samples } from "../../apps/web/lib/fault-samples.js";
import { faults } from "../../apps/web/lib/fault-questions.js";

it("页面逐步证据来自交付包的正常、错误和参考策略，六关没有重复", () => {
  const ids = ["timeout", "duplicate", "approval", "write", "context", "memory"];
  expect(faults.map(q => q.id)).toEqual(ids);
  expect(Object.keys(samples)).toEqual(ids);
  expect(normal).toEqual(run({}, starter));
  expect(normal).toEqual(run({}, reference));
  for (const question of faults) {
    const pair = samples[question.id];
    const exercise = cases.find(s => s.key === pair.key);
    if (!exercise) throw new Error(pair.key);
    expect(exercise.fault).toBe(question.id);
    const broken = run(exercise.input, starter);
    const fixed = run(exercise.input, reference);
    expect(pair.key).toBe(question.key);
    expect(pair.broken).toEqual(broken);
    expect(pair.fixed).toEqual(fixed);
    expect(compare(exercise, broken)).toBeTruthy();
    expect(compare(exercise, fixed)).toBe("");
    expect(question.choices).toHaveLength(3);
    expect(question.choices.filter(c => c.right)).toHaveLength(1);
    expect(new Set(question.choices.map(c => c.why)).size).toBe(3);
    expect(question.href).toMatch(/^\/learn\//u);
    expect(question.probe).not.toBe(pair.key);
    expect(cases.some(c => c.fault === question.id && c.key === question.probe)).toBe(true);
  }
});

it("实验室入口、路由与模拟边界可静态发现", () => {
  for (const path of ["apps/web/app/handoff/page.tsx", "apps/web/components/home/Library.tsx"]) {
    expect(readFileSync(path, "utf8")).toContain('href="/fault-lab/"');
  }
  expect(readFileSync("scripts/check-content.ts", "utf8")).toContain('"fault-lab"');
  expect(readFileSync("tests/e2e/site-routes.ts", "utf8")).toContain('"fault-lab/"');
  for (const name of ["app/fault-lab/page.tsx", "components/FaultLab.tsx", "lib/fault-samples.ts"]) {
    expect(readFileSync("apps/web/" + name, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});
