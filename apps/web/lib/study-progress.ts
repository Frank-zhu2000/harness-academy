// 仅保存能在本版课程清单中重新定位的标识，不复制网址、消息或作答内容。
export const progressKey = "harness-academy:study:v1:" + (process.env.NEXT_PUBLIC_BASE_PATH || "/");
const updated = "academy-progress";

interface Progress {
  reading: { slug: string; section: string } | null;
  replay: { traceId: string; step: number } | null;
  completed: string[];
}

function identifier(value: unknown): value is string {
  return typeof value === "string" && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value);
}

export function parseProgress(raw: string | undefined | null): Progress {
  const progress: Progress = { reading: null, replay: null, completed: [] };
  if (!raw || raw.length > 4096) return progress;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return progress;
  }
  if (!data || typeof data !== "object") return progress;
  const reading = "reading" in data && data.reading;
  if (
    reading &&
    typeof reading === "object" &&
    "slug" in reading &&
    "section" in reading &&
    identifier(reading.slug) &&
    identifier(reading.section)
  ) {
    progress.reading = { slug: reading.slug, section: reading.section };
  }
  const replay = "replay" in data && data.replay;
  if (
    replay &&
    typeof replay === "object" &&
    "traceId" in replay &&
    "step" in replay &&
    identifier(replay.traceId) &&
    typeof replay.step === "number" &&
    Number.isSafeInteger(replay.step) &&
    replay.step > 0
  ) {
    progress.replay = { traceId: replay.traceId, step: replay.step };
  }
  if ("completed" in data && Array.isArray(data.completed)) {
    progress.completed = [...new Set(data.completed.filter(identifier))];
  }
  return progress;
}

// null 表示没有记录，undefined 表示浏览器禁止访问。
export function readProgress(): string | null | undefined {
  try {
    return window.localStorage.getItem(progressKey);
  } catch {
    return undefined;
  }
}

function change(update: (progress: Progress) => void): boolean {
  const raw = readProgress();
  if (raw === undefined) return false;
  const progress = parseProgress(raw);
  update(progress);
  const value = JSON.stringify(progress);
  if (raw === value) return true;
  try {
    window.localStorage.setItem(progressKey, value);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(updated));
  return true;
}

export function rememberReading(slug: string, section: string) {
  return change(progress => {
    progress.reading = { slug, section };
  });
}

export function rememberReplay(traceId: string, step: number) {
  return change(progress => {
    progress.replay = { traceId, step };
  });
}

export function setCompleted(slug: string, done: boolean) {
  return change(progress => {
    progress.completed = progress.completed.filter(s => s !== slug);
    if (done) progress.completed.push(slug);
  });
}

export const projectStepKeys: readonly string[] = [1, 2, 3, 4, 5, 6].map(step => "first-harness-step-" + step);

export function projectStepKey(step: number): string {
  const key = projectStepKeys[step - 1];
  if (!key) throw new RangeError("毕业项目步骤必须是 1 到 6 的整数");
  return key;
}

export const challengeKeys: readonly string[] = [1, 2, 3].map(id => "first-harness-challenge-" + id);

export function challengeKey(id: number): string {
  const key = challengeKeys[id - 1];
  if (!key) throw new RangeError("开发挑战题号必须是 1 到 3 的整数");
  return key;
}

function clearMarkers(keys: readonly string[]): boolean {
  return change(progress => {
    progress.completed = progress.completed.filter(key => !keys.includes(key));
  });
}

export function clearProjectProgress(): boolean {
  return clearMarkers(projectStepKeys);
}

export function clearChallengeProgress(): boolean {
  return clearMarkers(challengeKeys);
}

export function clearProgress() {
  try {
    window.localStorage.removeItem(progressKey);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(updated));
  return true;
}

export function subscribeProgress(refresh: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === progressKey || event.key === null) refresh();
  }
  window.addEventListener(updated, refresh);
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(updated, refresh);
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("storage", onStorage);
  };
}
