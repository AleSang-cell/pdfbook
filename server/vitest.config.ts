import { defineConfig } from "vitest/config";
import { loadTestEnv } from "./scripts/test-env.js";

export default defineConfig({
  test: {
    // Tienen prioridad sobre el .env, que solo completa lo que falte
    env: loadTestEnv(),
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/__tests__/setup.ts"],
    // Todos los archivos usan la misma base: de a uno, nunca en paralelo
    fileParallelism: false,
  },
});
