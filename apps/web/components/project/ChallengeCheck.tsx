import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Challenge } from "../../lib/challenges.js";
import { replayUrl, two } from "../../lib/edition.js";
import { assetPath } from "../../lib/paths.js";
import { Icon } from "../Marks.js";

function file(id: number, variant: "Starter" | "Reference") {
  return assetPath("/downloads/First-Harness-Challenge-" + two(id) + "-" + variant + ".zip");
}

export function SingleDownload({ step }: { step: Challenge }) {
  return (
    <div className="single-download">
      <a download href={file(step.id, "Starter")}>下载本题起始包 <Icon name="diagonal" /></a>
      <span>单做时去掉 <code>{two(step.id)}/</code> 前缀。</span>
      <p>连做时看 <code>{two(step.id)}/README.md</code>。包内提示按分题目录写，在根目录运行单题命令时，要给文件名加上 <code>{two(step.id)}/</code>。</p>
    </div>
  );
}

export function ChallengeCheck({ step }: { step: Challenge }) {
  // 只在当前题目保留选择，切题即清空。作答与手动标记相互独立。
  const [choice, choose] = useState<Challenge["options"][number]>();
  const question = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    question.current?.dispatchEvent(new Event("academy:question-ready", { bubbles: true }));
  }, []);
  return (
    <>
      <h4>改完后，读一次运行记录</h4>
      <p className="challenge-probe">本题检查通过后，运行 <code>{step.probe}</code>。</p>
      <fieldset className="challenge-check" ref={question}>
        <legend>{step.prompt}</legend>
        {step.options.map((option, index) => (
          <button type="button" key={option.label} aria-pressed={choice === option} onClick={() => choose(option)}>
            <span aria-hidden="true">{String.fromCharCode(65 + index)}</span>
            {option.label}
          </button>
        ))}
        <p role="status" aria-atomic="true" className={choice?.correct ? "confirmed" : ""}>
          {choice && <><strong>{choice.correct ? "判断正确" : "再想一想"}</strong>{choice.reason}</>}
        </p>
      </fieldset>
      <div className="challenge-revisit">
        <p>{step.contrast}</p>
        <Link prefetch={false} href={step.href}>回看{step.lesson} <Icon name="diagonal" /></Link>
        <Link prefetch={false} href={replayUrl(step.traceId, step.step)}>
          回放第 {step.step} 步 · {step.replay} <Icon name="diagonal" />
        </Link>
      </div>
      <details className="challenge-answer">
        <summary>对照参考实现 <Icon name="add" /></summary>
        <p>解压到新目录，先看 <code>solution.md</code>，再对比 <code>harness.ts</code> 里的 <code>{step.target}</code>。请保留自己的代码。</p>
        <a download href={file(step.id, "Reference")}>下载本题参考解 <Icon name="diagonal" /></a>
      </details>
    </>
  );
}
