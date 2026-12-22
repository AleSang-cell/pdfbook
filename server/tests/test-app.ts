import { createApp } from '../src/app';
import { createDatabase } from '../src/db/client';
import { getTestDatabaseUrl } from './test-database-url';

export const TEST_JWT_SECRET = 'secreto-solo-para-los-tests-automatizados';

export function createTestApp() {
  const { db, close } = createDatabase(getTestDatabaseUrl());
  return { app: createApp({ db, jwtSecret: TEST_JWT_SECRET, secureCookies: false }), db, close };
}
