import { resolve } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabase } from '../src/db/client';
import { getTestDatabaseUrl } from './test-database-url';

export default async function setup() {
  const { db, close } = createDatabase(getTestDatabaseUrl());
  try {
    await migrate(db, { migrationsFolder: resolve(import.meta.dirname, '../drizzle') });
  } finally {
    await close();
  }
}
