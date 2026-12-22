import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit corre con server/ como carpeta actual.
if (existsSync('../.env')) process.loadEnvFile('../.env');

const url = process.env.DATABASE_URL;
// generate no se conecta a la base, así que no necesita la URL.
if (!url && process.argv.includes('migrate')) {
  throw new Error('Falta DATABASE_URL. Completala en el .env.');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: url ?? '' },
});
