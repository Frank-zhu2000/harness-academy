import { expect, test } from "vitest";
import { practice } from "../exercises/first-harness/mission";
import { exercises } from "../exercises/first-harness/checks/journey";
import * as reference from "../exercises/first-harness/reference";

// 在参考解上运行读者拿到的检查。初始练习保留故意未完成的部分。
exercises((step, title, _hint, check) => {
  test(`第 ${step} 步 · ${title}`, check);
}, reference);

// 向带练脚本注入几种常见的未完成实现，检查它会不会把失败演示成交付成功。
for (const fault of ["目录失败", "编号不匹配", "只看见文件名"]) {
  test(fault + "时不应申请写入", async () => {
    const result = await practice({
      ...reference,
      readAll(calls, files) {
        return reference.readAll(calls, files).map(item => {
          if (fault === "目录失败" && item.id === "list") return { ...item, ok: false };
          if (fault === "编号不匹配" && item.id === "brief") return { ...item, id: "other" };
          if (fault === "只看见文件名" && item.id === "brief") return { ...item, text: "request.md" };
          return item;
        });
      },
    }, { step: 3, write: true });
    expect(result.report.stop).toBe("done");
    expect(result.decisions).toEqual([]);
    expect(result.file).toBeUndefined();
  });
}

for (const fault of ["读回不一致", "成功回执与文件不符"]) {
  test(fault + "时不应宣布交付、启动复核或保存记忆", async () => {
    const result = await practice({
      ...reference,
      guardedWrite(...args) {
        const written = reference.guardedWrite(...args);
        if (fault === "读回不一致") return { ...written, ok: false, text: "MISMATCH" };
        return { ...written, text: "其他稿" };
      },
    }, { step: 6, write: true, save: true });
    expect(result.file).toContain("greet");
    expect(result.report.text).not.toContain("与批准稿一致");
    expect(result.notes).toEqual([]);
    expect(result.decisions.map(d => d.proposal.kind)).toEqual(["plan", "write"]);
    expect(result.next?.requests[0]?.memory).toEqual([]);
  });
}
