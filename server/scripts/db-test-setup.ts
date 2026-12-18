// Crea la base de test si no existe y le aplica las migraciones de drizzle/.
// No importa src/config/env.ts para no cargar el .env de desarrollo.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { loadTestEnv, testDatabaseName } from "./test-env.js";

const databaseUrl = loadTestEnv().DATABASE_URL ?? "";
const dbName = testDatabaseName(databaseUrl);

// CREATE DATABASE no se puede correr conectado a la base que se va a crear
const adminUrl = new URL(databaseUrl);
adminUrl.pathname = "/postgres";
const admin = new Client({ connectionString: adminUrl.toString() });
await admin.connect();
try {
  const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (rowCount) {
    console.log(`La base ${dbName} ya existe`);
  } else {
    // El nombre ya está validado (solo [a-z0-9_]); CREATE DATABASE no acepta parámetros
    await admin.query(`CREATE DATABASE "${dbName}"`);
    console.log(`Base ${dbName} creada`);
  }
} finally {
  await admin.end();
}

const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await migrate(drizzle(client), {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });
  console.log(`Migraciones aplicadas en ${dbName}`);
} finally {
  await client.end();
}
