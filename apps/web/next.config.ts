import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (basePath && !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/u.test(basePath)) throw new Error("NEXT_PUBLIC_BASE_PATH 必须是有效本地子路径");

const config: NextConfig = {
  output: "export", trailingSlash: true, basePath,
  images: { unoptimized: true },
  transpilePackages: ["@harness/contracts", "@harness/core"],
  experimental: { extensionAlias: { ".js": [".ts", ".tsx", ".js"] } },
  pageExtensions: ["ts", "tsx", "mdx"],
};
export default createMDX()(config);
