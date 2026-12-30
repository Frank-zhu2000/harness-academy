import type { Analysis, Jump } from "./types.ts";

// 这是待修正的统计器。每次只改一个函数，运行 node observe.ts check 复核。
export const analysis: Analysis = {
  coveredMs(windows) {
    // 任务一：并行和嵌套的时间段应该怎样计数？
    return windows.reduce((total, row) => total + row.endMs - row.startMs, 0);
  },
  repeats(tools) {
    // 任务二：只看工具名会把哪些不同的操作合并？
    const previous = new Map<string, number>();
    const pairs: [number, number][] = [];
    for (const row of tools) {
      const key = row.name;
      const step = previous.get(key);
      if (step !== undefined) pairs.push([step, row.step]);
      previous.set(key, row.step);
    }
    return pairs;
  },
  largestJump(requests) {
    // 任务三：不同执行者可能交错出现。没有上报的输入量能按零计算吗？
    let best: Jump | null = null;
    let last = requests[0];
    for (const row of requests) {
      if (last) {
        const tokens = (row.inputTokens ?? 0) - (last.inputTokens ?? 0);
        if (tokens > (best?.tokens ?? 0)) best = { from: last.step, to: row.step, tokens };
      }
      last = row;
    }
    return best;
  },
};
