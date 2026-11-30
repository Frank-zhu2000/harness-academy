import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    pool: "threads",
    maxWorkers: 1,
    include: ["tests/**/*.test.{ts,tsx}"],
    environmentOptions: { happyDOM: { url: "http://localhost:3000" } },
    clearMocks: true,
    restoreMocks: true,
  },
});
