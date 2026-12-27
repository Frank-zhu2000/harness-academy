export interface ProjectStep {
  id: number;
  title: string;
  question: string;
  target: string;
  goal: string;
  tasks: readonly string[];
  commands: readonly string[];
  expected: string;
  clue: string;
  logic: string;
  lesson: string;
  href: string;
  checks: number;
}

export const projectSteps: readonly ProjectStep[] = [
  {
    id: 1,
    title: "把结果交回模型",
    question: "工具读到了需求，模型为什么没收到？",
    target: "run",
    goal: "让脚本模型在第二次请求中读到 request.md 的正文，给出回答后停下。",
    tasks: [
      "按已发请求数检查 limit，收到 done 就立即返回模型的回答。",
      "每批调用只执行一次，把调用和结果一起记入历史，最后一轮也要保留。",
      "发送前把历史副本交给 prepare，只记录实际发给模型的那份请求。",
    ],
    commands: ["node demo.ts 1", "node check.ts 1"],
    expected: "起始版读到了 brief，却因 limit 停下。首次检查显示「通过 0 / 6 项」是预期结果。修好后重跑两条命令，请求 2 应带上 brief，回答中出现「空名字用朋友」，以 done 结束，检查通过 6 / 6 项。",
    clue: "看看循环条件和传给 prepare 的 rounds。如果只允许多发一次请求，却仍传空历史，模型能看到什么？",
    logic: "第一个请求发出时还没有结果。每次准备请求都复制当时的轮次，后续追加只改变完整历史。若 prepare 返回 undefined，就以 context-limit 停下。",
    lesson: "第一课 · 结果回填",
    href: "/learn/minimal-loop/#result-code",
    checks: 6,
  },
  {
    id: 2,
    title: "配对每次调用",
    question: "同一轮列目录又读文件，模型靠什么认出哪条是正文？",
    target: "readAll",
    goal: "让同一批调用各有一份带原编号的回执，即使某个工具失败也能拿到其余结果。",
    tasks: [
      "让 list 只接受 null，把文件名按默认顺序排序，再用换行符连接。",
      "让 read 只接受非空且非纯空白的字符串，按原名取正文，空文件也算成功。",
      "按调用顺序返回每项的 id、ok 和 text，遇到错误继续处理下一项。",
    ],
    commands: ["node demo.ts 2", "node check.ts 2"],
    expected: "请求 2 依次携带 list, brief。list 列出 request.md，brief 给出「空名字用朋友」，工作区没有 hello.ts。",
    clue: "把两个工具的输出并排看。文件名能证明目录里有它，哪条记录能告诉你应该怎样问好？",
    logic: "先分辨工具，再校验参数。未知工具返回 UNKNOWN_TOOL，参数无效返回 INVALID_INPUT。读文件时，只有取到 undefined 才返回 NOT_FOUND。",
    lesson: "第二课 · 调用配对",
    href: "/learn/tools-events/#read-3",
    checks: 5,
  },
  {
    id: 3,
    title: "确认写入并读回",
    question: "计划已经通过，怎样判断 hello.ts 里写进了哪一稿？",
    target: "deliver",
    goal: "让每次写入都经过单独审批，用读回的正文核实交付结果。",
    tasks: [
      "只接受 hello.ts，先确认计划，再把调用编号、路径和完整正文交给写入审批。",
      "任一审批被拒就保留原文件，用原编号返回失败，同一次写入不再重试。",
      "两次获准后写入内存文件，读回内容与批准稿完全一致才返回成功和正文。",
    ],
    commands: ["node demo.ts 3 deny", "node demo.ts 3 allow", "node check.ts 3"],
    expected: "两次都批准了计划，也都以 done 结束。deny 时 draft 失败，工作区没有 hello.ts。allow 时能看到读回一致的回执和内存文件正文。",
    clue: "沿着两次演示的审批记录往下读，找到第一个不同的决定，再看请求 3 收到了谁的回执。",
    logic: "计划只确认目标路径。写入审批还要绑定本次编号和正文。写完后用 files.get 取出实际内容，和获准的那一稿逐字比较。",
    lesson: "第三课 · 两道审批",
    href: "/learn/permissions-planning/#planning",
    checks: 6,
  },
  {
    id: 4,
    title: "裁剪下一次请求",
    question: "旧笔记占满了预算，怎样给写入回执腾出位置，又能回看早先的请求？",
    target: "compact",
    goal: "缩短即将发出的请求，保留完整历史和每次已经发出的请求。",
    tasks: [
      "用 JSON.stringify(request).length 计算总长度，刚好装下就全部保留。",
      "超限时从副本中移除最早一轮的调用和结果，每移除一轮就重新测量。",
      "保留任务、记忆和最近两轮，如果仍然超限就返回 undefined。",
    ],
    commands: ["node demo.ts 4 allow", "node check.ts 4"],
    expected: "请求 2 和请求 3 都带有 notes。请求 4 只带 list, brief, draft，模型仍能核对写入回执。",
    clue: "终端只预览了笔记的开头。计算预算时，哪份数据里还留着整篇笔记？",
    logic: "先复制轮次数组，再从最早一轮开始裁剪。同一轮的调用和回执要一起保留或移除。剩下两轮仍超限时，交给 run 停止发送。",
    lesson: "第四课 · 历史与请求",
    href: "/learn/context-engineering/#history",
    checks: 3,
  },
  {
    id: 5,
    title: "检查草稿再送审",
    question: "草稿已经按技能要求加了中文感叹号，谁还能拦下写入？",
    target: "loadSkill · guardedWrite",
    goal: "让模型按需读取问候规范，把草稿检查接到第三步的审批流程之前。",
    tasks: [
      "按登记名取出技能全文，找不到完全匹配的名字时返回 undefined。",
      "只让 normal 模式下写入 hello.ts 的草稿接受 before 检查。",
      "拦截时用原编号返回失败，跳过审批。通过时把两次审批都交给 deliver。",
    ],
    commands: ["node demo.ts 5 deny", "node demo.ts 5 allow", "node check.ts 5"],
    expected: "两次都能看到 style 返回「问候语中保留中文感叹号」。看最后的工作区结果。deny 会显示「工作区没有 hello.ts」，allow 会显示「内存文件 hello.ts（未执行）」和含有「！」的正文。",
    clue: "两次都读到了同一条规范。顺着 guardedWrite 传给 deliver 的审批函数看，写入提案能到达 approve 吗？",
    logic: "技能只提供文字。模式和路径先限定哪些草稿可送检，前置钩子还能否决草稿。通过后把原来的 approve 交给 deliver，分别确认计划和写入。",
    lesson: "第五课 · 钩子与权限",
    href: "/learn/skills-hooks/#hooks",
    checks: 6,
  },
  {
    id: 6,
    title: "复核并保存约定",
    question: "两个助手都找到了「朋友」，怎样证明新会话也收到了这条约定？",
    target: "review · remember",
    goal: "让两个只读助手分头核对需求和文件，再用新会话的首次请求验证记忆是否生效。",
    tasks: [
      "剩余请求不足两次就返回空数组，否则并发启动两个只读助手，按分工顺序收回报告。",
      "拒绝空白记忆，按原文的 length 限制单条最多 300，合计最多 2000。",
      "单独确认记忆原文，获准才追加到记忆本并返回 true，保持旧请求不变。",
    ],
    commands: ["node demo.ts 6 allow", "node demo.ts 6 allow save", "node check.ts 6", "node check.ts"],
    expected: "两次都写出 hello.ts，两份报告都找到「朋友」。只有加上 save，新会话首次请求的 memory 才含「空名字用朋友」。原会话首次请求的 memory 始终为空。",
    clue: "先看两份只读报告，再找记忆提案的决定。把两次演示各自最后两行对齐，哪一行变了？",
    logic: "每位助手只拿自己的任务、独立的空历史和空记忆，另给一个读取函数。Promise.all 按输入顺序收集报告。计算总长度时要加上已有条目。获准的约定由同一进程里的下一次 run 复制。",
    lesson: "第六课 · 跨会话记忆",
    href: "/learn/subagents-memory/#memory",
    checks: 6,
  },
];
