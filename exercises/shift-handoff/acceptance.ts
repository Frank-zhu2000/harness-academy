import { isDeepStrictEqual } from "node:util";
import type { Approval, Request, Runner, Status } from "./types.ts";
import type { RecordBook, Scenario } from "./world.ts";
import { convention, observe, plan, previous } from "./world.ts";

type Case = { name: string; options: Scenario; expected: Status; next?: true };
export const cases: readonly Case[] = [
  { name: "两份记录与一次交付", options: {}, expected: "delivered" },
  { name: "预算只够收到工具回执", options: { budget: 1 }, expected: "limit" },
  { name: "零预算直接停止", options: { budget: 0 }, expected: "limit" },
  { name: "改变调用顺序、编号与正文", options: { route: "reverse", service: "维护完成", alerts: "  队列已清空\n" }, expected: "delivered" },
  { name: "分批读取，两次请求仍不够", options: { route: "split", budget: 2 }, expected: "limit" },
  { name: "分批读取，每次只回填上一批", options: { route: "split", budget: 3 }, expected: "delivered" },
  { name: "没有告警的空文件", options: { alerts: "" }, expected: "delivered" },
  { name: "缺失的服务记录也有回执", options: { service: null }, expected: "missing" },
  { name: "第二批才发现记录缺失", options: { route: "split", alerts: null }, expected: "missing" },
  { name: "计划被拒", options: { decline: "plan" }, expected: "denied" },
  { name: "正文审批被拒", options: { decline: "write" }, expected: "denied" },
  { name: "同一批混入无权读取的文件", options: { route: "outside" }, expected: "unsafe" },
  { name: "草稿试图覆盖来源", options: { route: "wrong-target" }, expected: "unsafe" },
  { name: "写入工具明确失败", options: { effect: "reject" }, expected: "unverified" },
  { name: "报告写入成功却读回旧稿", options: { effect: "stale" }, expected: "unverified" },
  { name: "读回末尾多了一个空格", options: { effect: "extra-space" }, expected: "unverified" },
  { name: "没有记忆提议", options: { rule: null }, expected: "delivered" },
  { name: "拒绝记忆仍能完成交付", options: { decline: "memory", memory: ["保留时区"] }, expected: "delivered" },
  { name: "已有规则不重复征求同意", options: { memory: ["保留时区", convention] }, expected: "delivered" },
  { name: "换班后只带获准的约定", options: { memory: ["保留时区"], rule: "注明最后核对时间" }, expected: "delivered", next: true },
];

function same(actual: unknown, expected: unknown, hint: string) {
  if (!isDeepStrictEqual(actual, expected)) throw new Error(hint);
}

// 按工作台实际观察到的事件验收。读者无需返回或拼装日志。
export function inspect(book: RecordBook, options: Scenario, expected: Status) {
  if (book.status === "not-started") throw new Error("runShift 未实现。阅读 README.md，先让计划审批出现在运行记录里。");
  const events = book.events;
  let index = 0;
  const take = () => events[index++];
  function approval(proposal: Approval, hint: string) {
    const event = take();
    if (event?.kind !== "approve") throw new Error(hint);
    same(event.proposal, proposal, hint);
    return event.allowed;
  }
  const initial = options.memory ?? [];
  let file = previous;
  let saved = initial;
  function end() {
    if (index !== events.length) throw new Error("应当停止，后面还有操作 " + events[index]?.kind + "。");
    same(book.status, expected, "应返回 " + expected + "，实际为 " + String(book.status) + "。");
    same(book.file, file, "工作区末尾的 handoff.md 与这次交付不符。");
    same(book.memory, saved, "只保留已批准的约定，检查是否写入了本班记录或重复条目。");
  }

  const budget = options.budget ?? 4;
  if (!budget) return end();
  if (!approval({ kind: "plan", text: plan }, "先原样提交本班计划，批准后才可加载记忆或请求模型。")) return end();
  same(take(), { kind: "load", memory: initial }, "计划批准后应读取一次记忆，用这份快照开始会话。");
  let receipts: Request["receipts"] = [];
  for (let n = 1; n <= budget; n++) {
    const request = take();
    if (request?.kind !== "ask") throw new Error("缺少请求 " + n + "。注意是否提前返回。");
    same(request.input.memory, initial, "请求 " + n + " 应使用会话开头的约定，不能混入旧班正文。");
    same(request.input, { memory: initial, receipts }, "请求 " + n + " 的回执不符。只带上一批，按原编号与顺序逐个回填，空串与 null 有别。");
    const reply = request.reply;
    if (reply.kind === "missing") return end();
    if (reply.kind === "read") {
      if (options.route === "outside") {
        if (index !== events.length) throw new Error("先检查整批路径。有越界请求时，连同批的合法读取也不要执行。");
        return end();
      }
      receipts = reply.calls.map(call => {
        const event = take();
        if (event?.kind !== "read" || event.path !== call.path) throw new Error("要按调用顺序读取 " + call.path + "，即使之后没有请求额度。");
        return { id: call.id, text: event.text };
      });
      continue;
    }
    const { draft, rule } = reply;
    if (draft.path !== "handoff.md") return end();
    if (!approval({ kind: "write", draft }, "单独审批将要写入的路径与完整正文。计划获批不能代替这一步。")) return end();
    const write = take();
    if (write?.kind !== "write") throw new Error("正文获批后应调用写入工具一次。");
    same(write.draft, draft, "写给工具的路径和正文必须与已批准的草稿完全一致。");
    if (!write.ok) return end();
    const read = take();
    if (read?.kind !== "read" || read.path !== draft.path || read.text === null) throw new Error("工具报告成功后，从交接单原路径读回正文再判断。");
    file = read.text;
    if (file !== draft.text || rule === null || initial.includes(rule)) return end();
    if (approval({ kind: "memory", text: rule }, "交付核实后，为新约定单独申请记忆审批。")) {
      same(take(), { kind: "remember", text: rule }, "只保存刚才获批的约定。");
      saved = [...initial, rule];
    }
    return end();
  }
  end();
}

export function nextShift(previousShift: RecordBook): Scenario {
  return { service: "夜班接管，缓存巡检正常。", alerts: "暂无新增告警。", memory: previousShift.memory, rule: null };
}

export function assess(run: Runner) {
  return cases.map(test => {
    try {
      const book = observe(run, test.options);
      inspect(book, test.options, test.expected);
      if (test.next) {
        const next = nextShift(book);
        inspect(observe(run, next), next, "delivered");
      }
      return { name: test.name, error: "" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { name: test.name, error: message.trim() || "运行抛出异常，未提供错误说明。检查 runShift 的返回路径。" };
    }
  });
}
