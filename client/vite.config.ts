import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const rootDir = '..';

export default defineConfig(({ mode }) => {
  const { PORT = '3000' } = loadEnv(mode, rootDir, 'PORT');

  return {
    envDir: rootDir,
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        // El navegador usa /api para que las rutas de la API no choquen con las pantallas.
        '/api': {
          target: `http://127.0.0.1:${PORT}`,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
