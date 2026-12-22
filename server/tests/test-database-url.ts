import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envPath = resolve(import.meta.dirname, '../../.env');

function databaseName(url: string) {
  return new URL(url).pathname.slice(1);
}

/** Los tests vacían las tablas: esta función evita que lo hagan en la base de desarrollo. */
export function getTestDatabaseUrl() {
  if (existsSync(envPath)) process.loadEnvFile(envPath);

  const { DATABASE_URL, TEST_DATABASE_URL } = process.env;
  if (!TEST_DATABASE_URL) {
    throw new Error('Falta TEST_DATABASE_URL. Completala en el .env para correr los tests.');
  }
  if (DATABASE_URL && databaseName(DATABASE_URL) === databaseName(TEST_DATABASE_URL)) {
    throw new Error('TEST_DATABASE_URL tiene que usar una base con otro nombre que DATABASE_URL.');
  }
  return TEST_DATABASE_URL;
}
