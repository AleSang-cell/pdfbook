import { resolve } from 'node:path';
import { createApp } from './app';
import { createDatabase } from './db/client';
import { parseEnv, type Env } from './env';

function loadEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = loadEnvOrExit();
const { db, close: closeDatabase } = createDatabase(env.DATABASE_URL);
const app = createApp({
  db,
  jwtSecret: env.JWT_SECRET,
  secureCookies: env.NODE_ENV === 'production',
  uploadsDir: resolve(import.meta.dirname, '../../uploads'),
});

const server = app.listen(env.PORT, '127.0.0.1', (error) => {
  if (error) {
    console.error(`No se pudo iniciar el servidor: ${error.message}`);
    process.exit(1);
  }
  console.log(`Servidor escuchando en http://localhost:${env.PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void closeDatabase());
    server.closeAllConnections();
  });
}
