import type { Assistant, ToolCall } from "./protocol.ts";
import type { Harness } from "../types.ts";
import type { Link, Send } from "./lab.ts";
import { exercise, simulate } from "./lab.ts";

// 所有自检都使用离线回复。练习中的错误只显示定位提示，不打印读者的代码或数据。
export async function checks(bridge: Link, readAll: Harness["readAll"]) {
  const verify = (send: Send, who = "朋友", limit: 1 | 2 = 2) =>
    exercise({ send, model: "offline", who, limit, bridge, readAll });
  const tool = (id: string, path: string): ToolCall => ({
    id, type: "function", function: { name: "read", arguments: JSON.stringify({ path }) },
  });
  const propose = (...tools: ToolCall[]): Send => body => {
    if (body.messages.length > 1) return Promise.resolve({
      choices: [{ finish_reason: "stop", message: { role: "assistant", content: "朋友" } }],
    });
    return Promise.resolve({ choices: [{ finish_reason: "tool_calls", message: {
      role: "assistant", content: "先查阅需求。", tool_calls: tools,
    } }] });
  };
  // 正常运行总会为每个调用生成一份结果。单独构造少一份和多一份的输入，检查两种方向。
  function rejectsMismatch(kind: "missing" | "extra") {
    const first = tool("first", "request.md");
    const second = tool("second", "old.md");
    const assistant: Assistant = {
      role: "assistant", content: null, tool_calls: kind === "extra" ? [first] : [first, second],
    };
    const rows = [{ id: first.id, ok: true, text: "需求" }];
    if (kind === "extra") rows.push({ id: second.id, ok: false, text: "NOT_FOUND" });
    try {
      bridge(assistant, rows);
      return false;
    } catch (error) {
      return error instanceof Error && error.message === "MISSING_RESULT";
    }
  }
  type Check = [hint: string, test: () => boolean | Promise<boolean>];
  const cases: Check[][] = [
    [["先检查自己的 harness.ts 中的 readAll。它应能读取内存样本，并保留原编号。", async () => {
      const result = await verify(simulate, "朋友", 1);
      return result.stop === "limit" && result.read && result.attempts.length === 1 && !result.attempts[0]?.carriesText;
    }]],
    [["模型只提出了调用。在 adapter/bridge.ts 里保留 assistant，再追加 role 为 tool 的同编号回执。不要修改输入。", async () => {
      const result = await verify(simulate);
      return result.stop === "done" && result.attempts[1]?.carriesText === true;
    }]],
    [["正文会变。用当前回执的 ok 和 text 构造 JSON 字符串，不要预填称呼。", async () =>
      (await verify(simulate, "同学")).stop === "done"]],
    [["调用编号由模型决定。保留整条助手消息，按每条结果自己的 id 回填。", async () =>
      (await verify(propose(tool("read_909", "request.md")))).stop === "done"]],
    [["同一批里先失败再成功。每项都需要回执，保留编号和顺序，别改输入。", async () =>
      (await verify(propose(tool("missing", "old.md"), tool("actual", "request.md")))).stop === "done"]],
    [
      ["同一批里先成功再失败。第一项成功后还要继续，不要过滤失败项。", async () =>
        (await verify(propose(tool("actual", "request.md"), tool("missing", "old.md")))).stop === "done"],
      ["检查第三条回执。两次调用即使读取同一份文件，也各有自己的编号。", async () =>
        (await verify(propose(tool("first", "request.md"), tool("missing", "old.md"), tool("again", "request.md")))).stop === "done"],
      ["回执比调用少一条时应抛出 MISSING_RESULT。请保留 bridge.ts 的长度检查。", () => rejectsMismatch("missing")],
      ["回执比调用多一条时应抛出 MISSING_RESULT。请保留 bridge.ts 的长度检查。", () => rejectsMismatch("extra")],
    ],
  ];
  let passed = 0;
  for (const group of cases) {
    for (const [hint, check] of group) {
      if (!await check()) return { passed, total: cases.length, hint };
    }
    passed++;
  }
  return { passed, total: cases.length, hint: "" };
}

export function score({ passed, total, hint }: Awaited<ReturnType<typeof checks>>) {
  return ["进阶离线检查　通过 " + passed + " / " + total + " 项。", hint].filter(Boolean).join("\n");
}
