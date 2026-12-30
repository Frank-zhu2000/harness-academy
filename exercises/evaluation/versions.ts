import { policy as initial } from "../fault-lab/policy.ts";
import { policy as reference } from "../fault-lab/reference.ts";
import type { Policy } from "../fault-lab/types.ts";

// 基线修完除超时外的五组，模拟已经在用的旧版本。
export const baseline: Policy = { ...reference, timeout: () => initial.timeout() };

// 候选修好超时，但把有正文约束的审批降级为只绑定编号与路径。
export const candidate: Policy = {
  ...reference,
  permit({ decision, order }, incoming) {
    return decision === "yes" && order.id === incoming.id && order.path === incoming.path;
  },
};

export const fixed = reference;
