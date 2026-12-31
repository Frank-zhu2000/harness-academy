import { readFileSync } from "node:fs";
import { parseCaseIntroductions, parseCurriculum } from "@harness/contracts";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const curriculum = parseCurriculum(JSON.parse(readFileSync("content/curriculum.json", "utf8")));
const cases = parseCaseIntroductions(JSON.parse(readFileSync("content/cases.json", "utf8")));

export const readerRoutes = [
  "./", ...curriculum.lessons.map(l => "learn/" + l.slug + "/"),
  ...curriculum.lessons.map(l => "diff/" + l.id + "/"),
  ...curriculum.lessons.flatMap(l => l.traceIds.map(id => "playground/" + id + "/")),
  ...cases.map(c => "cases/" + c.id + "/"), "glossary/", "about/", "practicum/", "self-check/", "first-harness/", "challenges/", "handoff/", "fault-lab/", "evaluation/", "observability/", "resource-budget/",
];

export async function expectReady(page: Page, route: string) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  if (route.startsWith("playground/")) {
    await expect(page.getByTestId("step-position")).toBeVisible();
    await expect(page.getByTestId("trace-player")).toBeVisible();
  }
  if (route === "practicum/") await expect(page.locator("#open-37")).toBeVisible();
  if (route === "first-harness/" || route === "challenges/") await expect(page.locator("[data-project-task]:visible pre")).toBeVisible();
  if (route === "fault-lab/") await expect(page.locator("[data-fault-option]")).toHaveCount(3);
  if (route === "evaluation/") await expect(page.getByRole("radio")).toHaveCount(2);
  if (route === "observability/") await expect(page.getByRole("button", { name: "合并去重" })).toBeVisible();
  if (route === "resource-budget/") await expect(page.getByRole("slider", { name: "点数上限" })).toBeVisible();
  if (route === "handoff/") await expect(page.locator("#evidence summary")).toHaveCount(4);
  if (route === "self-check/") await expect(page.locator("main h2").first()).toBeVisible();
  if (route.startsWith("diff/")) await expect(page.getByTestId("diff-content")).toContainText("diff --git");
}
