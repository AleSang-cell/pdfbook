import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const envTestFile = fileURLToPath(new URL("../../.env.test", import.meta.url));

/**
 * Lee el .env.test de la raíz. Corta si no existe o si DATABASE_URL no apunta a una base
 * que termine en _test, para que los tests nunca vacíen la base de desarrollo.
 */
export function loadTestEnv(): Record<string, string> {
  if (!existsSync(envTestFile)) {
    throw new Error("Falta el .env.test en la raíz del monorepo (copiá .env.test.example)");
  }
  const vars = parseEnv(readFileSync(envTestFile, "utf8"));
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (value !== undefined) result[key] = value;
  }
  testDatabaseName(result.DATABASE_URL);
  return result;
}

/** Nombre de la base de test; solo letras, números y _ para poder usarlo en CREATE DATABASE */
export function testDatabaseName(databaseUrl: string | undefined): string {
  const name = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : "";
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(
      `DATABASE_URL de test inválida: la base tiene que terminar en _test (es "${name}")`,
    );
  }
  return name;
}
