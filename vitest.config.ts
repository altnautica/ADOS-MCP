import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // test/e2e needs a live agent: vitest.e2e.config.ts runs it, through the
    // end-to-end harness.
    exclude: ["test/e2e/**", "node_modules/**"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/**/*.d.ts"],
      reporter: ["text", "json-summary"],
    },
  },
});
