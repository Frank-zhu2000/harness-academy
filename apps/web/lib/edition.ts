export const two = (n: number) => String(n).padStart(2, "0");
export const lessonSections: Array<[string, string]> = [
  ["goals", "本课目标"],
  ["changes", "新增机制"],
  ["loop", "最小机制"],
  ["source", "固定版本源码"],
  ["context", "逐步回放"],
  ["practice", "本地复现"],
  ["limits", "失败与边界"],
  ["exercise", "动手练习"],
  ["answers", "答案要点"],
];
export const lectureNames = ["第一课", "第二课", "第三课", "第四课", "第五课", "第六课"];
export const learnerLabels = [
  {
    lead: "为什么显示「完成」，却没有生成文件？",
    action: "八步回放",
    left: "模型",
    right: "工具",
    alt: "墨绿流线表示模型提出工具调用，黄铜色表示结果回填。",
  },
  {
    lead: "两条结果里都有 request.md，如何配对？",
    action: "配对工具结果",
    left: "列出目录",
    right: "读取文件",
    alt: "两束流线交织，分别对应目录请求与文件请求。",
  },
  {
    lead: "同一份计划获批后，还能拒绝写入吗？",
    action: "对照两次审批",
    left: "计划确认",
    right: "写入确认",
    alt: "两次确认相互独立，写入申请可以获准或被拒绝。",
  },
  {
    lead: "怎样缩短下一次请求，同时保留原始记录？",
    action: "比较三份快照",
    left: "保留历史",
    right: "压缩请求",
    alt: "多束流线汇合，示意从完整历史中选取较短的请求内容。",
  },
  {
    lead: "后置钩子返回允许，文件就改写了吗？",
    action: "追踪一次拦截",
    left: "载入技能",
    right: "钩子拦截",
    alt: "技能正文进入请求，后续写入在钩子检查处停止。",
  },
  {
    lead: "两份调查怎样汇合，约定又何时生效？",
    action: "检查两条任务线",
    left: "分头调查",
    right: "汇总证据",
    alt: "两条独立流线带着各自的证据返回主任务。",
  },
];
export function chapterLabels(order: number) {
  const item = learnerLabels[order - 1];
  if (!item) throw new Error("没有对应课程的图解");
  return item;
}
export function replayUrl(id: string, step?: number) {
  return "/playground/" + id + "/" + (step ? "?step=" + step : "");
}
