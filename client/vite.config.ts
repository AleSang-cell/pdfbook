import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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

export default defineConfig({
  plugins: [react()],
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
