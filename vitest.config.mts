import { defineConfig } from "vitest/config";

const r = (p: string) => new URL(p, import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: { "@": r("./src"), "server-only": r("./tests/helpers/server-only.ts") },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    pool: "forks",
    fileParallelism: false,
    setupFiles: ["tests/setup.ts"],
    testTimeout: 30000,
    server: { deps: { inline: ["better-auth"] } },
  },
});
