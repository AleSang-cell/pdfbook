import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export function createDatabase(connectionString: string) {
  const pool = new Pool({ connectionString });
  // Sin este listener, un corte de una conexión inactiva cierra el proceso.
  pool.on('error', (error) => console.error('Error en una conexión con PostgreSQL:', error.message));

  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

export type Database = ReturnType<typeof createDatabase>['db'];
