import { realpath, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { RunMode } from "@harness/contracts";
import { runAgent } from "@harness/core";
import type { ApprovalPort, ModelPort, RecordedRun, RunResult, RunScope } from "@harness/core";
import { isWithinPath } from "./policy/workspace.js";
import { createFileRuntimeTools, createFileTools } from "./tools/files.js";
import { createToolRegistry } from "./tools/registry.js";
import { createPolicyExecutor } from "./policy/executor.js";
import { denyApproval } from "./policy/approval.js";
import { createPlanningTools } from "./extensions/planning.js";
import { createRecorder } from "./trace/recorder.js";
import { createContextPreparation } from "./extensions/context.js";
import { createSkillExtension } from "./extensions/skills.js";
import type { BeforeToolHook } from "./extensions/hooks.js";
import { runLesson06 } from "./runtime-06.js";

export interface RuntimeOptions {
  workspace: string;
  stateDir: string;
  lessonId: string;
  model: ModelPort;
  approval?: ApprovalPort;
  signal?: AbortSignal;
}
export interface Runtime {
  run(input: string, mode?: RunMode): Promise<RunResult>;
  recording(): RecordedRun;
}
export function createRuntime(options: RuntimeOptions): Runtime {
  const recorder = createRecorder();
  let used = false;
  return {
    async run(input, mode = "normal") {
      if (used) throw new Error("RUNTIME_ALREADY_USED");
      used = true;
      if (!["lesson-01", "lesson-02", "lesson-03", "lesson-04", "lesson-05", "lesson-06"].includes(options.lessonId)) throw new Error("UNKNOWN_LESSON");
      const workspace = await realpath(options.workspace);
      const stateDir = await realpath(options.stateDir);
      if (!(await stat(workspace)).isDirectory() || !(await stat(stateDir)).isDirectory()) throw new Error("RUNTIME_DIRECTORY_REQUIRED");
      if (isWithinPath(workspace, stateDir)) throw new Error("STATE_INSIDE_WORKSPACE");
      if (options.lessonId === "lesson-06") return runLesson06({ workspace, stateDir, model: options.model, approval: options.approval ?? denyApproval, signal: options.signal ?? new AbortController().signal, recorder, input, mode });
      const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode, budget: { remaining: 40 } };
      const approval = options.approval ?? denyApproval;
      const skills = options.lessonId === "lesson-05" ? createSkillExtension([{ name: "document-review", description: "读取文档、区分已验证事实与未执行操作，保留权限边界。", path: fileURLToPath(new URL("../../../content/skills/document-review.md", import.meta.url)) }], scope, recorder) : null;
      const beforeHooks: BeforeToolHook[] = skills ? [(call) => Promise.resolve(call.name === "write_file" && typeof call.arguments.path === "string"
        && call.arguments.path.replaceAll("\\", "/").split("/").at(-1)?.toLowerCase() === "readme.md"
        ? { decision: "deny", reason: "PRESERVE_README：本课钩子保留 README.md，不允许替换" }
        : { decision: "allow", reason: "本课文档保护检查通过" })] : [];
      const tools = ["lesson-03", "lesson-04", "lesson-05"].includes(options.lessonId)
        ? createPolicyExecutor(createToolRegistry([...createFileRuntimeTools(workspace, true, true), ...createPlanningTools(scope, approval, recorder, workspace), ...(skills ? [skills.tool] : [])]), { workspace, approval, recorder, beforeHooks, afterHooks: skills ? [() => Promise.resolve()] : [] })
        : createFileTools(workspace, { includeListDir: options.lessonId === "lesson-02" });
      const signal = options.signal ?? new AbortController().signal;
      const preparation = ["lesson-04", "lesson-05"].includes(options.lessonId)
        ? { prepare: createContextPreparation({ model: options.model, tools: tools.definitions(), recorder, scope, signal }) } : {};
      return runAgent(input, { model: options.model, tools, recorder, ...preparation, ...(skills ? { instructions: skills.instructions, afterTool: skills.afterTool } : {}),
        scope,
        maxSteps: 20, signal,
      });
    },
    recording: () => recorder.read(),
  };
}
