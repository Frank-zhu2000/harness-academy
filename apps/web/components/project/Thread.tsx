// 沿两端相同的贝塞尔曲线逐根展开。每束线通过同一处收窄，表示结果交回下一次请求。
function ribbons(n: number, path: (s: number) => string) {
  return Array.from({ length: n }, (_, i) => path(i / (n - 1))).join("");
}

const outward = ribbons(40, t => {
  const a = Math.round(130 * t);
  return `M50 174C144 174 170 ${284 - a} 253 ${231 - a}S435 ${11 + a} 507 ${79 + a}S570 174 624 174`;
});
const returnPath = ribbons(32, t => {
  const a = Math.round(125 * t);
  return `M624 174C519 174 492 ${71 + a} 417 ${128 + a}S268 ${347 - a} 181 ${266 - a}S101 174 50 174`;
});
const fold = ribbons(24, t => {
  const a = Math.round(80 * t);
  return `M50 174C120 174 168 ${39 + a} 263 123S385 ${339 - a} 502 ${269 - a}S586 174 624 174`;
});

export function Thread() {
  return (
    <figure className="project-thread" aria-label="从需求文件到问候函数的请求与返回">
      <svg viewBox="0 0 674 350" aria-hidden="true" strokeWidth="0.9">
        <g stroke="#998562" strokeDasharray="1 6">
          <path d="M20 174H654 M337 15V335" />
          <circle cx="337" cy="174" r="143" />
        </g>
        <path stroke="#186352" d={outward} />
        <path stroke="#ae7634" d={returnPath} />
        <path stroke="#245b4f" d={fold} />
        <g stroke="#805a29" strokeWidth="1.5">
          <path d="M333 31h8m-4-4v8m-4 282h8m-4-4v8" />
          {[50, 624].map(x => (
            <g key={x}>
              <circle cx={x} cy="174" r="10" fill="var(--paper)" />
              <circle cx={x} cy="174" r="4.6" fill="var(--gold)" stroke="none" />
            </g>
          ))}
        </g>
      </svg>
      <span>request.md</span><span>hello.ts</span>
    </figure>
  );
}
