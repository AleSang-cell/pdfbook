import { defineConfig, devices } from '@playwright/test';

// Puertos distintos a los de `npm run dev`, para poder tenerlo abierto a la vez.
const SERVER_PORT = '3100';
const CLIENT_PORT = '5174';
const baseURL = `http://localhost:${CLIENT_PORT}`;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL,
    locale: 'es-AR',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: [
    {
      name: 'server',
      command: 'npx tsx e2e/server.ts',
      url: `http://127.0.0.1:${SERVER_PORT}/health`,
      env: { PORT: SERVER_PORT },
      // Le da tiempo a borrar su carpeta temporal.
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
    {
      name: 'client',
      command: `npm run dev -w client -- --port ${CLIENT_PORT}`,
      url: baseURL,
      env: { PORT: SERVER_PORT },
    },
  ],
});
