import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";

export class WorkspaceError extends Error {
  constructor(readonly code: "INVALID_PATH" | "PATH_OUTSIDE_WORKSPACE" | "FILE_NOT_FOUND" | "WORKSPACE_INVALID") {
    super(code);
    this.name = "WorkspaceError";
  }
}

export function isWithinPath(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function missing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

// 缺失的写入目标向上查找真实父目录；每一层已存在的链接都必须留在工作区内。
async function resolveTarget(target: string, root: string, access: "read" | "write"): Promise<string> {
  try {
    const actual = await realpath(target);
    if (!isWithinPath(root, actual)) throw new WorkspaceError("PATH_OUTSIDE_WORKSPACE");
    return actual;
  } catch (error) {
    if (error instanceof WorkspaceError) throw error;
    if (!missing(error)) throw new WorkspaceError("INVALID_PATH");
    if (access === "read") throw new WorkspaceError("FILE_NOT_FOUND");
    // 悬空链接不能被误当作普通缺失文件。
    try {
      if ((await lstat(target)).isSymbolicLink()) throw new WorkspaceError("INVALID_PATH");
    } catch (linkError) {
      if (!missing(linkError)) throw new WorkspaceError("INVALID_PATH");
    }
    const parent = path.dirname(target);
    if (parent === target || !isWithinPath(root, parent)) throw new WorkspaceError("PATH_OUTSIDE_WORKSPACE");
    return path.join(await resolveTarget(parent, root, "write"), path.basename(target));
  }
}

export async function resolveWorkspacePath(root: string, relative: string, access: "read" | "write"): Promise<string> {
  if (!relative || Array.from(relative).some(character => character.charCodeAt(0) < 32) || /[:%]/u.test(relative) || /^[\\/]/u.test(relative) || path.win32.isAbsolute(relative) || path.posix.isAbsolute(relative)
    || relative.split(/[\\/]/u).some(part => part === ".." || (part !== "." && /[. ]$/u.test(part)))) {
    throw new WorkspaceError("INVALID_PATH");
  }
  let actualRoot: string;
  try {
    actualRoot = await realpath(root);
    if (!(await stat(actualRoot)).isDirectory()) throw new WorkspaceError("WORKSPACE_INVALID");
  } catch {
    throw new WorkspaceError("WORKSPACE_INVALID");
  }
  const target = path.resolve(actualRoot, relative);
  if (!isWithinPath(actualRoot, target)) throw new WorkspaceError("PATH_OUTSIDE_WORKSPACE");
  return resolveTarget(target, actualRoot, access);
}
