import { defineConfig } from "vitest/config";

// The live end-to-end smokes in test/e2e. They need a running agent that an
// external harness starts and names through ADOS_E2E_* variables, so the
// default `vitest run` (vitest.config.ts) never collects them.
export default defineConfig({
  test: {
    include: ["test/e2e/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
  },
});
