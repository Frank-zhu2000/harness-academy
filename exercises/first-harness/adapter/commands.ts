import type { Harness } from "../types.ts";
import type { Link, Send } from "./lab.ts";
import { exercise, simulate } from "./lab.ts";
import { checks, score } from "./checks.ts";

const hints = new Map([
  ["MISSING_RESULT", "工具已读到正文。下一次请求缺少完整的同编号回执，已在发送前停止。请检查 adapter/bridge.ts。"],
  ["BAD_READ", "请检查 harness.ts 的 readAll 能否返回同编号的真实正文。"],
  ["NO_CALL", "模型直接作答。没有工具调用，就没有读取证据。"],
  ["NO_READ", "没有成功读取 request.md，不再发送请求。请核对工具名与参数。"],
  ["CALL_AGAIN", "模型仍在请求工具。已用完两次机会，不再执行。"],
  ["ANSWER_MISMATCH", "请求已带正文，但回答与需求中的两个字不完全一致。"],
  ["REFUSED", "模型或服务拒绝了请求，保留失败结果。"],
  ["TRUNCATED", "输出被截断，请核对该模型的输出预算。"],
  ["TIMEOUT", "等待超过 30 秒。服务可能已处理请求，请先核对用量。"],
  ["RATE_LIMIT", "服务限流。请检查额度和调用频率。"],
  ["AUTH", "请在本机核对服务地址、权限和密钥。"],
  ["HTTP", "服务未成功响应，请确认模型和接口支持这组参数。"],
  ["NETWORK", "网络请求未完成。请核对 HTTPS 地址与连接。"],
  ["INVALID_RESPONSE", "无法确认结果。请核对模型是否支持本练习的工具调用格式。"],
]);

export function format(result: Awaited<ReturnType<typeof exercise>>, who: string, live: boolean) {
  const lines = [live ? "真实模型 · 最多两次请求，零重试" : "离线演示 · 脚本回复，不访问网络"];
  for (const [index, step] of result.attempts.entries()) {
    lines.push(["请求 " + (index + 1), step.carriesText ? "带有需求正文" : "没有需求正文",
      step.responded ? "取得 JSON 响应" : "未取得 JSON 响应"].join("　"));
    if (live) lines.push("服务报告的 token　输入 " + (step.inputTokens ?? "未知") + "　输出 " + (step.outputTokens ?? "未知"));
    if (index === 0 && result.read) lines.push("工具 read　已从内存的 request.md 读到正文");
  }
  lines.push("停止原因　" + result.stop);
  if (result.stop === "done") lines.push("回答符合需求　" + who);
  else if (result.stop === "limit") lines.push("只允许一次请求。执行器读到了正文，模型还没收到回执。");
  else lines.push(hints.get(result.stop) ?? "已停止，不自动重试。");
  return lines.join("\n");
}

type Connect = () => { model: string; send: Send };
export async function run(args: string[], bridge: Link, readAll: Harness["readAll"], connect: Connect) {
  const live = args.length === 2 && args[0] === "live" && args[1] === "--confirm";
  if (!live && (args.length > 1 || (args.length === 1 && args[0] !== "once" && args[0] !== "change"))) {
    return { exit: 2, text: "离线用法　node adapter/demo.ts [once|change]。真实调用可能收费，请先读 adapter/README.md。" };
  }
  let client: ReturnType<Connect> = { model: "offline", send: simulate };
  if (live) {
    const report = await checks(bridge, readAll);
    if (report.hint) return { exit: 1, text: score(report) + "\n未发起真实请求。" };
    try { client = connect(); } catch {
      return { exit: 2, text: "CONFIG　请先在本机核对模型、HTTPS 基址与密钥。未发起请求。" };
    }
  }
  const who = args[0] === "change" ? "同学" : "朋友";
  const limit = args[0] === "once" ? 1 : 2;
  const evidence: string[] = [];
  const inspect: Send = body => {
    const receipt = body.messages[2];
    if (receipt) evidence.push("第二次请求中的工具消息", JSON.stringify(receipt, null, 2));
    return simulate(body);
  };
  const result = await exercise({ send: live ? client.send : inspect, model: client.model, readAll, bridge, who, limit });
  const ok = result.stop === (limit === 1 ? "limit" : "done");
  return { exit: ok ? 0 : 1, text: [format(result, who, live), ...evidence].join("\n") };
}
