import type { JSX as ReactJSX } from "react";

// @types/mdx 2 仍引用全局 JSX；精确转接 React 19 类型，不放宽元素与属性检查。
declare global {
  namespace JSX {
    type ElementType = ReactJSX.ElementType;
    type Element = ReactJSX.Element;
    type ElementClass = ReactJSX.ElementClass;
    type IntrinsicElements = ReactJSX.IntrinsicElements;
  }
}
