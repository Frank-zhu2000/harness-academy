import { assetPath } from "../lib/paths.js";

const paths = {
  arrow: "M3 12h18m-7-7 7 7-7 7",
  diagonal: "M5 19 19 5M6 5h13v13",
  chevron: "m5 9 7 7 7-7",
  list: "M3 6h2m3 0h13M3 12h2m3 0h13M3 18h2m3 0h13",
  add: "M5 12h14M12 5v14",
  done: "m4 12 5 5L20 6",
  search: "M16 16l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  menu: "M3 8h18M3 16h18",
  close: "M4 4l16 16M20 4 4 20",
  code: "m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  reset: "M4 11a8 8 0 1 1 1.5 6M4 4v7h7",
  pause: "M8 4v16M16 4v16",
  copy: "M8 8h13v13H8z M16 5V3H3v13h2",
  play: "M6.5 3.5 20 12 6.5 20.5z",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={paths[name]}
        fill={name === "play" ? "currentColor" : "none"}
        strokeWidth={name === "pause" ? 4 : 1.6}
      />
    </svg>
  );
}

export function BrandMark() {
  return (
    <svg viewBox="0 0 42 42" aria-hidden="true">
      <path
        d="M2 7L8.5 4V36L2 39ZM11 3L17.5 0V32L11 35ZM25 10L31.5 7V39L25 42ZM34 6L40.5 3V35L34 38Z"
        fill="currentColor"
      />
      <path d="M10.8 20.7L31.7 12V19.3L10.8 28Z" fill="var(--paper)" />
      <path d="M10.8 22.6L31.7 13.9V17.8L10.8 26.5Z" fill="#ad8348" />
    </svg>
  );
}

export function Plate({ name, alt = "", eager = false }: { name: string; alt?: string; eager?: boolean }) {
  const [width, height] = name.startsWith("silk-")
    ? [1750, 1300]
    : name.startsWith("route-")
      ? [1536, 420]
      : name === "lesson-01"
        ? [1824, 882]
        : name.startsWith("lesson-")
          ? [1750, 670]
          : [1560, 612];
  // 对首页需用的六张原图提供较小版本，保持宽高比、透明度和高分屏原图。
  const flow = name.startsWith("silk-");
  const responsive = flow || name === "lesson-01";
  const original = assetPath("/illustrations/" + name + ".webp");
  const candidates = responsive
    ? [700, 1050].map(size => assetPath("/illustrations/" + size + "/" + name + ".webp") + " " + size + "w")
    : [];
  const sizes = flow
    ? "(max-width: 740px) min(81vw, 335px), (max-width: 900px) 48vw, min(51vw, 770px)"
    : "(max-width: 740px) min(88vw, 430px), min(45vw, 660px)";
  return (
    <img
      src={original}
      srcSet={responsive ? [...candidates, original + " " + width + "w"].join(", ") : undefined}
      sizes={responsive ? sizes : undefined}
      fetchPriority={eager ? "auto" : "low"}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
