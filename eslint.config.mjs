import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**", "**/.npm-cache/**", "**/dist/**", "**/.next/**",
      "**/out/**", ".verification/**", "coverage/**", "playwright-report/**", "test-results/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked.map(config => ({ ...config, files: ["**/*.ts", "**/*.tsx"] })),
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: { project: "./tsconfig.tooling.json", tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-console": "error",
    },
  },
  ...["packages/contracts", "packages/core", "packages/runtime", "apps/cli", "apps/web"].map(path => ({
    files: [`${path}/**/*.ts`, `${path}/**/*.tsx`],
    languageOptions: { parserOptions: { project: `./${path}/tsconfig.json` } },
  })),
  {
    files: ["apps/web/**/*.ts", "apps/web/**/*.tsx"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "@harness/core", message: "网站只能使用 @harness/core/replay 的纯回放导出。" }],
        patterns: [{
          group: ["@harness/runtime", "@harness/runtime/*", "@harness/cli", "@harness/cli/*", "openai", "openai/*", "@harness/core/*", "!@harness/core/replay"],
          message: "网站只能使用公开契约与 @harness/core/replay，不能导入本地执行或模型逻辑。",
        }],
      }],
    },
  },
);
