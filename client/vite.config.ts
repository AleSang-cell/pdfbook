import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, normalizePath } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const rootDir = '..';
const pdfjsDir = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

// PDF.js pide estos archivos solo cuando un PDF los necesita: decodificadores de imágenes (muy
// comunes en los escaneados), fuentes no incluidas y mapas de caracteres.
const pdfjsAssets = ['cmaps', 'iccs', 'standard_fonts', 'wasm'].map((name) => ({
  src: normalizePath(join(pdfjsDir, name)),
  dest: `pdfjs/${name}`,
  rename: { stripBase: true as const },
}));

export default defineConfig(({ mode }) => {
  const { PORT = '3000' } = loadEnv(mode, rootDir, 'PORT');

  return {
    envDir: rootDir,
    plugins: [react(), viteStaticCopy({ targets: pdfjsAssets })],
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
