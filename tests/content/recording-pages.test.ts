import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import AboutPage from "../../apps/web/app/about/page.js";
import CasePage from "../../apps/web/app/cases/[caseId]/page.js";
import Playground from "../../apps/web/app/playground/[traceId]/page.js";
import { loadCurriculum, loadLessonTrace } from "../../apps/web/lib/content.js";

it("关于页说明课程内容的展示范围，避免把展示授权写成开源许可", () => {
  const page = renderToStaticMarkup(AboutPage());
  for (const word of ["教学源码", "Diff", "回放中的代码", "原创文章", "图解", "脱敏回放", "公开展示", "保留其他权利"]) {
    expect(page).toContain(word);
  }
  expect(page).not.toMatch(/尚未公开发布|发布前确认授权范围|采用 MIT|已上线/u);
});

it("构建时按每份回放标明录制方式、模型、日期与对应版本", async () => {
  const { lessons } = await loadCurriculum();
  for (const lesson of lessons) {
    for (const traceId of lesson.traceIds) {
      const trace = await loadLessonTrace(lesson, traceId);
      const page = renderToStaticMarkup(await Playground({ params: Promise.resolve({ traceId }) }));
      if (trace.source.kind !== "pinned") throw new Error("缺少课程版本");
      expect(page).toContain(trace.capture.mode === "live" ? "真实模型录制" : "确定性演示");
      expect(page).not.toContain(trace.capture.mode === "live" ? "确定性演示" : "真实模型录制");
      expect(page).toContain(trace.capture.modelLabel);
      expect(page).toContain(trace.capture.recordedAt);
      expect(page).toContain(trace.source.tag);
      expect(page).toContain(trace.source.commit.slice(0, 8));
      expect(page).not.toContain("返回原题");
      expect(page).toContain("返回" + (lesson.order === 1 ? "第一课" : lesson.title));
    }
  }
}, 20_000);

it.each(["hello-workspace", "repo-review"])("%s 导读提供三份独立回放", async caseId => {
  const page = renderToStaticMarkup(await CasePage({ params: Promise.resolve({ caseId }) }));
  // 单独渲染时 Next Link 会去掉尾斜杠。两个部署前缀下的最终 href 由浏览器逐项核对。
  const links = Array.from(page.matchAll(/href="\/playground\/([\w-]+)\/?"/gu), match => match[1]);
  expect(links).toEqual(["scripted", "denied", "live"].map(branch => caseId + "-" + branch));
  expect(page).toContain("查看真实模型录制");
  expect(page).not.toContain("尚未录制");
});
