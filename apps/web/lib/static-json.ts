export async function loadStaticJson(path: string, label: "轨迹" | "课程源码", signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  let response: Response;
  try { response = await fetch(path, { signal }); }
  catch (error) {
    if (signal.aborted) throw error;
    throw new Error(`${label}网络读取失败，请重试。`, { cause: error });
  }
  signal.throwIfAborted();
  if (!response.ok) throw new Error(`${label}文件暂时无法读取（HTTP ${response.status}），请重试。`);
  try { const data: unknown = await response.json(); signal.throwIfAborted(); return data; }
  catch (error) {
    if (signal.aborted) throw error;
    throw new Error(`${label}数据不是有效 JSON，请重试。`, { cause: error });
  }
}
