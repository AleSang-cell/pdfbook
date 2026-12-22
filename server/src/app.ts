import type { Health } from '@pdfbook/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createAccessTokens } from './auth/access-token';
import { createRequireAuth } from './auth/require-auth';
import { createAuthRouter } from './auth/routes';
import type { Database } from './db/client';
import { errorHandler, notFoundHandler } from './http-error';

interface AppOptions {
  db: Database;
  jwtSecret: string;
  secureCookies: boolean;
}

export function createApp({ db, jwtSecret, secureCookies }: AppOptions) {
  const app = express();
  const accessTokens = createAccessTokens(jwtSecret);
  const requireAuth = createRequireAuth(accessTokens);

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    const body: Health = { status: 'ok' };
    res.json(body);
  });
  app.use('/auth', createAuthRouter({ db, accessTokens, requireAuth, secureCookies }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
