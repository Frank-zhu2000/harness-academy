import type { ProjectStep } from "./first-harness.js";

export interface Challenge extends ProjectStep {
  probe: string;
  prompt: string;
  options: readonly { label: string; correct: boolean; reason: string }[];
  traceId: string;
  step: number;
  replay: string;
  contrast: string;
}

// 命令从连做包根目录执行。课程回放只用来对照同一机制，各有自己的调用编号。
export const challenges: readonly Challenge[] = [
  {
    id: 1,
    title: "文件查询",
    target: "readAll",
    checks: 7,
    question: "空文件和缺失的文件，怎么分清？",
    goal: "清单已放好，正文为空。签收单还没来。给助手加一个 exists 工具，只查名字，不读正文。",
    commands: ["node 01/demo.ts", "node 01/check.ts"],
    expected: "先找调用 q7。起始版返回 UNKNOWN_TOOL，检查停在 0 / 7。修好后，q7 返回字符串 true，q2 返回字符串 false，两次查询都成功。",
    tasks: [
      "只接受非空、非纯空白的字符串。查询时保留原名的空格和大小写，参数无效就返回 INVALID_INPUT。",
      "每次调用都按原编号和顺序返回一条回执。即使名字重复或上一项出错，也继续处理。保留原有 list 和 read 的行为。",
    ],
    clue: "先看看哪一行提前把 exists 归进了未知工具。检查名字时，能否完全避开文件正文？",
    logic: "在有效参数分支中用 files.has(input) 查原名，把布尔值转成字符串。ok 记录查询是否成功，text 才是文件是否存在的答案。",
    probe: "node 01/demo.ts once",
    prompt: "只允许一次请求。终端已经打印出 q7 回执，谁看到了它？",
    options: [
      { label: "模型在第一次请求中读到了回执。", correct: false, reason: "第一次请求发出时，工具还没有执行。看「请求 1 携带的回执」，列表为空。" },
      { label: "执行器拿到了回执，模型没有第二次请求。", correct: true, reason: "工具执行完，请求额度已经用完。去掉 once 再运行，在「请求 2 携带的回执」里找 q7，就能看到回执何时进入模型输入。" },
      { label: "没有第二次请求，说明工具没有运行。", correct: false, reason: "请求次数限制的是模型调用。终端里的 q7 回执说明工具已经运行，停在 limit 只说明没有下一次请求。" },
    ],
    lesson: "第一课 · 结果回填",
    href: "/learn/minimal-loop/#result-code",
    traceId: "lesson-01-scripted",
    step: 6,
    replay: "请求带上正文",
    contrast: "课程用读文件做对照。退回第 5 步看工具返回，再到第 6 步找带有相同调用编号的消息。",
  },
  {
    id: 2,
    title: "写入审批",
    target: "deliver",
    checks: 8,
    question: "计划通过了，为什么文件仍是旧稿？",
    goal: "助手报告已经更新 hello.ts，同事打开却看到原文。追踪两次审批，把送审稿和实际读回的内容逐字核对。",
    commands: ["node 02/demo.ts deny", "node 02/check.ts"],
    expected: "起始版只申请了计划审批，就报告成功，检查停在 0 / 8。修好拒绝分支后，应该有两次送审、零次写入，请求 2 收到 DENIED。",
    tasks: [
      "所有回执都用入口时的编号。路径不是 hello.ts 就返回 BLOCKED，不送审。先申请计划，再用原编号、路径和正文申请写入。任何一次拒绝都立即返回 DENIED。",
      "每次获批都检查原稿是否变化。换稿就返回 STALE_DRAFT，保留现场。两次通过才写一次，再读回同一路径，读回缺失或正文不符就返回 MISMATCH。成功时返回读回的正文。",
    ],
    clue: "把两行送审记录和本次写入次数并排看。计划允许做这件事，哪次审批才指向这一份正文？",
    logic: "先判断拒绝，再比较 draft 当前的三个字段与入口值。试试 swap 和 mismatch，前者应在写入前停下，后者写过一次。不要重试或回滚。",
    probe: "node 02/demo.ts deny",
    prompt: "两次送审，第二次返回拒绝。结合「本次写入」一行，能得出什么结论？",
    options: [
      { label: "第一次批准已经允许写入这份正文。", correct: false, reason: "第一次送审只有计划和路径。请看第二份提案中的编号与完整正文，这才是具体写入的审批范围。" },
      { label: "执行器先写入，再把文件恢复成了旧稿。", correct: false, reason: "只看末尾的旧稿分不清是否回滚。再查本次写入次数，记录为零，拒绝时还没写入。" },
      { label: "计划获批，写入被拒，文件保持原样。", correct: true, reason: "写入决定为拒绝，写入次数为零。请求 2 携带 DENIED，说明模型也收到了这次拒绝。" },
    ],
    lesson: "第三课 · 审批绑定",
    href: "/learn/permissions-planning/#read-2",
    traceId: "hello-workspace-denied",
    step: 23,
    replay: "写入被拒",
    contrast: "在课程的拒绝分支里，对比第 15 步和第 22 步的两次决定。第 23 步工具返回拒绝，第 24 步模型请求才带上回执。",
  },
  {
    id: 3,
    title: "记忆加载",
    target: "startSession",
    checks: 8,
    question: "约定明明存了，为什么还得再说一遍？",
    goal: "会话 A 已保存「空名字用朋友」。让会话 B 从当前项目的记忆本中选出能放下的记录，交给模型。",
    commands: ["node 03/demo.ts save", "node 03/check.ts"],
    expected: "起始版保存成功，会话 B 的第一份请求里 memory 却是空的，检查停在 0 / 8。修好后，核对模型入口收到的原文。",
    tasks: [
      "用原项目名取记录，找不到就用空数组。只在会话开始时选一次，不改原数组，不借用其他项目的记忆。",
      "从最新一条开始，用 maxChars 逐条减去原文的 .length。遇到第一条放不下的就停，不能跳过。把 memory 连同 loop 原有选项交给 run。",
    ],
    clue: "把保存结果、准备中的请求、模型实际收到的请求分成三列。哪一列可以证明这次真的加载了约定？",
    logic: "记下最早入选的位置，按原顺序用 slice 取出这一整段。保留 prepare 和 limit，准备函数返回 undefined 时不会发送。运行 change 可对照同一会话的第二次请求和下次会话的第一次请求。",
    probe: "node 03/demo.ts blocked",
    prompt: "准备记录里有约定，模型请求次数却是 0。发生了什么？",
    options: [
      { label: "准备阶段停止，模型没有收到这份请求。", correct: true, reason: "prepare 在发送前停止了请求。再运行 save，直接在会话 B 的模型入口检查 memory，才能证明新会话加载了原文。" },
      { label: "模型已经看到约定，只是没有回复。", correct: false, reason: "准备记录只能证明选出了约定。请求次数为零，模型入口没有收到任何内容，不能推断模型读过它。" },
      { label: "没有发出请求，说明上一次保存失败。", correct: false, reason: "先看会话 A 的保存结果和记忆本原文。写入记忆本与会话 B 能否发送请求，是两个不同的检查点。" },
    ],
    lesson: "第六课 · 确认记忆",
    href: "/learn/subagents-memory/#memory",
    traceId: "lesson-06-next-session",
    step: 2,
    replay: "新会话首次请求",
    contrast: "课程用文档链接约定做对照。查看主任务的首次请求，找到来源为 memory 的原文。保存时的工具回执只能说明当时保存成功。",
  },
];
