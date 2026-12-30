import type { Analysis, Jump, Request } from "./types.ts";

export const analysis: Analysis = {
  coveredMs(windows) {
    let total = 0;
    let right = 0;
    for (const row of [...windows].sort((a, b) => a.startMs - b.startMs)) {
      const uncovered = Math.max(right, row.startMs);
      if (row.endMs > uncovered) total += row.endMs - uncovered;
      right = Math.max(right, row.endMs);
    }
    return total;
  },
  repeats(tools) {
    const previous = new Map<string, number>();
    const pairs: [number, number][] = [];
    for (const row of tools) {
      const key = JSON.stringify([row.agent, row.name, row.argumentGroup]);
      const step = previous.get(key);
      if (step !== undefined) pairs.push([step, row.step]);
      previous.set(key, row.step);
    }
    return pairs;
  },
  largestJump(requests) {
    const previous = new Map<string, Request>();
    let best: Jump | null = null;
    for (const row of requests) {
      const key = JSON.stringify([row.agent, row.purpose]);
      const last = previous.get(key);
      // 未知值也要占据前一个位置，不能跨过缺口找更早的数值。
      previous.set(key, row);
      if (!last || last.inputTokens === null || row.inputTokens === null) continue;
      const tokens = row.inputTokens - last.inputTokens;
      if (tokens > (best?.tokens ?? 0)) best = { from: last.step, to: row.step, tokens };
    }
    return best;
  },
};
