import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseTrace } from "@harness/contracts";
import { expect, test } from "vitest";
import { Entry } from "../../apps/web/components/practicum/Entry.js";
import { Review } from "../../apps/web/components/practicum/Review.js";
import { buildPracticum, findRecords } from "../../apps/web/lib/practicum.js";

const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/repo-review-live.json", "utf8")));

test("独立查证的搜索结果与普通记录一样，收起时不提前标明结果", () => {
  function unused() {}
  for (const row of buildPracticum(trace)) {
    const render = (guided: boolean) => renderToStaticMarkup(createElement(Entry, {
      row, expanded: false, pinned: false, searching: true, guided, toggle: unused, cite: unused, jump: unused,
    }));
    const independent = render(false);
    expect(independent).toContain(row.actor + " · ");
    expect(independent).not.toMatch(/entry failed|读取失败|工具报错|批准写入|约定已保存|记忆提议/u);
    if (row.event.type === "memory.updated") expect(independent).toContain("记忆更新");
    const assisted = render(true);
    expect(assisted).toContain(row.title);
    expect(assisted.includes("工具报错")).toBe(row.failed);
  }
});

test("独立复盘分开诊断判断、缺证和多引，按需展开解析", () => {
  function unused() {}
  const answers = [
    { choice: 0, pins: [37, 43] },
    { choice: 2, pins: [79, 89] },
    { choice: 0, pins: [61, 83, 97] },
    { choice: 1, pins: [104, 106] },
  ];
  const render = (guided: boolean) => renderToStaticMarkup(createElement(Review, {
    answers, guided, reset: unused, edit: unused,
  }));
  const independent = render(false);
  const guided = render(true);
  for (const report of [independent, guided]) {
    expect([...report.matchAll(/data-grade="(\w+)"/gu)].map(m => m[1])).toEqual(["wrong", "missing", "extra", "pass"]);
  }
  expect(independent.match(/查看解析/gu)).toHaveLength(4);
  expect(guided).not.toContain("查看解析");
  const clues = [...independent.matchAll(/class="review-hint">([^<]+)/gu)].map(m => m[1]);
  expect(new Set(clues).size).toBe(3);
  expect(clues.join("")).not.toMatch(/\d/u);
  expect(clues[1]).toContain("对象和时间");
  expect(clues[2]).not.toMatch(/调用|申请/u);
  expect(independent.replace(/<details>[\s\S]*?<\/details>/gu, "")).not.toContain("参考证据");
  expect(guided.match(/参考证据/gu)).toHaveLength(4);
});

test("独立搜索按收起的标题索引，保留原始证据，隐藏引导给出的答案", () => {
  const records = buildPracticum(trace);
  const search = (query: string, guided = false) => findRecords(records, query, true, guided).map(r => r.event.seq);
  for (const query of ["读取失败", "批准写入", "约定已保存"]) {
    expect(search(query)).toEqual([]);
    expect(search(query, true)).not.toHaveLength(0);
  }
  expect(search("主任务 · 记忆更新")).toEqual([101, 104]);
  expect(search("工具结果")).toEqual(trace.events.filter(e => e.type === "tool.finished").map(e => e.seq));
  expect(search("确认结果")).toEqual([71, 78, 88, 103]);
  expect(search("  FILE_NOT_FOUND  ")).toHaveLength(10);
  expect(search("FILE_NOT_FOUND")).toEqual(search("FILE_NOT_FOUND", true));
  expect(search("#043")).toEqual([43]);
  expect(search("read_file")).toContain(37);
  const event = trace.events[36];
  if (event?.type !== "tool.finished") throw new Error("缺少调查工具结果");
  expect(search(event.payload.callId)).toContain(37);
});

test("用文件路径能找到原始调用和返回，搜索不依赖引导给出的标题", () => {
  const rows = buildPracticum(trace);
  const search = (path: string, guided = false) => findRecords(rows, path, true, guided).map(r => r.event.seq);
  const paths = new Set<string>();
  for (const event of trace.events) {
    if (event.type !== "tool.requested") continue;
    const { id, arguments: args } = event.payload.call;
    const path = args.path;
    if (typeof path !== "string" || path === ".") continue;
    paths.add(path);
    const matches = search(path);
    const result = trace.events.find(e => e.type === "tool.finished" && e.payload.callId === id);
    expect(matches).toContain(event.seq);
    expect(matches).toContain(result?.seq);
  }
  expect(paths).toContain("docs/start.md");
  expect(paths).toContain("OVERVIEW.md");
  for (const path of paths) expect(search(path)).toEqual(search(path, true));
  expect(search("  DOCS/start.MD  ")).toContain(37);
  expect(search("overview.md")).toContain(43);
  expect(search("读取失败")).toEqual([]);
});

test("复盘区分可配对的申请和无关引用，收起时只提示取证方法", () => {
  function unused() {}
  const answers = [
    { choice: 1, pins: [36, 37, 42, 43] },
    { choice: 2, pins: [77, 78, 87, 71] },
    { choice: 0, pins: [39, 49, 97] },
    { choice: 1, pins: [105, 106] },
  ];
  const render = (guided: boolean) => renderToStaticMarkup(createElement(Review, {
    answers, guided, reset: unused, edit: unused,
  }));
  const independent = render(false);
  const visible = independent.replace(/<details>[\s\S]*?<\/details>/gu, "");
  expect(visible).toContain("申请");
  expect(visible).not.toMatch(/第 88 步|参考证据/u);
  for (const report of [independent, render(true)]) {
    expect([...report.matchAll(/data-grade="(\w+)"/gu)].map(m => m[1])).toEqual(["pass", "missing", "pass", "pass"]);
    expect(report).toContain("第 87 步");
    expect(report).toContain("第 71 步没有直接回答");
    expect(report).not.toMatch(/第 (36|42|77|87) 步没有直接回答/u);
  }
});
