import migrateTestDatabase from '../server/tests/global-setup';
import { createTestApp } from '../server/tests/test-app';

// El servidor real, con la base de prueba y una carpeta temporal en lugar de uploads/.
await migrateTestDatabase();
const { app, close } = createTestApp();

const server = app.listen(Number(process.env.PORT), '127.0.0.1', (error) => {
  if (error) throw error;
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void close());
    server.closeAllConnections();
  });
}
