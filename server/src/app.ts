import type { Health } from '@pdfbook/shared';
import express from 'express';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (_req, res) => {
    const body: Health = { status: 'ok' };
    res.json(body);
  });

  return app;
}
