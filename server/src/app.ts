import type { Health } from '@pdfbook/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createAnnotationsRouter } from './annotations/routes';
import { createAccessTokens } from './auth/access-token';
import { createRequireAuth } from './auth/require-auth';
import { createAuthRouter } from './auth/routes';
import { createBookFiles } from './books/files';
import { createBooksRouter } from './books/routes';
import type { Database } from './db/client';
import { errorHandler, notFoundHandler } from './http-error';
import { createSettingsRouter } from './settings/routes';
import { createTagsRouter } from './tags/routes';

interface AppOptions {
  db: Database;
  jwtSecret: string;
  secureCookies: boolean;
  /** Carpeta donde se guardan los PDFs y las portadas. */
  uploadsDir: string;
}

export function createApp({ db, jwtSecret, secureCookies, uploadsDir }: AppOptions) {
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
  app.use(createAnnotationsRouter({ db, requireAuth }));
  app.use('/books', createBooksRouter({ db, requireAuth, bookFiles: createBookFiles(uploadsDir) }));
  app.use('/settings', createSettingsRouter({ db, requireAuth }));
  app.use('/tags', createTagsRouter({ db, requireAuth }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
