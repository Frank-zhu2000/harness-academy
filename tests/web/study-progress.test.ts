// @vitest-environment happy-dom

import { afterEach, expect, it, vi } from "vitest";
import {
  clearProgress,
  parseProgress,
  progressKey,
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
  expect(clearProgress()).toBe(false);
  expect(readProgress()).toBe(original);
});
