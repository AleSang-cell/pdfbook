import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'server',
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: './tests/global-setup.ts',
    // Los archivos comparten la base de prueba, así que corren de a uno.
    fileParallelism: false,
  },
});
