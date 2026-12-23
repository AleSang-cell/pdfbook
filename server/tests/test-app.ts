import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/client';
import { getTestDatabaseUrl } from './test-database-url';

export const TEST_JWT_SECRET = 'secreto-solo-para-los-tests-automatizados';

export function createTestApp() {
  const { db, close: closeDatabase } = createDatabase(getTestDatabaseUrl());
  // Los tests nunca usan uploads/: cada app tiene su propia carpeta temporal.
  const uploadsDir = mkdtempSync(join(tmpdir(), 'pdfbook-test-'));
  const app = createApp({ db, jwtSecret: TEST_JWT_SECRET, secureCookies: false, uploadsDir });

  async function close() {
    await closeDatabase();
    await rm(uploadsDir, { recursive: true, force: true });
  }

  return { app, db, uploadsDir, close };
}
