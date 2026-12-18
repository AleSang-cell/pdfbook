import { Pool } from "pg";
import { afterAll, beforeEach } from "vitest";
import { testDatabaseName } from "../../scripts/test-env.js";

// No importa la app ni config/env.ts: así un archivo de test puede cambiar variables
// de entorno (ej. AUTH_RATE_LIMIT_MAX) antes de que se lean
testDatabaseName(process.env.DATABASE_URL);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

beforeEach(async () => {
  const { rows } = await pool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
  );
  if (rows.length === 0) return;
  const tables = rows.map((row) => `"${row.tablename}"`).join(", ");
  await pool.query(`TRUNCATE ${tables} CASCADE`);
});

afterAll(async () => {
  await pool.end();
  // Cierra el pool de la app si el archivo de test la usó (ya está en caché)
  const { pool: appPool } = await import("../db/index.js");
  await appPool.end();
});
