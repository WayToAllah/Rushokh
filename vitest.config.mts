import { defineConfig } from "vitest/config";


export default defineConfig({
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
    conditions: ["react-server"],
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    pool: "forks",
    fileParallelism: false,
    setupFiles: ["tests/setup.ts"],
    testTimeout: 20000,
  },
});
