import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../config/env.js";
import * as schema from "./schema/index.js";

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});

// Sin este listener, si la base se cae con conexiones inactivas se cae también el server
pool.on("error", (error) => {
  console.error("Se perdió una conexión con la base de datos:", error.message);
});

export const db = drizzle(pool, { schema });
