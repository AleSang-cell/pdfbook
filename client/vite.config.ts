import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import react from "@vitejs/plugin-react";
import { defineConfig, normalizePath } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

const rootEnvFile = fileURLToPath(new URL("../.env", import.meta.url));

/**
 * Puerto del server según el .env de la raíz. Se lee a mano y no con loadEnv de Vite:
 * loadEnv aplica el NODE_ENV del archivo (el del server) al build, y con
 * NODE_ENV=development `vite build` generaba React en modo desarrollo.
 */
function serverPort(): string {
  if (process.env.PORT) return process.env.PORT;
  if (!existsSync(rootEnvFile)) return "3000";
  return parseEnv(readFileSync(rootEnvFile, "utf8")).PORT ?? "3000";
}

const pdfjsDistDir = path.dirname(
  createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
);

/**
 * Archivos de datos de PDF.js que se piden en tiempo de ejecución (ver src/lib/pdf/pdfjs.ts):
 * se sirven en /pdfjs/<carpeta>/ en dev y se copian a dist/pdfjs/ en el build.
 */
const pdfjsAssets = viteStaticCopy({
  targets: ["cmaps", "standard_fonts", "wasm", "iccs"].map((dir) => ({
    src: normalizePath(path.join(pdfjsDistDir, dir)),
    dest: `pdfjs/${dir}`,
    // Sin esto copia la ruta entera (node_modules/pdfjs-dist/...)
    rename: { stripBase: true },
  })),
});

export default defineConfig({
  plugins: [react(), pdfjsAssets],
  server: {
    proxy: {
      // /api/auth/login → http://localhost:3000/auth/login
      "/api": {
        target: `http://localhost:${serverPort()}`,
        rewrite: (path) => path.replace(/^\/api(?=\/|$)/, ""),
      },
    },
  },
});
