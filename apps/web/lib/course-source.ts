import { parseCourseBundle } from "@harness/contracts";
import type { CourseBundle } from "@harness/contracts";
import { assetPath } from "./paths.js";
import { loadStaticJson } from "./static-json.js";

export interface CourseSource { load: (lessonId: string, signal: AbortSignal) => Promise<CourseBundle> }

export function createStaticCourseSource(basePath: string): CourseSource {
  return {
    async load(lessonId, signal) {
      if (!/^lesson-0[1-6]$/u.test(lessonId)) throw new Error("课程标识无效，请从课程入口重新打开。");
      const data = await loadStaticJson(assetPath(`/academy/courses/${lessonId}.json`, basePath), "课程源码", signal);
      try {
        const bundle = parseCourseBundle(data);
        if (bundle.lessonId !== lessonId) throw new Error("课程标识不匹配");
        const subtle = globalThis.crypto?.subtle;
        if (!subtle) throw new Error("当前浏览器无法校验源码哈希");
        await Promise.all(bundle.files.map(async file => {
          const digest = await subtle.digest("SHA-256", new TextEncoder().encode(file.text));
          const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
          if (hash !== file.sha256) throw new Error("源码文本与哈希不匹配");
        }));
        signal.throwIfAborted();
        return bundle;
      } catch (error) {
        if (signal.aborted) throw error;
        throw new Error("课程源码数据未通过校验，已停止展示。请重试。", { cause: error });
      }
    },
  };
}
