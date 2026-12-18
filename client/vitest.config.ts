import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Los tests de lib/ no usan el DOM: fetch y navigator.locks se simulan
    environment: "node",
    include: ["src/**/*.test.ts"],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
