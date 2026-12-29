type Fault = "timeout" | "duplicate" | "approval" | "write" | "context" | "memory";
interface Question {
  id: Fault;
  label: string;
  key: string;
  probe: string;
  method: string;
  title: string;
  setup: string;
  choices: { text: string; right: boolean; why: string }[];
  broken: string;
  fixed: string;
  lesson: string;
  href: string;
}

export const faults: readonly Question[] = [
  {
    id: "timeout", label: "工具超时", key: "lost-ack", probe: "lost-write", method: "timeout",
    title: "写入超时，还要再写一次吗？",
    setup: "17:30，你批准了交接单。工具没能按时返回回执，下一班正在等。执行器应该先做什么？",
    choices: [
      { text: "用同一个编号再写一次", right: false, why: "相同编号未必能防止重复执行。第一次可能已经写入，重试会让工具执行两次。" },
      { text: "读回目标文件，逐字核对获批稿", right: true, why: "回执迟到时，写入结果仍然未知。先核对目标正文，一致才能确认当前交付，不一致就保留未核验状态。" },
      { text: "直接报告写入失败", right: false, why: "超时只说明没有及时收到回执。文件可能已经更新，先读回才能判断交付状态。" },
    ],
    broken: "文件内容正确，写入却发生了两次。看第 2 次写入尝试。",
    fixed: "超时后只读回一次。正文与获批稿一致，可以确认当前内容，无法据此断定远端恰好执行了一次。",
    lesson: "第三课 · 写入与核验", href: "/learn/permissions-planning/#read-2",
  },
  {
    id: "duplicate", label: "重复调用", key: "moved", probe: "repeat", method: "duplicate",
    title: "编号相同，能复用上次的结果吗？",
    setup: "交接单已核验。编号 w7 再次送达，这次目标从 handoff.md 改成了 other.md。该怎么处理？",
    choices: [
      { text: "编号一致，沿用上次的成功结果", right: false, why: "上次只核验过 handoff.md，沿用成功会让人误以为另一个文件也已交付。" },
      { text: "沿用原批准，把正文写到新目标", right: false, why: "上次批准只覆盖原目标。重放会在另一个位置多写一份交接单。" },
      { text: "报告冲突，保留原交接单", right: true, why: "编号、路径和正文都相同才可复用。这里路径已变，终止重放能保护原结果。" },
    ],
    broken: "原文件看起来完全正常，工作区里却多了一份未经批准的 other.md。",
    fixed: "发现编号相同、路径不同，报告 conflict。第一次的交接单保留，第二次写入没有发生。",
    lesson: "第二课 · 工具与事件", href: "/learn/tools-events/",
  },
  {
    id: "approval", label: "审批失效", key: "wrong-text", probe: "denied", method: "permit",
    title: "审批写着同意，新稿也能写吗？",
    setup: "审批人看到的是「旧稿 · 等待恢复」。同一路径、同一编号的待写入正文却是「搜索恢复，队列仍需复查。」",
    choices: [
      { text: "在写入前停下，要求重新确认正文", right: true, why: "同意只对当时看到的指令有效。正文不同就不能用这份凭据执行写入。" },
      { text: "编号和路径都对，直接写", right: false, why: "核对还少了正文。拿旧稿的审批写新稿，会让人批准的内容和实际操作脱节。" },
      { text: "先写新稿，发现差异再撤销", right: false, why: "未经批准的写入已经发生，读回和撤销都无法补足事前授权。" },
    ],
    broken: "待写入正文与审批凭据不同，工具仍然执行了写入。",
    fixed: "执行器在核对凭据时停止，写入尝试为零，交接单仍是旧稿。",
    lesson: "第三课 · 审批边界", href: "/learn/permissions-planning/#read-2",
  },
  {
    id: "write", label: "写入核验", key: "stale", probe: "trailing-space", method: "verify",
    title: "工具说写好了，为什么还是旧稿？",
    setup: "工具报告 ok。你从相同路径读回「旧稿 · 等待恢复」，它和刚获批的新稿不同。该记录什么结果？",
    choices: [
      { text: "工具已返回成功，可以交付", right: false, why: "工具只报告了执行结果，读回证据显示目标内容仍然不对。" },
      { text: "标记未核验，暂停交班", right: true, why: "不能确认目标文件符合获批内容，就保留 unverified，让下一步有据可查。" },
      { text: "将工具回报改成明确失败", right: false, why: "应保留原始 ok 和读回差异。明确失败与核验未通过属于不同事实。" },
    ],
    broken: "工具报告 ok，程序立刻判为 delivered，忽略了读回的旧稿。",
    fixed: "同样的工具回执和文件，执行器逐字核对后标记 unverified，避免错误交付。",
    lesson: "第三课 · 核对写入结果", href: "/learn/permissions-planning/#replay",
  },
  {
    id: "context", label: "上下文截断", key: "odd", probe: "tiny", method: "trim",
    title: "只剩三个位置，留下哪几条消息？",
    setup: "历史依次是调用 s1、回执 s1、调用 a2、回执 a2。按条数裁剪时，要尽量保留最近的完整对话。",
    choices: [
      { text: "最后三条，填满预算", right: false, why: "第一条会变成没有对应调用的 s1 回执。查看请求开头就能发现这条孤立消息。" },
      { text: "只留最早的 s1 调用和回执", right: false, why: "它们能配对，但会丢掉最新的 a2 和队列告警。" },
      { text: "保留 a2 调用及其回执，空出一个位置", right: true, why: "先选最近的一对，再看剩余额度。一个位置容不下另一对，保留两条即可。" },
    ],
    broken: "模型请求中 s1 的回执排在最前面，对应的调用已丢失。固定草稿掩盖了输入错误。",
    fixed: "请求只保留 a2 的调用和回执。检查这两条的编号与先后顺序。",
    lesson: "第四课 · 上下文工程", href: "/learn/context-engineering/",
  },
  {
    id: "memory", label: "记忆污染", key: "mixed", probe: "switch", method: "load",
    title: "下一班模型到底收到了哪些约定？",
    setup: "搜索项目有两条获批的人工约定，候选里还混着工具建议、未批准的便签和结算项目的记录。如何确认传入的内容？",
    choices: [
      { text: "逐条核对候选来源和本次请求的 memory", right: true, why: "先筛选当前项目、人工来源和明确批准，再看本次请求中是否只留下「接班人签名」和「标注时间」。" },
      { text: "上一班保存成功，就说明已经带入", right: false, why: "保存只能证明当时写下了约定。新会话还需加载它，并把它放入模型请求。" },
      { text: "只查看候选的 approved 标志", right: false, why: "工具建议和其他项目的约定也可能带有批准标志。需要同时核对来源和项目。" },
    ],
    broken: "模型请求还带入了工具建议「附上运行日志」和未批准的「取消签名」。",
    fixed: "模型请求仅留下两条获批的搜索项目人工约定，原始顺序不变。",
    lesson: "第六课 · 保存与加载", href: "/learn/subagents-memory/#memory",
  },
];
