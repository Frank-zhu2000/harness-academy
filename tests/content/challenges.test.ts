import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { challenges } from "../../apps/web/lib/challenges.js";
import { loadCurriculum } from "../../apps/web/lib/content.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";
import { parseTrace } from "@harness/contracts";

test("三题按连做版顺序开发，验收命令和检查项与分题一致", () => {
  expect(challenges.map(s => [s.id, s.target, s.checks, s.commands, s.probe])).toEqual([
    [1, "readAll", 7, ["node 01/demo.ts", "node 01/check.ts"], "node 01/demo.ts once"],
    [2, "deliver", 8, ["node 02/demo.ts deny", "node 02/check.ts"], "node 02/demo.ts deny"],
    [3, "startSession", 8, ["node 03/demo.ts save", "node 03/check.ts"], "node 03/demo.ts blocked"],
  ]);
});

test("每道题只有一个符合观察结果的判断，各选项独立解释", () => {
  expect(challenges.map(s => s.options.filter(o => o.correct).map(o => o.label))).toEqual([
    ["执行器拿到了回执，模型没有第二次请求。"],
    ["计划获批，写入被拒，文件保持原样。"],
    ["准备阶段停止，模型没有收到这份请求。"],
  ]);
  for (const challenge of challenges) {
    expect(new Set(challenge.options.map(o => o.label)).size).toBe(3);
    expect(new Set(challenge.options.map(o => o.reason)).size).toBe(3);
  }
});

test("课文锚点可定位，回放确实是请求、拒绝和新会话加载三种证据", async () => {
  const { lessons } = await loadCurriculum();
  const urls = lessons.flatMap(lesson => [...inspectMarkdown(readFileSync(lesson.articlePath, "utf8")).ids]
    .map(id => "/learn/" + lesson.slug + "/#" + id));
  for (const { id, href, traceId, step } of challenges) {
    expect(urls).toContain(href);
    expect(lessons.flatMap(l => l.traceIds)).toContain(traceId);
    const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/" + traceId + ".json", "utf8")));
    const event = trace.events.find(item => item.seq === step);
    if (id === 2) {
      expect(event).toMatchObject({ type: "tool.finished", payload: { callId: "write-hello", isError: true, denied: true } });
      continue;
    }
    if (event?.type !== "model.requested") throw new Error("回放中未找到目标请求");
    const messages = trace.snapshots.find(snapshot => snapshot.id === event.payload.snapshotId)?.messages;
    expect(messages).toContainEqual(expect.objectContaining(id === 1
      ? { source: "tool", toolCallId: "read-request" }
      : { source: "memory", content: "文档链接使用工作区相对路径，修改后先运行本地链接检查。" }));
  }
});
