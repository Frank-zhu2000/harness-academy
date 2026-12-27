// @vitest-environment happy-dom

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { StudyProgress } from "../../apps/web/components/StudyProgress.js";
import {
  challengeKey,
  challengeKeys,
  clearChallengeProgress,
  clearProgress,
  clearProjectProgress,
  parseProgress,
  progressKey,
  projectStepKey,
  readProgress,
  rememberReading,
  rememberReplay,
  setCompleted,
  subscribeProgress,
} from "../../apps/web/lib/study-progress.js";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem(progressKey);
});

it("只保留小节、全局步骤和去重的完成课目，不保留消息与任意 URL", () => {
  expect(rememberReading("tools-events", "source")).toBe(true);
  expect(rememberReplay("repo-review-live", 103)).toBe(true);
  expect(setCompleted("tools-events", true)).toBe(true);
  setCompleted("tools-events", true);
  setCompleted("minimal-loop", true);
  setCompleted("minimal-loop", false);
  expect(JSON.parse(localStorage.getItem(progressKey) ?? "{}")).toEqual({
    reading: { slug: "tools-events", section: "source" },
    replay: { traceId: "repo-review-live", step: 103 },
    completed: ["tools-events"],
  });
});

it("毕业项目逐步记录，撤销单步保留其他步骤且只存标识", () => {
  for (const step of [1, 2, 3, 4, 5, 6]) expect(setCompleted(projectStepKey(step), true)).toBe(true);
  expect(parseProgress(readProgress()).completed).toContain("first-harness-step-3");
  expect(setCompleted(projectStepKey(3), false)).toBe(true);
  expect(JSON.parse(readProgress() ?? "{}")).toEqual({
    reading: null,
    replay: null,
    completed: [
      "first-harness-step-1",
      "first-harness-step-2",
      "first-harness-step-4",
      "first-harness-step-5",
      "first-harness-step-6",
    ],
  });
});

it("越界和非整数步骤不能生成毕业项目标记", () => {
  for (const step of [0, 7, 2.5, NaN]) expect(() => projectStepKey(step)).toThrow(RangeError);
});

it("一次清空毕业项目六步并通知订阅者，保留阅读、回放、课程、实战和其他标记", () => {
  rememberReading("tools-events", "source");
  rememberReplay("repo-review-live", 103);
  const other = ["minimal-loop", "repo-review-practicum", "first-harness-step-7"];
  for (const marker of other) setCompleted(marker, true);
  for (const step of [1, 2, 3, 4, 5, 6]) setCompleted("first-harness-step-" + step, true);
  const updates: string[][] = [];
  const stop = subscribeProgress(() => updates.push(parseProgress(readProgress()).completed));
  try {
    expect(clearProjectProgress()).toBe(true);
    expect(updates).toEqual([other]);
    expect(parseProgress(readProgress())).toEqual({
      reading: { slug: "tools-events", section: "source" },
      replay: { traceId: "repo-review-live", step: 103 },
      completed: other,
    });
  } finally {
    stop();
  }
});

it("开发挑战只保存三个有效题号，重复标记和撤销不影响别题", () => {
  expect(challengeKeys).toEqual(["first-harness-challenge-1", "first-harness-challenge-2", "first-harness-challenge-3"]);
  for (const id of [0, 4, 1.5, NaN]) expect(() => challengeKey(id)).toThrow(RangeError);
  for (const id of [1, 2, 3, 3]) expect(setCompleted(challengeKey(id), true)).toBe(true);
  expect(parseProgress(readProgress()).completed).toEqual(challengeKeys);
  expect(setCompleted(challengeKey(2), false)).toBe(true);
  expect(parseProgress(readProgress()).completed).toEqual([challengeKey(1), challengeKey(3)]);
});

it("分别清空挑战与毕业项目，保留课程、实战、阅读、回放和未知标记", () => {
  rememberReading("tools-events", "source");
  rememberReplay("lesson-01-scripted", 6);
  const kept = ["minimal-loop", "repo-review-practicum", "first-harness-challenge-4"];
  for (const key of [...kept, projectStepKey(1), ...challengeKeys]) setCompleted(key, true);
  const changed = vi.fn();
  const stop = subscribeProgress(changed);
  try {
    expect(clearProjectProgress()).toBe(true);
    expect(parseProgress(readProgress()).completed).toEqual([...kept, ...challengeKeys]);
    setCompleted(projectStepKey(6), true);
    changed.mockClear();
    expect(clearChallengeProgress()).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(parseProgress(readProgress())).toEqual({
      reading: { slug: "tools-events", section: "source" },
      replay: { traceId: "lesson-01-scripted", step: 6 },
      completed: [...kept, projectStepKey(6)],
    });
  } finally {
    stop();
  }
});

it("只有挑战标记时首页显示独立计数，清空确认关联所有受影响的项目标记", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  setCompleted("first-harness-challenge-2", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const lessons = [{ slug: "minimal-loop", title: "最小循环" }];
  async function update(action: () => void) {
    await act(async () => { action(); await Promise.resolve(); });
  }
  function button(label: string) {
    const found = [...container.querySelectorAll("button")].find(item => item.textContent === label);
    if (!found) throw new Error("未找到按钮 " + label);
    return found;
  }
  try {
    await update(() => root.render(createElement(StudyProgress, { lessons, recordings: [] })));
    expect(container.textContent).toContain("开发挑战自记 1 / 3 题");
    expect(container.textContent).toContain("已完成 0 / 1 课");
    await update(() => button("清空进度").click());
    expect(button("确认清空").getAttribute("aria-describedby")).toBe("challenge-count");
    expect(container.querySelector("#challenge-count")?.textContent).toContain("也会清空开发挑战标记");
    await update(() => button("取消").click());
    await update(() => { setCompleted(projectStepKey(3), true); });
    expect(container.textContent).toContain("毕业项目自记 1 / 6 步");
    expect(container.textContent).toContain("开发挑战自记 1 / 3 题");
    await update(() => button("清空进度").click());
    expect(button("确认清空").getAttribute("aria-describedby")).toBe("project-count challenge-count");
    await update(() => button("确认清空").click());
    expect(readProgress()).toBeNull();
    expect(container.textContent).toBe("");
  } finally {
    await update(() => root.unmount());
  }
});

it("无记录、过长、损坏和旧格式数据安全回退", () => {
  const empty = { reading: null, replay: null, completed: [] };
  for (const value of [null, undefined, "", "{", "null", "7", "[]", " ".repeat(5000) + "{}"]) {
    expect(parseProgress(value)).toEqual(empty);
  }
  for (const step of [-1, 0, 1.5, "7", Number.MAX_SAFE_INTEGER + 1]) {
    expect(
      parseProgress(
        JSON.stringify({
          reading: { slug: "minimal-loop", section: "../other" },
          replay: { traceId: "lesson-01-scripted", step },
          completed: [null, "https://example.org", "tools-events", "tools-events", 7],
        }),
      ),
    ).toEqual({ ...empty, completed: ["tools-events"] });
  }
  expect(parseProgress(JSON.stringify({ replay: { traceId: "//other", step: 4 } }))).toEqual(empty);
});

it("两个页面交替更新时合并其余字段，清空仅影响课程进度", () => {
  const changed = vi.fn();
  const stop = subscribeProgress(changed);
  try {
    localStorage.setItem("other-app", "untouched");
    localStorage.setItem(progressKey, JSON.stringify({ completed: ["minimal-loop"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: progressKey }));
    expect(changed).toHaveBeenCalledTimes(1);
    rememberReading("tools-events", "practice");
    expect(parseProgress(readProgress()).completed).toEqual(["minimal-loop"]);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(clearProgress()).toBe(true);
    expect(readProgress()).toBeNull();
    expect(localStorage.getItem("other-app")).toBe("untouched");
  } finally {
    stop();
    localStorage.removeItem("other-app");
  }
  changed.mockClear();
  window.dispatchEvent(new Event("pageshow"));
  expect(changed).not.toHaveBeenCalled();
});

it("写入超额或删除失败不报告成功，也不破坏已有记录", () => {
  rememberReplay("lesson-01-scripted", 6);
  setCompleted("first-harness-step-1", true);
  setCompleted("first-harness-challenge-1", true);
  const original = readProgress();
  const fail = () => {
    throw new DOMException("quota", "QuotaExceededError");
  };
  const storage = window.localStorage;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.getItem(key),
    setItem: fail,
    removeItem: fail,
    clear: fail,
    key: () => progressKey,
    length: 1,
  } satisfies Storage);
  expect(setCompleted("minimal-loop", true)).toBe(false);
  expect(clearProjectProgress()).toBe(false);
  expect(clearChallengeProgress()).toBe(false);
  expect(clearProgress()).toBe(false);
  expect(readProgress()).toBe(original);
});
